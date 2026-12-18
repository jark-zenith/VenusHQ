# Migrating the VenusHQ backend to Supabase

Today VenusHQ runs fully on your machine. The local Node server (`server/`) keeps everything in SQLite (`data/venushq.db`) and a JSON meeting store (`data/meetings.json`). This guide moves that data into Supabase (Postgres) without changing how the app behaves.

> **Ground rules**
> - Create a **new, separate Supabase project** for VenusHQ (for example `venushq-dev`). Do **not** reuse the production Venus Work project, its database or its keys without a deliberate decision.
> - The **service-role key** and the **database password** only go in the server's `.env`. Never put them in any `VITE_*` variable, in frontend code or in git.
> - Keep the Node server. It holds the Gemma (Anthropic) key, rate limits, CSRF checks and role rules. Supabase replaces the *storage* first and, optionally, the *login* later.
> - Back up `data/` before you start, and keep SQLite as your fallback until the new setup passes every check in step 8.

---

## The plan at a glance

| Phase | What moves | Effort | Risk |
|---|---|---|---|
| **A. Database** (steps 1–8) | All tables move to Supabase Postgres. The Node server talks to Postgres instead of SQLite. Login stays in VenusHQ (scrypt passwords and an httpOnly cookie). | Medium | Low. Same code paths, same API. |
| **B. Auth** (optional, step 9) | Accounts move to Supabase Auth, and users sign in with Supabase. The server checks Supabase JWTs. | Medium | Medium. Users must set a new password once. |
| **C. Meetings and realtime** (optional, step 10) | Meeting records move to tables. Use Supabase Realtime or Redis for signalling when you run more than one server. | Medium | Only needed when scaling past one server. |

Do Phase A first. The frontend does not change in Phase A, because it only talks to `/api/*`.

---

## 1. Create the Supabase project

1. Go to supabase.com and choose **New project**. Name it `venushq-dev` and pick the region nearest Nairobi, for example `eu-west` or `af-south` where available.
2. Under **Project Settings → Database → Connection string**, copy the **URI** for the *Session pooler* (port 5432). Put your database password into the URI.
3. Under **Project Settings → API**, note the **Project URL** and the **service_role** key. You need the service_role key only if you do Phase B.

## 2. Create the tables

In **SQL Editor**, run this script. It mirrors `server/db.mjs` exactly:

- IDs stay as `text`, so existing IDs import unchanged.
- Timestamps stay as epoch milliseconds (`bigint`), so the server code does not have to change.
- JSON columns become `jsonb`.

```sql
create table if not exists users (
  id text primary key,
  email text not null,
  name text not null,
  password_hash text not null,
  role text not null check (role in ('client','employee','ceo')),
  department text, title text,
  persona jsonb not null default '{}',
  status text not null default 'active' check (status in ('active','suspended')),
  created_at bigint not null, last_login bigint
);
create unique index if not exists users_email_key on users (lower(email));
-- Only one CEO can ever exist (the bootstrap script also checks this).
create unique index if not exists one_ceo on users (role) where role = 'ceo';

create table if not exists sessions (
  id text primary key, user_id text not null references users(id) on delete cascade,
  created_at bigint not null, expires_at bigint not null, ip text
);
create table if not exists invites (
  code text primary key, role text not null default 'employee', department text, title text, note text,
  created_by text, created_at bigint not null, expires_at bigint not null,
  used_by text, used_at bigint, revoked_at bigint
);
create table if not exists enquiries (
  id text primary key, ref text not null unique, user_id text, name text not null, email text not null,
  phone text, company text, service_key text, package text, budget text, timeline text, details text not null,
  status text not null default 'new', assigned_to text, source text,
  created_at bigint not null, updated_at bigint not null
);
create table if not exists enquiry_updates (
  id text primary key, enquiry_id text not null references enquiries(id) on delete cascade,
  author_id text, author_name text, body text not null, visibility text not null default 'client',
  meeting_code text, created_at bigint not null
);
create table if not exists announcements (
  id text primary key, title text not null, body text not null, audience text not null default 'public',
  pinned integer not null default 0, published integer not null default 1, created_by text, created_at bigint not null
);
create table if not exists billboards (
  id text primary key, kind text not null, title text not null, body text not null default '', url text,
  active integer not null default 1, sort integer not null default 0, updated_at bigint not null
);
create table if not exists settings (key text primary key, value jsonb not null);
create table if not exists movies (
  id text primary key, slug text not null, title text not null, data jsonb not null,
  visible integer not null default 1, sort integer not null default 0
);
create table if not exists services (key text primary key, data jsonb not null, sort integer not null default 0, active integer not null default 1);
create table if not exists assignments (
  id text primary key, user_id text not null, title text not null, detail text not null default '',
  status text not null default 'open', due text, created_by text, created_at bigint not null
);
create table if not exists locations (
  id text primary key, name text not null, kind text not null, x double precision not null, z double precision not null,
  description text not null default '', public integer not null default 1
);
create table if not exists audit_log (
  id bigint generated by default as identity primary key, at bigint not null, actor_id text, actor_role text,
  action text not null, target text, detail text, ip text
);
create index if not exists idx_enq_user on enquiries(user_id);
create index if not exists idx_upd_enq on enquiry_updates(enquiry_id);
create index if not exists idx_audit_at on audit_log(at);
```

