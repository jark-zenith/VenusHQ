// Converts a raw OpenStreetMap Overpass export (data-src/nairobi-osm.json, not committed – see README)
// into the compact city asset rendered by VenusHQ: public/city/nairobi.json.
// Map data © OpenStreetMap contributors, available under the Open Database Licence (ODbL).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

// Core extract (everything in central Nairobi) + optional wide extract (tall buildings across the city, Parliament).
const sources = [process.argv[2] ?? "data-src/nairobi-osm.json", "data-src/nairobi-osm-parliament.json", process.argv[3] ?? "data-src/nairobi-osm-wide.json"];
if (!existsSync(sources[0])) {
  console.error(`Missing ${sources[0]}. Download it with the query in data-src/overpass-query.txt (see docs/CITY.md).`);
  process.exit(1);
}
const seen = new Set();
const raw = { elements: [] };
for (const src of sources) {
  if (!existsSync(src)) continue;
  for (const e of JSON.parse(readFileSync(src, "utf8")).elements) {
    const key = e.type + e.id;
    if (seen.has(key)) continue;
    seen.add(key);
    // Multipolygon buildings (e.g. Kenya Parliament): use the largest outer ring as the footprint.
    if (e.type === "relation" && e.tags?.building && e.members) {
      const outer = e.members.filter((m) => m.role === "outer" && m.geometry).sort((a, b) => b.geometry.length - a.geometry.length)[0];
      if (outer) e.geometry = outer.geometry;
    }
    raw.elements.push(e);
  }
}

// Local projection centred between the CBD and Upper Hill. x = metres east, z = metres south.
const LAT0 = -1.2905, LON0 = 36.8200;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KZ = 110574;
const proj = (p) => [Math.round((p.lon - LON0) * KX * 10) / 10, Math.round(-(p.lat - LAT0) * KZ * 10) / 10];

// Heights for landmarks that OSM lacks, from published building data (see docs/CITY.md).
const KNOWN_HEIGHTS = {
  "Kenya Parliament Buildings": 18,
  "Kenyatta International Convention Centre": 105,
  "Britam Tower": 200,
  "UAP Old Mutual Tower": 163,
};
// Fictional Venus Tower site (Upper Hill business district). Footprints inside the radius are cleared.
const VENUS = { lat: -1.2958, lon: 36.8142, clearRadius: 58 };
const venusXZ = proj(VENUS);

function simplify(pts, tol = 0.8) {
  if (pts.length < 4) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
    const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]));
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    if (area / len > tol) out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const polyArea = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const centroid = (p) => [p.reduce((s, a) => s + a[0], 0) / p.length, p.reduce((s, a) => s + a[1], 0) / p.length];
const flat = (p) => p.flatMap((v) => v);

const buildings = [], roads = [], parks = [], landmarks = [];
let cleared = 0, estimated = 0, measured = 0;
const ROAD_W = { motorway: 22, trunk: 20, primary: 14, secondary: 11, tertiary: 9, residential: 6, unclassified: 6, motorway_link: 8, trunk_link: 8, primary_link: 7 };

for (const e of raw.elements) {
  const t = e.tags ?? {};
  if (t.building && e.geometry && (e.type === "way" || e.type === "relation")) {
    let pts = e.geometry.map(proj);
    if (pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    pts = simplify(pts);
    if (pts.length < 3) continue;
    const area = polyArea(pts);
    if (area < 12) continue;
    const c = centroid(pts);
    if (Math.hypot(c[0] - venusXZ[0], c[1] - venusXZ[1]) < VENUS.clearRadius) { cleared++; continue; }
    let h = parseFloat(t.height);
    const levels = parseFloat(t["building:levels"] ?? t.floors);
    if (KNOWN_HEIGHTS[t.name]) h = KNOWN_HEIGHTS[t.name];
    let est = 0;
    if (!Number.isFinite(h)) {
      if (Number.isFinite(levels)) h = levels * 3.4 + 2;
      else { est = 1; h = 6 + Math.min(18, Math.sqrt(area) * 0.35) + ((e.id % 7) * 1.3); }
    }
    est ? estimated++ : measured++;
    const b = { p: flat(pts), h: Math.round(h * 10) / 10 };
    if (est) b.e = 1;
    if (t.name) b.n = t.name;
    buildings.push(b);
    if (t.name && (KNOWN_HEIGHTS[t.name] || h > 80 || /Parliament|Teleposta|Times Tower|Pension Towers/.test(t.name))) landmarks.push({ n: t.name, x: Math.round(c[0]), z: Math.round(c[1]), h: Math.round(h) });
  } else if (t.highway && e.geometry) {
    const pts = simplify(e.geometry.map(proj), 0.5);
    roads.push({ p: flat(pts), w: ROAD_W[t.highway] ?? 6, k: t.highway.replace("_link", ""), ...(t.name ? { n: t.name } : {}) });
  } else if ((t.leisure || t.landuse || t.natural) && (e.geometry || e.members)) {
    const rings = e.geometry ? [e.geometry] : e.members.filter((m) => m.role === "outer" && m.geometry).map((m) => m.geometry);
    for (const r of rings) {
      const pts = simplify(r.map(proj));
      if (pts.length >= 3 && polyArea(pts) > 200) parks.push({ p: flat(pts), k: t.natural === "water" ? "water" : "green", ...(t.name ? { n: t.name } : {}) });
    }
  }
}

const out = {
  attribution: "Map data © OpenStreetMap contributors (ODbL)",
  generated: new Date().toISOString().slice(0, 10),
  origin: { lat: LAT0, lon: LON0 },
  venus: { x: venusXZ[0], z: venusXZ[1], lat: VENUS.lat, lon: VENUS.lon },
  stats: { buildings: buildings.length, measuredHeights: measured, estimatedHeights: estimated, roads: roads.length, clearedForVenus: cleared },
  landmarks, buildings, roads, parks,
};
mkdirSync("public/city", { recursive: true });
writeFileSync("public/city/nairobi.json", JSON.stringify(out));
console.log(out.stats, "landmarks:", landmarks.map((l) => `${l.n} ${l.h}m`).join(", "));
