# VenusHQ meetings — architecture

```
Browser (React)                         Node server (server/)
 ├─ lib/api.ts  ── HTTP ──────────────▶  index.mjs   REST: create / lookup / access / file upload+download
 ├─ meeting/client.ts ── WebSocket ───▶  realtime.mjs lobby, presence, chat, hands, reactions, presentations,
 │                                                     host controls, attendance, WebRTC signalling relay
 └─ meeting/rtc.ts  ◀── WebRTC (peer-to-peer mesh; STUN, optional TURN) ──▶ other participants
```

## Security model
- Meeting passwords and host keys are stored only as **scrypt hashes** (`data/meetings.json`).
- The `POST /api/meetings/:code/access` endpoint exchanges a password (guest role) or host key (host role) for an **HMAC-signed token** that expires after 12 hours. The token authorises the WebSocket and file access. Attempts are rate-limited per IP.
- The host key is shown once, saved on the host's device, and never included in invitations. The meeting password never grants host rights.
- Host-only actions are enforced on the server. Uploaded files are only served to holders of a token for the same meeting.
- `VENUSHQ_SECRET` must be set in production. In development, a random secret is generated in `data/.dev-secret`.

## Media
- Mesh WebRTC uses "perfect negotiation" and needs no external media server or credentials. It is practical for roughly **8 participants with cameras**, or more with audio only. The room capacity setting allows up to 200 people, but larger meetings need an SFU: replace `meeting/rtc.ts` with a LiveKit client, and have the server mint LiveKit tokens instead of relaying signals.
- STUN is configured by default. Participants behind strict NATs or firewalls need a TURN server (`VENUSHQ_TURN_URLS`, `VENUSHQ_TURN_USERNAME`, `VENUSHQ_TURN_CREDENTIAL`). The app shows a hint while TURN is not configured.
- **Presentations**: PDF and images are rendered in the browser with pdf.js. PowerPoint/Keynote files can't be rendered client-side, so users are asked to export to PDF or share their screen. Server-side conversion (e.g. LibreOffice) is a possible later addition.
- **In-person mode**: the host can mute every device's speaker output to prevent echo; microphones keep working. Each participant can also turn off their own speaker.

## Persistence and limits
- Meetings, attendance and upload metadata are stored in a JSON file (single server instance). Meetings expire after `VENUSHQ_MEETING_TTL_DAYS`. Multi-instance deployment would need a shared database and a pub/sub layer for the realtime hub.
- Meeting history is stored per device. VenusHQ has no account system yet; reusing the Venus Supabase authentication is a candidate.

## Tested
- `npm test`: validation, hashing, token tamper and expiry checks, and a full HTTP + WebSocket flow (lobby → admit → chat → permission denial → signalling relay → attendance → end).
- Browser end-to-end (two headless Chromium clients with fake devices): create → wrong password rejected → lobby → admit → unmute → **guest audio and camera received by the host over WebRTC** → chat → hand raise → mute everyone → PDF shared with page sync and rendered by the guest → attendance CSV → end for everyone → ended link state.
- This testing ran on one machine. Connectivity across different networks (NAT/TURN) has not been tested.
