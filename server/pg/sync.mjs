// Synchronous Postgres (Supabase) client with the same helper API as the SQLite store in
// ../db.mjs, so the platform code runs unchanged on either backend.
//
// How it works: a worker thread holds one pg connection; each query posts a message and the
// main thread waits (Atomics.wait) for the answer. Simple and safe for an MVP with modest
// traffic, but every query briefly pauses the server, so keep the database in the same region
// as the server. The long-term step is to make the helpers async (see docs/SUPABASE_MIGRATION.md).
import { Worker, MessageChannel, receiveMessageOnPort } from "node:worker_threads";
import { readFileSync } from "node:fs";

const TIMEOUT_MS = Number(process.env.DATABASE_TIMEOUT_MS) || 15000;

/** Translate the SQLite dialect used in this codebase to Postgres. */
export function toPg(sql) {
  let i = 0;
  return sql
    .replace(/([\w.]+) = \? collate nocase/g, "lower($1) = lower(?)")
    .replace(/\bas ([a-z]+[A-Z]\w*)/g, 'as "$1"')
    .replace(/\?/g, () => "$" + ++i);
}

function sslFor(url) {
  if (/sslmode=disable/.test(url) || /@(localhost|127\.0\.0\.1)[:/]/.test(url)) return false;
  // Supabase signs its certificates with its own CA: download it (Project Settings → Database →
  // SSL) and point DATABASE_SSL_CA at it for full verification.
  const ca = process.env.DATABASE_SSL_CA;
  return ca ? { ca: readFileSync(ca, "utf8") } : { rejectUnauthorized: false };
}

export function openPg(url) {
  const { port1, port2 } = new MessageChannel();
  const signal = new SharedArrayBuffer(4);
  const flag = new Int32Array(signal);
  const worker = new Worker(new URL("./worker.mjs", import.meta.url), {
    workerData: { url: url.replace(/[?&]sslmode=[^&]*/, ""), ssl: sslFor(url), port: port2, signal },
    transferList: [port2],
  });
  worker.unref();

  const query = (sql, params = []) => {
    Atomics.store(flag, 0, 0);
    port1.postMessage({ sql, params: params.map((p) => (p === undefined ? null : p)) });
    if (Atomics.wait(flag, 0, 0, TIMEOUT_MS) === "timed-out") throw new Error("Database did not answer in time.");
    const { message } = receiveMessageOnPort(port1);
    if (message.error) throw Object.assign(new Error(message.error.message), { code: message.error.code });
    return message;
  };

  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  query(schema);

  let depth = 0;
  return {
    kind: "postgres",
    all: (sql, ...p) => query(toPg(sql), p).rows,
    get: (sql, ...p) => query(toPg(sql), p).rows[0],
    run: (sql, ...p) => ({ changes: query(toPg(sql), p).rowCount }),
    tx(fn) {
      if (depth++) { try { return fn(); } finally { depth--; } }
      query("begin");
      try { const r = fn(); query("commit"); return r; } catch (e) { query("rollback"); throw e; } finally { depth = 0; }
    },
    getSetting(key, fallback) { const r = query("select value from settings where key = $1", [key]).rows[0]; return r ? JSON.parse(r.value) : fallback; },
    setSetting(key, value) { query("insert into settings(key, value) values ($1, $2) on conflict(key) do update set value = excluded.value", [key, JSON.stringify(value)]); },
    close() { try { query("select 1"); } finally { worker.terminate(); } },
  };
}
