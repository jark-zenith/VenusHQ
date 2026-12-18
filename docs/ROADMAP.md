# VenusHQ: status and next build steps

Paused on 18 December 2026 at the owner's request. This file records what is done, what is only partly done, and what to build next.

## Done and tested

- **Postgres / Supabase backend.** `server/pg/sync.mjs`, `server/pg/worker.mjs` and `server/pg/schema.sql` are in place.
  - Set `DATABASE_URL` in the server `.env` and the server uses Postgres. The schema and the RLS lockdown are created on start-up. Without it, the server uses local SQLite.
  - The existing synchronous database helpers are kept: a worker thread runs the queries while the main thread waits on `Atomics.wait`. No route code changed.
  - Tested: the full platform test (roles, invites, enquiries, audit) passes against a real Postgres engine (PGlite). To repeat it, run `VENUSHQ_TEST_DATABASE_URL=postgresql://... node --test server/platform.test.mjs`.
  - Not yet tested against a real Supabase project. Create a **separate** project for VenusHQ; see `docs/SUPABASE_MIGRATION.md`.
  - Trade-off: each query briefly blocks the server, which is fine for MVP traffic. The long-term fix is to make the helpers async and `await` the call sites in `server/platform.mjs`, `server/auth.mjs` and `server/gemma.mjs`.
- **Fixed the false "low graphics memory" error.** `Stage.dispose()` was triggering its own context-loss handler.
- **Lighter low-quality profile** (the MVP default). See `qualityProfile()` and `cropCity()`.

## Written but not visually checked

The code below compiles (`tsc` passes) but has not been checked in a browser. This machine ran out of memory.

- **Taller skyline** (`CityScene.ts`). Unnamed buildings of 20 m or more are scaled up, by 1.6× to 3.4× in the CBD and Upper Hill. Named landmarks keep their real heights. This is a concept skyline, not real data.
- **Distinct roads and pavements** (`buildRoads`). Asphalt shade varies by road class, and a lighter pavement strip runs along every road except motorways. Still one mesh.
- **Concept districts** (`src/three/city/districts.ts`). Venus Stadium, Venus Sports Arena, Venus Science Lab and Venus Airport, all low-poly, built on land that is empty in the OpenStreetMap data. They are labelled "(concept)": not real venues, not to scale. They have no collision yet, so players can walk through them.
- **Walker controls** (`createWalker` in `explore.ts`):
  - V cycles the camera view: close, street, aerial (260 m).
  - Mouse wheel and +/− zoom from 3 to 400 m.
  - Space jumps and G waves.
  - The HUD has buttons for all of these.
- **City map** (`src/pages/home/MiniMap.tsx`). A corner minimap follows the player. M opens the full map, and clicking a place there travels to it, landing on the nearest open ground.
- **Gemma in walk mode.** The plaza kiosk now sends visitors to the reception desk; the side chat panel was removed from walk mode.

**Check these first in the next session:**

1. Load `/`, enter walk mode and try every new control.
2. Check the frame rate at low quality now that buildings are taller and roads have pavements.
3. Check the map orientation (north up) and that its markers line up with the city.
4. Fly to each concept district (stadium, arena, lab, airport) using the map.

## Not started (requested, next steps)

1. **Gemma as a person at reception.** Replace the side chat panel in `ReceptionPage.tsx` with:
   - a speech bubble anchored above her avatar at the desk;
   - a text input in that bubble;
   - talking animation (`avatar.setTalking` or a similar method, if added).

   Also change `GemmaLauncher` in `src/components/Gemma.tsx` into a "Meet Gemma at reception" link.
2. **Guided tour by Gemma.** Add a `TOUR` list of stops, each with a path and a line Gemma says: reception → directory → service centre → a meeting room → department offices. Add a small persistent tour bar (state in `sessionStorage`) with Gemma's avatar and Next/End buttons. Gemma could later walk ahead of the camera inside reception.
3. **More character control for signed-in users.** Add these to `AccountPage` and save them in the persona:
   - preferred walk speed, emotes, camera view;
   - more outfits and hair styles;
   - name-tag visibility.
4. **Collision for concept districts.** Add their footprints to `buildCollision`.
5. **Controlled footpaths.** Optionally keep the walker on pavements or crossings near roads, and let the pedestrians use pavements.
6. **Make the Postgres helpers async.** See the trade-off above.

## Constraints that still apply

- Run locally. Do not deploy, connect domains or touch the production Venus Work site or its database without the owner's approval.
- No real payments, purchases or movie downloads. Do not invent prices or facts.
- Gemma's API key stays server-side in `.env`. Never commit `.env` or `data/`.
- The low graphics quality stays the default for the MVP.
