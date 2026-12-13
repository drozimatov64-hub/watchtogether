# WatchTogether

**Different places. One screen. Together.**
Real-time watch parties: a server-authoritative synchronized video player, live chat, voice, reactions, friends and rooms.

Built by [@roz1matoff_me](https://t.me/roz1matoff_me).

---

## What is real, and what isn't

| Feature | Status |
|---|---|
| Auth (email + password, verification, reset), profiles, avatars | Implemented (Supabase Auth) |
| Rooms: create, public/private, password, join by link or code, capacity, lock, end | Implemented |
| Synchronized playback (play/pause/seek/rate, late join, reconnect, drift correction) | Implemented, server-authoritative; covered by 37 multi-client integration tests |
| Sources: YouTube (IFrame API), direct `.mp4/.webm` links, uploaded files | Implemented |
| Chat (history, typing, delete, moderation), reactions | Implemented |
| Roles: host / moderator / member, mute, remove, promote, transfer host (enforced on the server) | Implemented |
| Friends, invitations, notifications (+ preferences), presence, history | Implemented |
| Voice chat (LiveKit) | **Fully integrated but needs your LiveKit keys.** Without them the UI honestly says "Voice chat is unavailable". Nothing is faked. |
| Google sign-in | Wired; needs the provider enabled in Supabase, then `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true` |
| Testimonials | **Intentionally empty.** Invented quotes would be fake. Add real ones to `TESTIMONIALS` in `lib/site-content.ts` and the section appears. |

Not supported by design: Netflix, Disney+, Prime Video, Max, Hulu, Apple TV+ and other DRM services. Links to them are rejected with an explanation. There is no DRM bypass, screen capture or re-streaming.

## Architecture

```
Browser ── Next.js (App Router) ── Supabase (Postgres + Auth + Storage, RLS everywhere)
   │
   ├── Socket.IO ── Realtime service (server/)  ── Supabase (service role)
   │                 playback authority, chat, presence, moderation
   └── LiveKit (voice)  ◄── short-lived tokens from /api/livekit/token
```

* **Reads** go straight from the browser to Supabase and are limited by **Row Level Security**.
* **Privileged writes** (join room, change roles, playback) run in trusted server code (Next server actions or the realtime service) after verifying the session and the member's role. Roles are never trusted from the client.
* **Playback model.** The server stores one state per room: `(isPlaying, position, rate)` valid at a server timestamp, plus a `version`. Position is derived (`position + elapsed × rate`), never ticked. Clients apply only newer versions, hide the native player controls (so local actions can't create event loops), measure clock offset with NTP-style pings, and correct drift: ignore < 0.35 s, nudge playback rate up to 1.5 s, otherwise seek. A heartbeat every 5 s catches missed events. Browsers that block autoplay show a "Click to join playback" overlay.
* Shared pure logic (`lib/shared/`) is used by both the browser and the realtime server, so validation and permissions can't drift apart.

```
app/            Next.js routes, server actions, API routes
components/     UI (ui/, marketing/, room/, settings/ ...)
hooks/          use-room (socket lifecycle), use-playback-sync
lib/shared/     playback engine, protocol (zod), permissions, video validation, rate limiter
server/         Socket.IO realtime service
supabase/migrations/   SQL schema, RLS policies, storage, SQL functions
tests/unit/     Vitest (84 tests)   tests/e2e/   Playwright
```

## Database

Migrations in `supabase/migrations/` (already applied to the Supabase project `ektwtkgkzoboblmbwmza`):

1. `core_schema`: profiles, notification_preferences, rooms, room_members, room_invitations, room_messages, room_playback_state, friendships, notifications, room_history, moderation_actions; signup trigger that creates profile + preferences.
2. `rls_policies`: RLS on every table, `private` schema helper functions, column-level grants (the room password hash is unreadable by clients).
3. `storage`: `avatars`, `room-covers` (public), `room-media` (private, members only via signed URLs); per-user folder policies.
4. `room_functions`: atomic `join_room_member` (capacity / lock / ban under a row lock) and `transfer_room_host`; callable only by the service role.

To use a different Supabase project, run the four files in order in the SQL editor (or `supabase db push`).

## Local development

```bash
npm install
cp .env.example .env.local     # fill in the values (below)
npm run dev:all                # Next on :3000 + realtime on :4000
```

Required environment (see `.env.example`):

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | public values |
| `SUPABASE_SERVICE_ROLE_KEY` | web (server) + realtime | **secret**, Dashboard → Project Settings → API. Never `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_APP_URL` | web | used for invite links |
| `NEXT_PUBLIC_REALTIME_URL` | web | public URL of the realtime service |
| `ALLOWED_ORIGINS` | realtime | comma-separated web origins |
| `NEXT_PUBLIC_LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | web (server) | optional, enables voice |

### Supabase Auth settings (one-time)

Dashboard → Authentication → URL Configuration:
* **Site URL**: your production URL.
* **Redirect URLs**: `<APP_URL>/auth/callback`, `<APP_URL>/auth/confirm`, and `http://localhost:3000/**` for local work.

Recommended: enable **Leaked password protection** (Authentication → Sign In / Providers → Email).
Optional Google: enable the Google provider with your OAuth client, then set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`.

## Voice (LiveKit)

Create a free project at livekit.io, then set the three LiveKit variables. The server issues short-lived tokens (`/api/livekit/token`) only to active, non-banned room members; members muted by a moderator get a token without publish rights. The API secret never reaches the browser.

## Deployment

You need **two** services, because Socket.IO needs a long-lived Node process (serverless functions can't hold WebSockets):

1. **Realtime service → Railway** (or Fly, Render, any container host)
   * New project → deploy this repo. Set the service's Dockerfile path to `Dockerfile.realtime` and its health check to `/health` (there is deliberately no root `railway.json`, so a second Railway service can build the web app from the same repo).
   * Variables: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS=https://your-web-domain`, optional LiveKit vars (for server-side voice mute/remove).
   * Generate a public domain and copy it (e.g. `https://watchtogether-rt.up.railway.app`).
2. **Web app → Vercel** (or Netlify with the Next.js runtime, or a second Railway service with `npm run build` / `npm start`)
   * Variables: the Supabase trio, `NEXT_PUBLIC_APP_URL=https://your-web-domain`, `NEXT_PUBLIC_REALTIME_URL=<realtime URL from step 1>`, optional LiveKit vars.
   * Security headers/CSP are set in `next.config.ts` from those URLs, so set them **before** building.
3. Add the production URL to Supabase Auth redirect URLs (above) and put the web domain into the realtime service's `ALLOWED_ORIGINS`.

## Testing

```bash
npm run typecheck
npm test                 # 84 unit + realtime integration tests (real socket.io clients, many simultaneous users)
npm run build && npm run test:e2e
CHROME_CHANNEL=chrome npm run test:e2e     # use an installed Chrome instead of `npx playwright install chromium`
```

`tests/e2e/room-multiuser.spec.ts` runs two real browsers through create → join → chat against a live Supabase project and the realtime service. It is skipped unless `E2E_USER_A_EMAIL/PASSWORD` and `E2E_USER_B_EMAIL/PASSWORD` (two confirmed accounts) are set.

## Security notes

* RLS on all tables; the service role key is only used in server code.
* Every socket payload is validated with zod; per-user rate limits on chat, playback, moderation; idempotency keys (`actionId` / `clientId`) make retried events safe.
* Video URLs: https only, no embedded credentials, no private/local addresses, protected streaming services blocked, uploads restricted to `<your uid>/<file>.mp4|webm` in a private bucket.
* Chat text is rendered as plain text (no HTML injection). CSP, `X-Frame-Options: DENY`, `Referrer-Policy` set globally.
* Room passwords are bcrypt-hashed; join attempts are rate limited.

## Known limits (honest list)

* Removing a member also bans them from that room.
* A private room doesn't notify friends when someone joins.
* YouTube can't change speed smoothly, so drift there is corrected by seeking, not by nudging.
* Some YouTube videos disallow embedding; the player shows the reason instead of failing silently.
* Playwright's multi-user test and a live end-to-end run against a real database require your service role key and two test accounts; they have not been run on the author's side.
