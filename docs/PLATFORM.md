# VenusHQ platform (Master Vision upgrade)

Everything runs **locally**. Nothing writes to venuswork.co.ke, its Supabase project or any live service.

## Real vs simulated

| Feature | Status |
|---|---|
| Accounts, roles, invites, enquiries, portal, workspace, Control Centre, audit log | **Real** (local SQLite, server-enforced) |
| Meetings & consultations | **Real** (existing WebRTC meeting system) |
| Gemma | **Real AI** when `ANTHROPIC_API_KEY` is set; otherwise an offline guide (labelled in the UI) |
| Services & prices | **Real published content** (venuswork.co.ke, read 2026-12-17); quotes are not binding |
| Movie Shop | **Real catalogue, browse only**. Snapshot from `movie_shop_products` via read-only GET. No purchases. Upstream flags (test-only, rights) are shown to the CEO only |
| Deon Uber, pedestrians, traffic | **Simulated** in the browser |
| Payments | **Not implemented** by design |
| Email notifications | Not implemented; the team replies manually (mailto links in the Control Centre) |

## Roles

| Role | How it's created | Can |
|---|---|---|
| Visitor | no account | explore, public rooms, Gemma, services, movies, send enquiries, join meetings with password |
| Client | `/login` → New client | + portal (own enquiries, replies, consultations), persona |
| Employee | CEO invite code (single use, expiring, revocable) | + department offices, workspace, assigned enquiries, staff announcements |
| CEO | `npm run ceo:bootstrap` on the server only | + CEO office, Control Centre. No web route can create or promote a CEO |

Security: scrypt passwords; random session tokens in httpOnly SameSite=Lax cookies (Secure on https), SHA-256 stored; mutating requests need the `x-venushq: 1` header plus same-origin check; rate limits on sign-in, sign-up, invites, enquiries, Gemma; every admin action is audited.

## Gemma

`server/gemma.mjs` calls Claude (`GEMMA_MODEL`, default `claude-opus-5-5`, low effort, cached system prompt, server-side refusal fallback). The system prompt is built only from verified content in the database plus the CEO's extra guidance. Gemma identifies as AI, never takes payments or PINs, never invents prices or promises, and can suggest navigation actions. The key lives only in `.env` on the server. Tests force the offline guide so they never spend credit.

## Moving to Supabase later

The tables in `server/db.mjs` map one-to-one to Postgres: `users` → Supabase Auth + `profiles(role, department, title, persona)`, `invites`, `enquiries` (+ the site's `quote_requests`), `enquiry_updates`, `announcements`, `billboards`, `settings`, `movies` (read `movie_shop_products` directly), `services` (read `service_catalog`), `assignments`, `locations`, `audit_log`. Put role checks in RLS policies mirroring `server/platform.mjs`. Keep the CEO bootstrap as a one-off SQL/admin script. Full step-by-step guide: [SUPABASE_MIGRATION.md](SUPABASE_MIGRATION.md).

## Data

- `data/venushq.db`: local database (gitignored). Back it up before upgrading.
- `server/seed/movies.snapshot.json`: catalogue snapshot (metadata only).
- QA used a throwaway data folder; your `data/` folder was not touched.
