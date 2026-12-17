#!/usr/bin/env node
// Refreshes the local Movie Shop snapshot from the Venus Work catalogue (READ-ONLY GET).
// Uses the public publishable key that Venus Work already ships to browsers; it can only read rows
// the "Public read published movie shop products" policy allows. Nothing is ever written upstream.
//
//   VITE_VENUS_CATALOG_URL=https://<project>.supabase.co VITE_VENUS_CATALOG_KEY=sb_publishable_... npm run movies:sync
import { writeFileSync } from "node:fs";
import { config } from "../server/config.mjs";
import { openDb } from "../server/db.mjs";

const base = (process.env.VITE_VENUS_CATALOG_URL || "").replace(/\/$/, "");
const key = process.env.VITE_VENUS_CATALOG_KEY || "";
if (!base || !key) { console.error("Set VITE_VENUS_CATALOG_URL and VITE_VENUS_CATALOG_KEY (public publishable key) in .env first."); process.exit(1); }
if (/service_role|sb_secret/.test(key)) { console.error("Refusing to use a secret/service key. Use the public publishable key only."); process.exit(1); }

const fields = "id,slug,title,product_type,release_year,synopsis,genres,runtime_minutes,age_rating,trailer_url,price_kes,episode_count,is_test_only,rights_confirmed";
const res = await fetch(`${base}/rest/v1/movie_shop_products?select=${fields}&order=title.asc`, { headers: { apikey: key, authorization: `Bearer ${key}` } });
if (!res.ok) { console.error(`Catalogue request failed: HTTP ${res.status}`); process.exit(1); }
const rows = await res.json();
const items = rows.map((m) => ({ id: m.id, slug: m.slug, title: m.title, type: m.product_type, year: m.release_year, synopsis: m.synopsis, genres: m.genres, runtime: m.runtime_minutes, rating: m.age_rating, trailerUrl: m.trailer_url, priceKes: m.price_kes, episodes: m.episode_count, testOnly: m.is_test_only, rightsConfirmed: m.rights_confirmed }));
const snap = { source: "venuswork.co.ke Supabase movie_shop_products (read-only GET, public key)", fetchedAt: new Date().toISOString(), note: "Browse-only snapshot. Titles are third-party works; no media files, posters or purchases are included.", items };
writeFileSync(new URL("../server/seed/movies.snapshot.json", import.meta.url), JSON.stringify(snap, null, 1));

const db = openDb(config.dataDir);
db.tx(() => {
  items.forEach((m, i) => {
    const prev = db.get("select visible from movies where id = ?", m.id);
    db.run("insert into movies(id,slug,title,data,visible,sort) values (?,?,?,?,?,?) on conflict(id) do update set slug = excluded.slug, title = excluded.title, data = excluded.data, sort = excluded.sort", m.id, m.slug, m.title, JSON.stringify(m), prev ? prev.visible : 1, i);
  });
  db.setSetting("movies.source", { source: snap.source, fetchedAt: snap.fetchedAt });
});
db.close();
console.log(`Synced ${items.length} titles (read-only). Local visibility choices were kept.`);
