// Worker thread that owns the single Postgres connection. The main thread blocks on a
// SharedArrayBuffer until each query finishes (see ./sync.mjs).
import { workerData } from "node:worker_threads";
import pg from "pg";

pg.types.setTypeParser(20, Number);   // int8 (count(*), bigint timestamps) → number
pg.types.setTypeParser(1700, Number); // numeric → number

const { url, ssl, port, signal } = workerData;
const client = new pg.Client({ connectionString: url, ssl, application_name: "venushq" });
const ready = client.connect();
const flag = new Int32Array(signal);

port.on("message", async ({ sql, params }) => {
  let out;
  try {
    await ready;
    const r = await client.query(sql, params);
    out = { rows: r.rows, rowCount: r.rowCount ?? 0 };
  } catch (e) {
    out = { error: { message: e.message, code: e.code } };
  }
  port.postMessage(out);
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
});
