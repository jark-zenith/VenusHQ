#!/usr/bin/env node
// Export the local VenusHQ SQLite database to one CSV file per table, ready to import into
// Supabase (Table editor → Import data from CSV) or `\copy` with psql.
// Read-only: it never changes data/venushq.db. Sessions are skipped (they are short-lived and
// will be replaced by Supabase Auth sessions).
//
//   npm run db:export                 # → data/export/<table>.csv
//   npm run db:export -- --out ./tmp  # custom folder
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const dataDir = resolve(process.env.VENUSHQ_DATA_DIR || "data");
const outDir = resolve(outIdx >= 0 ? args[outIdx + 1] : join(dataDir, "export"));
const file = join(dataDir, "venushq.db");
if (!existsSync(file)) { console.error(`No database at ${file}. Run the app once first.`); process.exit(1); }

const TABLES = ["users", "invites", "enquiries", "enquiry_updates", "announcements", "billboards", "settings",
  "movies", "services", "assignments", "locations", "audit_log"];

const cell = (v) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const db = new DatabaseSync(file, { readOnly: true });
mkdirSync(outDir, { recursive: true });
for (const t of TABLES) {
  const cols = db.prepare(`pragma table_info(${t})`).all().map((c) => c.name);
  if (!cols.length) { console.log(`- ${t}: missing, skipped`); continue; }
  const rows = db.prepare(`select * from ${t}`).all();
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n") + "\n";
  writeFileSync(join(outDir, `${t}.csv`), csv);
  console.log(`- ${t}: ${rows.length} rows`);
}
db.close();
console.log(`\nWrote CSV files to ${outDir}\nThis folder contains password hashes and personal data: keep it private and delete it after importing.`);