> Booleans stay as `integer` (0 and 1) so the existing queries keep working. You can switch them to `boolean` later in one pass.

## 3. Lock the tables down (Row Level Security)

In Phase A **only the Node server** touches the database. It connects with the database password, as the `postgres` role, which bypasses RLS. Switch RLS on with **no policies**. The public `anon` key then cannot read or write anything, even if someone finds it:

```sql
do $$ declare t text; begin
  foreach t in array array['users','sessions','invites','enquiries','enquiry_updates','announcements',
    'billboards','settings','movies','services','assignments','locations','audit_log'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
```

Role checks stay where they are today, in the route table in `server/platform.mjs` (`visitor < client < employee < ceo`). Policies for direct browser access are only needed in Phase B (see step 9).

## 4. Export the local data

```bash
cp -r data data-backup-$(date +%F)    # backup first
npm run db:export                     # → data/export/<table>.csv (read-only, skips sessions)
```

The CSV files contain password hashes and personal data. Keep them private and delete them after importing. `data/` is already gitignored.

## 5. Import into Supabase

Import the tables in this order. Some tables reference others, so the order matters:

1. users
2. invites
3. enquiries
4. enquiry_updates
5. announcements
6. billboards
7. settings
8. movies
9. services
10. assignments
11. locations
12. audit_log

For each table, use **one** of these methods:

- **Table editor → (table) → Insert → Import data from CSV**, or
- psql:
  ```bash
  psql "$DATABASE_URL" -c "\copy users from 'data/export/users.csv' with (format csv, header true)"
  ```

After importing `audit_log`, move its ID counter forward:

```sql
select setval(pg_get_serial_sequence('audit_log','id'), coalesce((select max(id) from audit_log), 1));
```

## 6. Point the server at Postgres

> **Already implemented (December 2026):** `server/pg/` provides the Postgres backend with the same helper API. Install dependencies (`pg` is in package.json), set `DATABASE_URL` and restart. The server creates the tables and the RLS lockdown itself (`server/pg/schema.sql`), so steps 2 and 3 are optional when you use it. JSON columns are stored as `text` there. The notes below describe the later step of making the helpers fully async.

Install the driver and add the connection string to the **server** `.env` only:

```bash
npm install pg
```

```ini
# .env (server only, never VITE_*)
DATABASE_URL=postgresql://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

Then make `server/db.mjs` choose a backend.

- **Backend choice:** when `DATABASE_URL` is set, `openDb()` returns a Postgres adapter with the same helper names: `all`, `get`, `run`, `tx`, `getSetting`, `setSetting`. Otherwise it keeps using SQLite.
- **Placeholders:** SQLite uses `?` and Postgres uses `$1, $2…`. Convert them inside the adapter, for example `sql.replace(/\?/g, () => '$' + ++i)`. The call sites then stay unchanged.
- **Async calls:** `node:sqlite` is synchronous, but `pg` is not. The helpers become `async`, so every `db.all(...)`, `db.get(...)` and `db.run(...)` in `server/platform.mjs`, `server/auth.mjs` and `server/gemma.mjs` needs an `await` in front. Mark the functions that contain them as `async`. This is mechanical work; the route handlers are already `async`.
- **SQLite-only syntax:** upserts already use `on conflict … do update`, which Postgres accepts. The email lookups `where email = ? collate nocase` in `server/auth.mjs`, `server/platform.mjs` and `scripts/ceo-bootstrap.mjs` become `where lower(email) = lower($1)`. Drop the `pragma` lines.
- **Transactions:** `tx(fn)` must run `begin` / `commit` / `rollback` on **one** pooled client, so pass that client into `fn`.
- **JSON columns:** `settings.value`, `services.data`, `movies.data` and `users.persona` come back from `pg` as objects, not strings. Let the adapter `JSON.stringify` them on the way out, or drop the matching `JSON.parse` calls.

## 7. Seeding and the CEO account

- `seedDb()` only inserts content when a table is empty. Against an imported database it does nothing, which is what you want.
- `npm run ceo:bootstrap` keeps working through the same `openDb()`. It still refuses to create a second CEO, and the `one_ceo` index above enforces that in the database too.
- Never create the CEO from the browser. Ordinary registration always creates `client` accounts.

## 8. Verify before switching over

```bash
npm test                      # unit and API tests (they use in-memory SQLite: still valid)
DATABASE_URL=... npm run dev  # then check by hand:
```

1. Log in as CEO, and check that **Control Centre → Overview** counts match the old database.
2. Create an employee invite, join with it in a private window, then revoke a second invite.
3. As a client, send an enquiry. As CEO, assign it, reply to it, and create a consultation.
4. Change the theme colours. Restart the server and confirm the change persisted.
5. Open **Audit log** and confirm new entries appear.
6. Test `curl` against `https://<project>.supabase.co/rest/v1/users` using the **anon** key. It must return `[]` or an error, never rows.

