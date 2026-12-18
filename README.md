# VenusHQ

**The virtual headquarters of Venus Digital Solutions — a landmark tower in a recreated Nairobi, with real browser-based meeting rooms.**

> Visit Venus Digital Solutions. Host your next meeting at VenusHQ.

- **Stack:** React 19 · TypeScript · Vite 7 · Tailwind CSS 4 · Three.js (procedural 3D, no external models) · pdf.js · Node 22 (`http` + `ws`) · WebRTC
- **Intended production domain:** `https://venushq.com` (configurable; not assumed to be connected)
- **Status:** working end-to-end product. See the [requirements checklist](#requirements-checklist) for what is complete and what remains.

---

## Quick start

Requirements: **Node.js 22.12+**.

```bash
npm install
cp .env.example .env        # optional — local defaults work out of the box
npm run ceo:bootstrap       # once: create the CEO (super-admin) account
npm run dev                 # web: http://localhost:5173   API + realtime: http://localhost:8787
```

Gemma (the AI receptionist) uses live AI when `ANTHROPIC_API_KEY` is set in `.env` (server only). Without a key she answers from a clearly labelled offline guide. The 3D defaults to **low graphics quality** for the MVP; users can raise it in the Graphics menu. Low is built for weak devices: it renders at 75% resolution with no shadows, bloom or clouds and asks for the low-power GPU. It shows only the city within 2 km of the centre, with small houses dropped and fewer trees and cars. That is about 1,900 buildings instead of about 4,400. If a device still runs out of graphics memory, the page shows a message with a reload option, and the rest of the site keeps working.

Production-style (one process serves the built site, the API and the WebSockets):

```bash
npm run build
NODE_ENV=production VENUSHQ_SECRET=$(openssl rand -hex 32) VENUSHQ_PUBLIC_URL=https://venushq.com npm start
# → http://localhost:8787
```

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server + API with auto-reload (Vite proxies `/api` and `/ws` to :8787) |
| `npm run build` | Production bundle in `dist/` |
| `npm start` | Serve `dist/` + REST API + WebSocket realtime on `PORT` (default 8787) |
| `npm run typecheck` | TypeScript check |
| `npm test` | Server tests: validation, credential hashing, token tampering/expiry, and a full HTTP + WebSocket meeting flow |
| `npm run city:build` | Rebuild `public/city/nairobi.json` from the OpenStreetMap extracts in `data-src/` |
| `npm run ceo:bootstrap` | Create the single CEO account (shell access only; `--reset-password` to recover) |
| `npm run db:export` | Export the local SQLite data to CSV for a Supabase import (read-only) |
| `npm run movies:sync` | Refresh the local Movie Shop snapshot from the Venus Work catalogue (read-only GET) |

Camera, microphone and screen sharing only work in a **secure context**: `http://localhost`, or HTTPS anywhere else.

### Routes

| Route | Page |
|---|---|
| `/` | Cinematic Nairobi arrival → explorable city view with landmark labels |
| `/reception` | 3D reception: welcome, lifts/floor selector, shortcuts |
| `/directory` | Building directory: every floor and room |
| `/rooms/:id` | Look around a room in 3D; "Host a meeting here" |
| `/services` | 3D Venus Digital Solutions service centre |
| `/meetings/new` | Create a meeting → invitation + host key |
| `/join` | Join with an invitation link or code |
| `/meeting/:code` | Password / host key → character → lobby → live 3D meeting |
| `/meetings` | Meeting history on this device |
| `/?explore=1` | Walk Nairobi in third person (`&uber=1` calls Deon Uber on arrival) |
| `/services/:key` | Service detail: published description, Core/Growth/Advanced packages, journey, payments, quote form |
| `/movies` | Venus Movie Shop (browse only) |
| `/login` | Sign in · new client account · employee invite code |
| `/account` | Profile, persona (used in the city and in meetings), password |
| `/portal` | Client portal: own enquiries, team replies, consultation links |
| `/workspace` | Employee workspace: assignments, assigned enquiries, announcements, colleagues |
| `/admin` | CEO Control Centre |
| `/rooms/announcements` | Announcements Hall (public) · department offices at `/rooms/<id>` are team-only |

See **[docs/PLATFORM.md](docs/PLATFORM.md)** for accounts, roles, Gemma, Deon Uber, the Movie Shop and what is real versus simulated.

---

## Deploying to your domain

VenusHQ is **not a static site**. Meetings need the Node server (REST + WebSockets), so deploy it to a host that runs Node 22 and supports WebSockets: a VPS, Render, Railway, Fly.io, a container platform, etc.

1. Build and start: `npm ci && npm run build && npm start`. Alternatively, run any process manager with `node server/index.mjs` from the project root (it serves `dist/` itself).
2. Set the environment (see [Configuration](#configuration)). At minimum, set `NODE_ENV=production`, `VENUSHQ_SECRET`, `VENUSHQ_PUBLIC_URL=https://venushq.com` and `VITE_PUBLIC_APP_URL=https://venushq.com`. Set the `VITE_` value **at build time**, because Vite bakes it into the client.
3. Put HTTPS in front: either the platform's TLS, or a reverse proxy such as Caddy or nginx. The proxy must forward WebSocket upgrades on `/ws`. Example nginx block:
   ```nginx
   location / { proxy_pass http://127.0.0.1:8787; proxy_http_version 1.1;
     proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";
     proxy_set_header Host $host; proxy_read_timeout 3600s; }
   ```
4. Persist the `data/` directory (meetings, attendance, uploads), or point `VENUSHQ_DATA_DIR` at a persistent volume.
5. Configure a TURN server so that participants on restrictive networks can connect (see below).
6. Point DNS for `venushq.com` at the host. The DNS and domain purchase are yours to do; nothing in this repo touches them.

### Splitting frontend and backend

If you host the static `dist/` on a CDN and run the API elsewhere, the client currently calls **same-origin** `/api/*` and `/ws`. Either proxy those two paths from the CDN to the API host, or serve everything from the Node server (simplest).

---

## Configuration

All settings are environment variables (see `.env.example`). Never put secrets in `VITE_` variables: those are bundled into the browser.

| Variable | Where | Purpose |
|---|---|---|
| `VITE_PUBLIC_APP_URL` | build | Base URL in invitation links (`https://venushq.com/meeting/abc-defg-hjk`). Defaults to the current origin. |
| `VITE_COMPANY_WEBSITE` | build | Website on the billboard, tower banner and service centre (default `venus.co.ke`). |
| `VITE_VENUS_CATALOG_URL`, `VITE_VENUS_CATALOG_KEY` | build | Optional live Venus service catalogue (Supabase REST URL + **publishable** key). When unset, services show scope only; prices are never hardcoded. |
| `PORT` | server | HTTP port (default 8787). |
| `VENUSHQ_PUBLIC_URL` | server | Base URL the API uses for invitation links (match `VITE_PUBLIC_APP_URL`). |
| `VENUSHQ_SECRET` | server | **Required in production.** 32+ random characters for signing access tokens. |
| `VENUSHQ_DATA_DIR` | server | Storage directory (default `data/`). |
| `VENUSHQ_MAX_UPLOAD_MB` | server | Presentation upload limit (default 25). |
| `VENUSHQ_MEETING_TTL_DAYS` | server | Meetings are purged after this many days (default 30). |
| `VENUSHQ_STUN_URLS` | server | STUN servers (default Google public STUN). |
| `VENUSHQ_TURN_URLS`, `VENUSHQ_TURN_USERNAME`, `VENUSHQ_TURN_CREDENTIAL` | server | TURN relay, e.g. coturn, Twilio, Cloudflare Calls TURN or Metered. Strongly recommended in production. |

---

## Backend API (for connecting or replacing the backend)

The browser talks to the backend through `src/lib/api.ts` (REST) and `src/meeting/client.ts` (WebSocket). If you move to another backend, keep this contract or adapt those two files. The reference implementation lives in `server/`.

### REST

| Method & path | Body | Response |
|---|---|---|
| `GET /api/health` | — | `{ ok: true }` |
| `GET /api/config` | — | `{ publicUrl, iceServers, turnConfigured, maxUploadMb }` |
| `POST /api/meetings` | `{ title, roomId, password, capacity, atmosphere: "morning"\|"golden"\|"night", appearance, branding, lobby, entry: "individual"\|"together", inPerson }` | `201 { meeting, hostKey, url }` (the host key is returned **once**) |
| `GET /api/meetings/:code` | — | `{ meeting, url }` (public fields only: never hashes or passwords) |
| `POST /api/meetings/:code/access` | `{ password }` or `{ hostKey }` | `{ token, role: "guest"\|"host", meeting }`; `401` wrong credential, `404` unknown, `410` ended, `429` rate-limited |
| `POST /api/meetings/:code/files` | raw file body; `Authorization: Bearer <token>`; `Content-Type` PDF/PNG/JPEG/WebP/GIF | `201 { fileId }` |
| `GET /api/files/:fileId?token=…` | — | File (only for tokens of the same meeting) |

Meeting codes look like `abc-defg-hjk`. Passwords and host keys are stored as scrypt hashes. Tokens are HMAC-signed and valid for 12 hours.

### WebSocket `GET /ws?token=<access token>`

Client → server: `hello {name, avatar, clientId}` (first message), `chat {text}`, `signal {to, data}`, `media {mic, cam, screen, streams}`, `hand {up}`, `react {emoji}`, `present {presentation | null}`, `leave`, `ping`. Host only: `admit {id}`, `reject {id}`, `admitAll`, `start`, `muteAll`, `lowerHands`, `inPerson {on}`, `remove {id}`, `attendance`, `end`.

Server → client: `welcome {you, participants, started, presentation, inPerson, chat, meeting}`, `lobby {status: waiting|rejected|full}`, `joined`, `updated`, `left`, `signal {from, data}`, `chat {entry}`, `react`, `presentation`, `waiting` (host), `started`, `inPerson`, `forceMute`, `attendance {records}`, `ended`, `removed`, `error`.

Audio and video travel peer-to-peer over WebRTC; the server only relays signalling. To scale past about 8 camera users per room, swap `src/meeting/rtc.ts` for an SFU client (LiveKit recommended) and mint SFU tokens in the `access` endpoint. See `docs/MEETINGS.md`.

## Migrating the backend to Supabase

> **Status:** the Postgres backend is implemented (`server/pg/`). Set `DATABASE_URL` in the server `.env` to use it. Project status and next steps: **[docs/ROADMAP.md](docs/ROADMAP.md)**.

VenusHQ is local-first: the Node server stores everything in SQLite (`data/venushq.db`). When you're ready for Supabase, follow **[docs/SUPABASE_MIGRATION.md](docs/SUPABASE_MIGRATION.md)**. In short:

1. Create a **new, separate** Supabase project for VenusHQ. Don't reuse the production Venus Work project.
2. Run the SQL in the guide to create the tables. They mirror `server/db.mjs` one-to-one. Then enable RLS with no policies, so the public anon key can't read anything.
3. Run `npm run db:export`. This read-only step writes one CSV per table to `data/export/`. Import the CSVs in the order the guide gives.
4. Set `DATABASE_URL` in the **server** `.env` and add the Postgres adapter in `server/db.mjs`: same helper names, `?` → `$n`, `await` on calls.
5. Run the six verification checks. Rollback is simply unsetting `DATABASE_URL`.
6. Optional follow-ups:
   - Supabase Auth with a `profiles` table and RLS. Users reset their passwords once, because scrypt hashes can't be imported.
   - Meetings in tables, plus Supabase Realtime for running several servers.

The service-role key and the DB password stay server-only. Never put them in a `VITE_*` variable or commit them.

### Connecting accounts (optional, later)

Meetings currently need no account: hosts are identified by their host key, and history is kept per device. To add accounts, reuse the Venus Supabase auth: verify the Supabase JWT in `POST /api/meetings`, store `owner_id` with the meeting, and list meetings per user. The meeting store (`server/store.mjs`) is a JSON file. Replace it with Postgres/Supabase tables (`meetings`, `attendance`, `files`) for multi-instance hosting. The realtime hub then also needs a shared pub/sub layer (Redis or Supabase Realtime) if you run more than one server process.

---

## Requirements checklist

### Master Vision upgrade (December 2026)

- ✅ Local SQLite database (`data/venushq.db`, Node built-in `node:sqlite`) for accounts, invites, enquiries, content, settings and audit log. Meetings keep their existing store.
- ✅ Roles visitor / client / employee / CEO, enforced on the server. Sign-up only creates clients; employees join with single-use CEO invite codes; the CEO exists only through `npm run ceo:bootstrap`. Tested in `server/platform.test.mjs`.
- ✅ CEO Control Centre `/admin`: overview, enquiries (assign, status, client/internal updates, consultations), users & employees, invitations (generate/revoke), assignments, services & packages, announcements, billboards, city locations, Movie Shop visibility, Gemma, theme & contacts, city & permissions, audit log, system health.
- ✅ Client portal and employee workspace. Consultations create real meetings in the existing meeting system (no second meeting system).
- ✅ Services use the published venuswork.co.ke wording and indicative starting prices, client journey and 40/40/20 payment stages; quote form saved locally.
- ✅ Gemma, AI receptionist (server-side key, clearly labelled AI, guardrails against invented facts and payments, rate limited, offline fallback). Live reply tested with the configured key.
- ✅ Movie Shop: the real catalogue (9 titles) read once via read-only GET and stored as a local snapshot; browse only, no purchases, downloads or posters copied.
- ✅ Brand theme blue / red / silver / white via CSS variables, editable by the CEO; contacts jarkpruden@gmail.com · WhatsApp +254 180 574 470; website venuswork.co.ke; TikTok @teravex.ai.
- ✅ Personas on accounts; the CEO has a signature red/silver aura and lapel pin; walking/running gait.
- ✅ Department offices (CEO office, Technology & Development, Design & Creative, Marketing, Business Development, Project Management) with access levels, plus the public Announcements Hall.
- 🟡 Walkable city: WASD/Shift/drag/scroll and touch joystick, collision with real OSM footprints, plaza pavilions, interaction prompts, pedestrians, interactive billboards. Verified in software WebGL (low fps there); please try it on a real device.
- 🟡 Deon Uber: **simulated** self-driving car that routes with A* over the OSM road network, driving on the left; call, board, choose a destination, get out. Verified call and approach; full rides tested logically only at low fps.
- ✅ Fixed a WebGL context leak (support probe on every render) that could blank 3D views, including the earlier black meeting capture.
- ✅ Supabase migration guide (`docs/SUPABASE_MIGRATION.md`) and `npm run db:export`. The migration itself has not been run yet.
- ⬜ Email notifications, real payments (deliberately not activated).

✅ done and tested · 🟡 done with a stated limitation · ⬜ not yet done (roadmap)

### Cinematic Nairobi city
- ✅ Real Nairobi from OpenStreetMap (ODbL, credited in the app): 6,449 building footprints, 2,294 roads, parks and water. Covers the CBD, Upper Hill and Uhuru/Central Park, plus every OSM-tagged tall building across Westlands, Kilimani and the city (GTC, 88 Nairobi, Prism Tower, Britam, UAP Old Mutual, etc.). Details in `docs/CITY.md`.
- ✅ Landmarks shown and labelled in the animation: **KICC** (cylinder tower, rooftop crown, cone-roofed amphitheatre), **Times Tower** (140 m), **CBK Pension Towers** (110 m), **Parliament Buildings** (OSM footprint plus clock-tower model), Teleposta Towers, Britam Tower, UAP Old Mutual Tower, GTC Westlands, Uhuru Park.
- ✅ Five-part cinematic (about 48 s): aerial → CBD (KICC, Times Tower, CBK Pension) → Parliament and Uhuru Park → Venus Tower reveal → billboard → entrance. Captions, letterbox, **Skip intro** and **Enter VenusHQ** always visible; Esc skips; not shown again after the first visit; "Replay" available.
- ✅ Moving traffic (car bodies plus head/tail lights, driving on the left), street lights, lane markings, street trees including jacarandas, rooftop tanks and plant, clouds, stars, atmospheric haze.
- ✅ Morning, golden-hour and night lighting (sun position correct for Nairobi near the equator), lit windows at night, ground-contact shading, shadows (medium/high quality), bloom (high).
- 🟡 Heights: about 1,570 buildings use real OSM height/levels data; the remaining ~4,900 low-rise buildings use a size-based estimate.
- 🟡 Terrain is flat within the city. The Ngong Hills are a stylised ridge at the correct bearing and distance; Nairobi National Park is shown as a savanna tint to the south.
- ⬜ Real elevation data (SRTM/Copernicus DEM) for terrain.
- ⬜ Photogrammetry or detailed hand-modelled landmark meshes (Blender) to replace the simplified landmark models.
- ⬜ Wider building coverage for outer suburbs (OSM coverage there is patchy).

### Venus Tower
- ✅ Original supertall (~370 m including mast), in the spirit of the Stark/Avengers-tower silhouette: dark-glass shaft; an asymmetric, cantilevered glass head swelling over one corner, wrapped in stacked lit terraces; a separate vertical steel spine carrying VENUS lettering; a cantilevered landing pad; a glowing roof ring and antenna; entrance canopy with VENUSHQ signage. No Marvel logos or assets.
- ✅ Animated LED billboard on the plaza: **VISIT VENUS.CO.KE** · **VENUS DIGITAL SOLUTIONS — YOUR DIGITAL FUTURE STARTS HERE.** · **HOST YOUR NEXT MEETING AT VENUS HQ.** (website configurable).
- ⬜ Visible interior activity through the windows and animated lifts.

### Headquarters
- ✅ 3D reception: brand wall, curved desk, welcome screen, directory kiosk, lifts, lounge, camera hotspots, floor selector.
- ✅ Building directory with 7 floors (Reception, Service Centre, Collaboration Commons, two meeting floors, Events level, Executive floor).
- ✅ 16 bookable rooms generated from configuration (`src/data/rooms.ts`): 10 layout templates (oval, rectangular, round, U-shape, classroom, theatre, studio, lounge, interview, war room) × 6 material styles (wood, glass, tech, minimal, warm, theatre). Add a room by adding one entry.
- ✅ Service centre: 11 service areas on interactive 3D display totems, a "Request this service" link, and live packages/prices only when the Venus catalogue is configured.
- 🟡 Executive offices, lounges and noticeboards are listed in the directory but are not separate navigable 3D spaces.
- ⬜ Walk-through navigation between floors in one continuous 3D building.
- ⬜ Branded private offices for client organisations (the README vision's "virtual offices").

### Meetings
- ✅ Create: title, room, password (with a cryptographically random generator), capacity, time of day, room-screen title, waiting lobby, "everyone walks in together", in-person mode.
- ✅ Output: unique code, shareable link from the configured URL, password, separate host key (shown once, saved on the host's device, never in invitations), one-click copy of the invitation.
- ✅ Join by link or code; password (guest) or host key (host); clear invalid-link, wrong-password, ended and room-full messages; rate-limited attempts.
- ✅ Lobby: host sees waiting guests and can admit, reject, admit everyone or start; guests see waiting states.
- ✅ Character creator with live 3D preview (skin, hair, attire, colours, build, "Surprise me"), saved on the device. Avatars for **real connected participants only**, seated at the table; speaking ring, raised-hand pose, camera feed panel, floating reactions.
- ✅ Real-time: microphone (joins muted, hold Space to talk, M to toggle), camera, screen share, presence, participant list, chat, hand raise, reactions, reconnection that keeps your seat.
- ✅ Presentations: PDF (multi-page, page sync) and images on the room's virtual screen, plus a "Fit" 2D view; screen share also goes on the virtual screen.
- ✅ Host controls: mute everyone, lower all hands, remove participant, in-person (speaker-off) mode, attendance table with CSV download, end for everyone; leave dialog (Stay / Leave / End for everyone).
- ✅ Room views: my seat, look at screen, whole room; drag, zoom and pinch; full screen.
- ✅ Tested in two real browsers: guest audio and camera received by the host over WebRTC, chat, hand, mute-all, PDF sharing, attendance CSV, end meeting.
- 🟡 PowerPoint: cannot be rendered in the browser. Users are asked to export to PDF or share their screen. ⬜ Server-side PPTX→PDF conversion (LibreOffice).
- 🟡 Mesh WebRTC: practical for about 8 camera users per room. ⬜ LiveKit SFU for large rooms (the auditorium seats 120).
- 🟡 Without a TURN server, some corporate or mobile networks cannot connect media. ⬜ Configure TURN in production.
- ⬜ Meeting scheduling, descriptions and calendar (.ics) invites; email invitations.
- ⬜ User accounts and server-side meeting history (currently per device).
- ⬜ Recording, captions or transcription.

### Platform and quality
- ✅ Low/medium/high graphics (auto-detected, switchable in the header), adaptive pixel ratio, single-draw-call city geometry, instancing, lazy-loaded routes, pdf.js and post-processing.
- ✅ Loading screen with progress, reduced-motion support (no auto-play intro), skip at every stage, a WebGL-unavailable fallback (meetings still fully work), responsive layouts and touch controls.
- ✅ Security: hashed credentials, signed expiring tokens, server-enforced host permissions, upload type/size validation, per-meeting file access, no secrets in the client.
- ⬜ Automated browser tests in CI (the Playwright end-to-end test was run manually; see `docs/MEETINGS.md`).
- ⬜ Analytics and monitoring (loading performance, rendering failures, meeting quality).
- ⬜ Real-device performance profiling on low-end Android phones.

---

## Project structure

```
server/            Node API + realtime hub (index.mjs, meetings.mjs, realtime.mjs, store.mjs, tests)
src/config.ts      Environment-driven config (URLs, website, billboard messages)
src/data/          Room/floor catalogue, service areas
src/lib/           Router, API client, device preferences, password generator
src/three/         3D engine, atmosphere, city (CityScene, VenusTower, cinematic, facade shader),
                   rooms (RoomBuilder templates, Reception, ServiceCentre), avatars, camera rig
src/meeting/       Meeting client (WebSocket + media), WebRTC mesh, 3D meeting scene, room UI, PDF rendering
src/pages/         Route pages
public/city/       Compact Nairobi dataset (generated by scripts/build-city.mjs)
data-src/          Overpass queries + raw OSM extracts used to generate the city
docs/              CITY.md (data sources, accuracy), MEETINGS.md (architecture, security, limits)
```

## Data and licensing
- Map data © OpenStreetMap contributors, Open Database Licence (ODbL). The attribution must stay visible in the app.
- All 3D geometry, textures, branding and avatars are generated in code for VenusHQ. No third-party models or Marvel/film assets are used.
- The Venus Tower is a fictional building, placed in Upper Hill.

---

## Product brief (original vision)


VenusHQ is the central digital home where Venus's services, people, clients and virtual offices come together. The experience should feel like entering a real, world-class headquarters in Nairobi: first the city, then the tower, then the offices and people inside it.

> **One building. Every digital service. A workplace without borders.**

---

## The vision

VenusHQ is imagined as a futuristic corporate skyscraper named **Venus**, located in a meticulously recreated, recognisable Nairobi city environment. It is the shared destination for Venus Digital Solutions and the virtual offices that businesses and teams will use.

This is not intended to be a conventional website with a 3D background. The building is the product's main navigation metaphor and the virtual workplace itself. Visitors should feel as though they are arriving at a real place, entering its lobby, moving through floors and stepping into active offices.

The experience should combine:

- A cinematic, animated 3D introduction to Nairobi.
- A landmark glass-and-steel tower with a dramatic, futuristic silhouette.
- A navigable virtual headquarters with a reception, floors, offices, boardrooms and collaboration spaces.
- Private, branded virtual offices for businesses and teams.
- Access to Venus Digital Solutions' professional digital services.

## Visual direction — the Venus Tower

The primary architectural reference is **Avengers Tower**: a striking, premium, futuristic supertall skyscraper with a recognisable tapered profile, elegant glass façade, strong vertical lines and a distinctive illuminated crown.

The Venus building should follow that visual direction very closely while becoming its own original Venus-branded landmark. Create original 3D geometry, materials, lighting and branding. Do not use Marvel logos, character likenesses, ripped film assets or unlicensed third-party models.

The tower should feel:

- Monumental and instantly recognisable in the Nairobi skyline.
- High-end, modern, architectural and believable rather than cartoonish.
- Built from reflective glass, dark metal, carefully controlled lighting and premium interior materials.
- Alive, with subtle environmental animation, illuminated floors, moving lifts and activity visible through selected windows.
- Designed as a real building that users can explore, not a static illustration.

## The Nairobi arrival experience

When someone opens the VenusHQ link, the first experience should be a cinematic animated view of **real Nairobi**.

The intended sequence is:

1. **City reveal** — begin with an atmospheric aerial view of Nairobi, with daylight, clouds, traffic and city movement.
2. **Approach** — the camera travels through the city toward the Venus Tower.
3. **Tower reveal** — the building becomes the visual centre of the experience, with its full height, façade and crown visible.
4. **Arrival** — the camera moves toward the entrance and transitions into the building's reception or welcome environment.
5. **Enter VenusHQ** — the visitor can explore, sign in, access services or enter an invited virtual office.

The city must be recognisably Nairobi, not a generic futuristic city with a Nairobi label. Research and model the real urban context, skyline, roads, terrain and relevant landmarks accurately. Any landmark placement and building geometry must be verified rather than invented.

Use professional 3D/animation workflows. Blender is a candidate for modelling, animation and asset preparation; a real-time web 3D engine can render the interactive experience in the browser. Choose the production pipeline after inspecting device performance, asset size and the existing project architecture. The opening animation should be cinematic but must have a graceful loading experience, a skip/enter option and a reduced-quality path for lower-powered devices.

## What happens inside Venus

VenusHQ is the central destination for the following spaces and experiences.

### 1. Main reception and lobby

- A premium, fully modelled entrance and reception.
- Venus identity, welcome screen and clear navigation.
- Visitor sign-in and invitation access.
- A directory for services, floors, offices and meeting spaces.
- A believable transition from the Nairobi exterior into the tower interior.

### 2. Virtual offices

Businesses and teams should be able to establish their own private or branded offices inside Venus.

Planned capabilities:

- Organisation accounts and branded office identities.
- Dedicated office spaces and meeting rooms.
- Invited members, guests and controlled access.
- Customisable office layouts and furnishings.
- Persistent team identity and presence.
- A way to move between the public VenusHQ areas and a business's private workspace.

### 3. Venus Rooms — meetings and collaboration

Venus Rooms is the virtual meeting experience inside the Venus environment. Its first milestone is a polished shared boardroom, with the ability to expand into more rooms and floors.

The experience should take inspiration from the interaction model in [H-Meet — Boardroom](https://h-meet.hcode.site/): people join through a link, enter the same room, take seats, communicate and view a shared presentation. Treat this as a product reference, not as a code or asset source.

Planned meeting capabilities:

- Create a meeting with a title, description, schedule and access settings.
- Generate invitation links and meeting passwords or access codes.
- Join as a guest or authenticated participant.
- Customisable, human-like 3D avatars.
- S synchronised participant presence, movement, seating and room interactions.
- Real-time voice, microphone controls and speaking indicators.
- Host controls, waiting lobby, participant management and meeting security.
- Shared PDFs, slide decks, images, videos and screen presentations.
- Reactions and simple social interactions.
- Responsive support for desktop, tablets and suitable mobile devices.

The first boardroom should feel like a premium executive meeting room, not a game lobby. A round or oval conference table, comfortable seating, a presentation display, thoughtful lighting and clear sightlines are essential.

### 4. Venus Digital Solutions service centre

VenusHQ is also the home of the company's digital services. Visitors should be able to discover a service, understand what it includes, request a consultation or begin an engagement.

The current service areas are:

| Service | Scope |
|---|---|
| Website design & development | Business websites, landing pages and custom web experiences |
| Web applications & dashboards | Platforms, portals, internal tools and business dashboards |
| Mobile applications | Mobile product design and application development |
| E-commerce & payments | Online stores, commerce workflows and payment integrations |
| UI/UX design | User research, interface design and product experience |
| Branding & logos | Visual identity, logo design and brand assets |
| AI chatbots & automation | AI assistants, conversational systems and workflow automation |
| Digital marketing & SEO | Search visibility, digital campaigns and online growth |
| Cloud & DevOps | Cloud infrastructure, deployment and operational workflows |
| Cybersecurity | Security reviews, protection and practical security solutions |
| Networking & IT support | Network setup, technical support and IT services |

Service packages, prices, billing periods and availability must come from the Venus service catalogue. Do not invent prices or maintain a second hardcoded catalogue in VenusHQ.

## Experience principles

1. **A real sense of place** — the Nairobi setting and Venus Tower should feel coherent and believable.
2. **Cinematic, not obstructive** — the opening animation should impress without trapping visitors behind a long loading screen.
3. **Interactive, not decorative** — 3D spaces should support navigation, presence, meetings and useful work.
4. **Professional first** — visual quality should suit real businesses and executive collaboration.
5. **One Venus identity** — services, offices, rooms and user journeys should feel like parts of the same organisation.
6. **Privacy by design** — private offices, meetings, invitations and organisation data must be properly isolated and access-controlled.
7. **Performance for real devices** — progressive loading, optimised 3D assets, level of detail and adaptive quality are essential.
8. **Honest delivery** — distinguish working functionality from concepts, prototypes and planned features.

## Suggested experience architecture

These are starting points for technical investigation, not mandatory implementation decisions:

- **Web experience:** React, TypeScript and the existing Venus-compatible frontend conventions, if appropriate after repository inspection.
- **Real-time 3D:** Three.js / React Three Fiber or another suitable browser 3D engine.
- **3D production:** Blender for original modelling, rigging, animation and optimised GLB/glTF assets.
- **Multiplayer meetings:** WebRTC with an SFU such as LiveKit, subject to a proper architecture and operational review.
- **Application services:** Reuse appropriate Venus authentication, data, storage and service-catalogue systems only after inspecting their contracts and security boundaries.
- **Asset delivery:** Optimised, versioned 3D assets with progressive loading and caching.
- **Observability:** Monitor loading performance, rendering failures, meeting quality and service errors without collecting unnecessary personal data.

Do not assume these technologies are already installed or configured. Inspect the actual repositories and connected services before selecting dependencies or changing architecture. Keep real-time media infrastructure separate from ordinary static website hosting where required.

## Delivery direction

Build this as a staged product. Prove the core experience before expanding the building.

1. **Discovery and technical validation** — inspect the Venus ecosystem, define boundaries, verify the Nairobi visual references and test the 3D performance approach.
2. **Nairobi and Venus exterior** — create the city scene, tower model, lighting and cinematic arrival.
3. **Reception and navigation** — build the entrance, welcome flow and navigation into the building.
4. **First virtual boardroom** — deliver one polished, usable shared room.
5. **Real-time collaboration** — synchronised presence, avatars, voice and presentations.
6. **Business virtual offices** — organisation spaces, branding, invitations and access control.
7. **Service centre integration** — connect the service discovery and enquiry journeys to Venus Digital Solutions.
8. **Expansion** — additional floors, offices, rooms, environments and business features.

The first meaningful product milestone is not a huge city or a tower with many empty floors. It is a compelling Nairobi-to-Venus arrival that loads reliably, followed by one genuinely functional virtual office/boardroom.

## Project boundaries

- **VenusHQ is a distinct product experience** for the Venus digital headquarters.
- It should integrate with Venus Digital Solutions where appropriate, without blindly replacing or rewriting the existing Venus Work application.
- Inspect the existing Venus repositories, authentication, service catalogue, hosting and database architecture before proposing integrations.
- Do not make production database, deployment, domain, billing or infrastructure changes without explicit approval.
- Do not expose secrets or commit credentials.
- Do not use unlicensed 3D models, textures, music, logos or other assets.
- The README is the initial product brief. It does not claim that any of the described features have been built.

---

**VenusHQ**  
*One headquarters. Every digital service. A new way to work from Nairobi to everywhere.*
