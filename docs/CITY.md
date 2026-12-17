# Nairobi city data

## Source
- Building footprints, roads, parks and water: **© OpenStreetMap contributors**, under the Open Database Licence (ODbL). The attribution is shown in the app.
- Core query: `data-src/overpass-query.txt` (central Nairobi: CBD, Upper Hill, Uhuru Park, Central Park — every building, road and park).
- Wide query: `data-src/overpass-query-wide.txt` (every OSM building with a height or 8+ levels across Westlands, Kilimani, Upper Hill and the CBD, e.g. GTC, 88 Nairobi, Prism Tower). Extract committed as `data-src/nairobi-osm-wide.json`.
- Kenya Parliament Buildings multipolygon: `data-src/nairobi-osm-parliament.json`.
- All downloaded from the Overpass API on 2026-12-16.
- `scripts/build-city.mjs` projects the data to local metres and simplifies it to `public/city/nairobi.json` (~830 KB, ~270 KB gzipped).

To refresh:
```bash
curl -X POST https://overpass-api.de/api/interpreter --data-urlencode data@data-src/overpass-query.txt -o data-src/nairobi-osm.json
curl -X POST https://overpass-api.de/api/interpreter --data-urlencode data@data-src/overpass-query-wide.txt -o data-src/nairobi-osm-wide.json
npm run city:build
```

## Accuracy notes (what is real vs approximated)
- **Real**: footprint positions/shapes for 6,449 buildings, 2,294 road segments, park outlines; heights for ~1,570 buildings from OSM `height` / `building:levels` (all of the city's tall towers that OSM tags).
- **Published heights added**: KICC 105 m, Britam Tower 200 m, UAP Old Mutual Tower 163 m (not tagged in OSM).
- **Parliament Buildings**: the real OSM footprint, using the OSM sandstone `building:colour`, plus a simplified clock-tower model (approximately 50 m, proportions estimated).
- **Street trees, rooftop tanks and plant, cars**: decorative and procedurally placed (trees along major roads, about 1 in 5 a jacaranda). Not surveyed positions.
- **Estimated**: heights of the ~4,900 buildings without OSM height data, which use a size-based estimate (marked `e: 1` in the data).
- **Simplified landmark model**: KICC is a cylindrical tower with a rooftop crown on a podium, plus a cone-roofed hall placed inside the complex footprint. The hall's exact position is approximate.
- **Approximated landscape**: the area outside the data extent is generic ground, tinted savanna to the south (Nairobi National Park) and greener to the north. The Ngong Hills are a stylised ridge at their real bearing (~235°) and approximate distance (~17–20 km).
- **Fictional**: the Venus Tower and its plaza, placed in Upper Hill (−1.2958, 36.8142); 3 OSM footprints within 58 m of the site are omitted. The UI labels the tower as a fictional design.