When all six pass, keep the `data-backup-*` folder for a while, then delete `data/export/`.

---

## 9. (Optional) Phase B: Supabase Auth

Supabase Auth hashes passwords with bcrypt. VenusHQ uses scrypt. Existing passwords **cannot** be carried over, so every user sets a new password once by magic link or reset email.

1. Create a `profiles` table keyed by `auth.users.id`:
   ```sql
   create table profiles (
     id uuid primary key references auth.users(id) on delete cascade,
     legacy_id text unique,                   -- old users.id, so existing foreign keys still resolve
     name text not null, role text not null default 'client' check (role in ('client','employee','ceo')),
     department text, title text, persona jsonb not null default '{}', status text not null default 'active'
   );
   alter table profiles enable row level security;
   create policy "read own profile" on profiles for select using (auth.uid() = id);
   create policy "update own persona" on profiles for update using (auth.uid() = id)
     with check (role = (select role from profiles where id = auth.uid()));   -- nobody can raise their own role
   ```
2. Invite each existing user from **Authentication → Users → Invite**, then fill in `profiles` from the old `users` rows.
3. Sign-ups: keep `role` defaulting to `client`. Promote people only through the server's invite flow (`/api/auth/join`) or the CEO Control Centre. Both run with the service-role key on the server.
4. Server: replace the `vhq_session` cookie lookup in `createAuth().userFor()` with Supabase JWT verification (`supabase.auth.getUser(token)` using the service-role client). Then load the role from `profiles`. Keep the `x-venushq` CSRF header and the rate limits.
5. Frontend: use `@supabase/supabase-js` with the **anon** key (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) for sign-in only. Send the access token to `/api/*` as `Authorization: Bearer …`. All data still goes through the Node API.
6. Only if you later let the browser read tables directly, add RLS policies that mirror `server/platform.mjs`:
   - Clients can see `enquiries` where `user_id = auth.uid()`, plus `enquiry_updates` with `visibility = 'client'`.
   - Employees can see enquiries assigned to them, and their own `assignments`.
   - The CEO can see everything.
   - Write a `security definer` function `current_role()` that reads `profiles` so policies stay short.

## 10. (Optional) Phase C: Meetings and realtime

- Move `data/meetings.json` (`server/store.mjs`) into tables `meetings`, `meeting_attendance` and `meeting_files`, with the same fields as the JSON. Keep the scrypt hashes of room passwords and host keys server-side.
- Uploaded meeting files can go to **Supabase Storage** in a private bucket, served through short-lived signed URLs created by the server.
- The WebSocket hub (`/ws`) works on a single server as it is. To run several server instances, relay hub messages through Supabase Realtime broadcast channels (one channel per room) or Redis pub/sub.
- Video stays peer-to-peer (WebRTC). Past about 8 cameras, use an SFU such as LiveKit (see `docs/MEETINGS.md`).

## 11. Services and movies from the live catalogue

VenusHQ already reads your public catalogue read-only:

- **Movies:** `npm run movies:sync` reads `movie_shop_products` using `VITE_VENUS_CATALOG_URL` and `VITE_VENUS_CATALOG_KEY` (the **publishable** key). It refuses service-role keys.
- **Services:** the CEO edits these in the Control Centre. To mirror `service_catalog` instead, follow the same pattern as `scripts/movies-sync.mjs`: a GET only, and an upsert into the local `services` table.

Purchases and downloads stay disabled (`purchasesOpen: false`) until you separately approve real payments and confirm the rights.

## Environment variables summary

| Variable | Where | Phase | Notes |
|---|---|---|---|
| `DATABASE_URL` | server `.env` | A | Postgres URI with the DB password. **Secret.** |
| `SUPABASE_URL` | server `.env` | B | Project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | server `.env` | B | **Secret.** Server only, never `VITE_*`. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | frontend build | B | Public by design. Safe only because RLS is on. |
| `ANTHROPIC_API_KEY` | server `.env` | — | Unchanged. Gemma stays server-side. |

## Rollback

Unset `DATABASE_URL` and restart. The server goes back to SQLite in `data/venushq.db`, which the migration never modified.
