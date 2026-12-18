// Local SQLite database for the VenusHQ platform (accounts, invites, enquiries, content, audit).
// Uses Node's built-in node:sqlite, so there is nothing to install. The schema mirrors what a
// later Supabase/Postgres migration will need (see docs/PLATFORM.md).
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { openPg } from "./pg/sync.mjs";

const SCHEMA = `
create table if not exists users (
  id text primary key,
  email text not null unique collate nocase,
  name text not null,
  password_hash text not null,
  role text not null check (role in ('client','employee','ceo')),
  department text, title text,
  persona text not null default '{}',
  status text not null default 'active' check (status in ('active','suspended')),
  created_at integer not null, last_login integer
);
create table if not exists sessions (
  id text primary key, user_id text not null references users(id) on delete cascade,
  created_at integer not null, expires_at integer not null, ip text
);
create table if not exists invites (
  code text primary key, role text not null default 'employee', department text, title text, note text,
  created_by text, created_at integer not null, expires_at integer not null,
  used_by text, used_at integer, revoked_at integer
);
create table if not exists enquiries (
  id text primary key, ref text not null unique, user_id text, name text not null, email text not null,
  phone text, company text, service_key text, package text, budget text, timeline text, details text not null,
  status text not null default 'new', assigned_to text, source text, created_at integer not null, updated_at integer not null
);
create table if not exists enquiry_updates (
  id text primary key, enquiry_id text not null references enquiries(id) on delete cascade,
  author_id text, author_name text, body text not null, visibility text not null default 'client',
  meeting_code text, created_at integer not null
);
create table if not exists announcements (
  id text primary key, title text not null, body text not null, audience text not null default 'public',
  pinned integer not null default 0, published integer not null default 1, created_by text, created_at integer not null
);
create table if not exists billboards (
  id text primary key, kind text not null, title text not null, body text not null default '', url text,
  active integer not null default 1, sort integer not null default 0, updated_at integer not null
);
create table if not exists settings (key text primary key, value text not null);
create table if not exists movies (
  id text primary key, slug text not null, title text not null, data text not null,
  visible integer not null default 1, sort integer not null default 0
);
create table if not exists services (key text primary key, data text not null, sort integer not null default 0, active integer not null default 1);
create table if not exists assignments (
  id text primary key, user_id text not null, title text not null, detail text not null default '',
  status text not null default 'open', due text, created_by text, created_at integer not null
);
create table if not exists locations (
  id text primary key, name text not null, kind text not null, x real not null, z real not null,
  description text not null default '', public integer not null default 1
);
create table if not exists audit_log (
  id integer primary key autoincrement, at integer not null, actor_id text, actor_role text,
  action text not null, target text, detail text, ip text
);
create index if not exists idx_enq_user on enquiries(user_id);
create index if not exists idx_upd_enq on enquiry_updates(enquiry_id);
create index if not exists idx_audit_at on audit_log(at);
`;

export const newId = () => randomBytes(12).toString("base64url");

/** Opens Postgres/Supabase when DATABASE_URL is set, otherwise local SQLite (`data/venushq.db`). */
export function openDb(dataDir, url = process.env.DATABASE_URL) {
  if (url) return openPg(url);
  return openSqlite(dataDir);
}

function openSqlite(dataDir) {
  const db = new DatabaseSync(dataDir ? join(dataDir, "venushq.db") : ":memory:");
  db.exec("pragma journal_mode = wal; pragma foreign_keys = on;");
  db.exec(SCHEMA);
  const cache = new Map();
  const prep = (sql) => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };
  return {
    kind: "sqlite",
    raw: db,
    all: (sql, ...p) => prep(sql).all(...p),
    get: (sql, ...p) => prep(sql).get(...p),
    run: (sql, ...p) => prep(sql).run(...p),
    tx(fn) { db.exec("begin"); try { const r = fn(); db.exec("commit"); return r; } catch (e) { db.exec("rollback"); throw e; } },
    getSetting(key, fallback) { const r = prep("select value from settings where key = ?").get(key); return r ? JSON.parse(r.value) : fallback; },
    setSetting(key, value) { prep("insert into settings(key, value) values (?, ?) on conflict(key) do update set value = excluded.value").run(key, JSON.stringify(value)); },
    close: () => db.close(),
  };
}
