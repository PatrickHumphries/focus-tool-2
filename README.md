# Lamplit

A single-player, browser-based cozy productivity room. You sign in, land in a lamplit
bedroom where your character is already typing at the desk, and work with a Pomodoro
timer, tasks, a notebook, habits, a calendar and session history — while the sun goes
down outside the window.

- **Stack:** Next.js 16 (App Router) · React 19 · PixiJS 8 · PostgreSQL + Drizzle ·
  Better Auth (Google + Apple) · TanStack Query · Vitest · Playwright
- **Art:** 100% original pixel art drawn by code in `src/art/` (no image generator
  was available). `npm run art` regenerates every room texture reproducibly.

---

## Run it locally

Requirements: Node 20.19+ (tested on 24), npm. PostgreSQL is optional (see step 2).

```bash
npm install
cp .env.example .env.local          # then fill in the secrets below

# 1) generate secrets (paste into .env.local)
node -e "console.log('BETTER_AUTH_SECRET=' + require('crypto').randomBytes(32).toString('base64'))"
node -e "console.log('TOKEN_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('base64'))"

# 2) start PostgreSQL — either, in its own terminal (no Docker needed):
npm run db:local                    # real PostgreSQL on localhost:54329 (data in .pgdata/)
#    or with Docker, then set DATABASE_URL=postgres://lamplit:lamplit@localhost:5432/lamplit
npm run db:up

# 3) create the tables
npm run db:migrate

# 4) run
npm run dev                         # http://localhost:3000
```

Without OAuth credentials the sign-in page renders (with the live bedroom behind it) but
both buttons are disabled, and the workspace stays locked — that is intentional. Add
the Google and/or Apple credentials below to sign in.

Production: `npm run build && npm start`.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `BETTER_AUTH_URL` | yes | Public base URL, e.g. `http://localhost:3000` (used for callbacks) |
| `BETTER_AUTH_SECRET` | yes | 32+ random bytes; signs sessions |
| `TOKEN_ENCRYPTION_KEY` | yes | 32 random bytes (base64); encrypts Google Calendar tokens at rest |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | for Google sign-in | OAuth web client |
| `APPLE_CLIENT_ID` | for Apple sign-in | Apple **Services ID** |
| `APPLE_CLIENT_SECRET` | Apple (option A) | A pre-generated client-secret JWT |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | Apple (option B) | Lamplit signs the client-secret JWT at startup from your `.p8` key |
| `APPLE_APP_BUNDLE_IDENTIFIER` | optional | Only if you also sign in from a native iOS app |
| `GOOGLE_CALENDAR_CLIENT_ID`, `..._SECRET` | optional | Separate client for calendar; defaults to the sign-in client |
| `GOOGLE_CALENDAR_SCOPE` | optional | Defaults to `https://www.googleapis.com/auth/calendar.events.owned.readonly` |
| `TEST_AUTH_SECRET` | **tests only** | Enables the guarded fixture sign-in endpoint. Never set in production. |
| `GOOGLE_OAUTH_*_URL`, `GOOGLE_CALENDAR_API_URL` | tests only | Point Google endpoints at the fixture server |

## Your account-setup checklist

**Google (sign-in + calendar)** — Google Cloud Console:
1. Create a project → *APIs & Services* → *Enable APIs* → enable **Google Calendar API**.
2. *OAuth consent screen*: app name, support email, add scopes `openid`, `email`, `profile`
   and `…/auth/calendar.events.owned.readonly`. While in *Testing*, add your Google
   account as a test user. (Publishing to production requires Google's verification of
   the calendar scope.)
3. *Credentials* → *Create OAuth client ID* → *Web application*.
   - Authorized JavaScript origin: `http://localhost:3000`
   - Authorized redirect URIs:
     - `http://localhost:3000/api/auth/callback/google` (sign-in)
     - `http://localhost:3000/api/calendar/google/callback` (calendar connection)
4. Put the ID/secret in `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

**Apple (sign-in)** — Apple Developer account:
1. *Identifiers* → an **App ID** with *Sign in with Apple* enabled.
2. *Identifiers* → a **Services ID** (this is `APPLE_CLIENT_ID`); enable *Sign in with
   Apple*, set your domain and the return URL `https://<your-domain>/api/auth/callback/apple`.
   Apple requires HTTPS and a real domain — for local testing use an HTTPS tunnel
   (e.g. `cloudflared tunnel --url http://localhost:3000`) and set `BETTER_AUTH_URL` to
   the tunnel URL.
3. *Keys* → create a key with *Sign in with Apple*; note the **Key ID**, download the
   `.p8` file, and note your **Team ID**. Set `APPLE_TEAM_ID`, `APPLE_KEY_ID` and paste
   the `.p8` contents into `APPLE_PRIVATE_KEY` (literal `\n` is fine).

Callback URLs at a glance (replace the origin in production):

| Flow | URL |
| --- | --- |
| Google sign-in | `{BETTER_AUTH_URL}/api/auth/callback/google` |
| Apple sign-in | `{BETTER_AUTH_URL}/api/auth/callback/apple` (HTTPS only) |
| Connect Google Calendar | `{BETTER_AUTH_URL}/api/calendar/google/callback` |

## Tests

```bash
npm run lint
npm run typecheck
npm test            # Vitest: unit + integration (uses database lamplit_test, auto-created)
npm run test:e2e    # builds, then Playwright journeys (database lamplit_e2e, auto-created)
```

The test databases are derived from `DATABASE_URL` (same server, `lamplit_test` /
`lamplit_e2e`) and are created and migrated automatically. Playwright starts the app
with `next start` on port 3200 plus a Google fixture server on port 3999.

On Windows, `npm test` / `npm run test:e2e` go through `scripts/with-real-cwd.mjs`,
which works around Vitest loading itself twice when the drive letter is lower-case.

## What works

- **Sign-in gate.** `/room` and every `/api/*` route require a Better Auth session; the
  user id always comes from the verified session and every query is scoped by it.
- **The bedroom.** A 480×270 logical scene rendered by Pixi, scaled to fit with its
  aspect ratio preserved. Separate layers for sky, room shell, blinds, decor, prints,
  string lights, rug, lamp, monitor/screen, mug, desk (back + front), chair (+ armrest),
  bed, pillow, quilt (flat / over a sleeper), lighting (lamp pool, rim light, string
  glows, window glow) and a multiply ambient layer. On tall screens the floorboards
  continue below the room; on phones the camera zooms in, follows the character between
  desk and bed, and can be dragged sideways. Rendering pauses while the tab is hidden.
- **Character.** Modular: skin tone, 5 hairstyles × 6 colours, 4 tops × 6 colours,
  3 bottoms × 4 colours, cap, headphones, round/square glasses, stubble/mustache/beard.
  Activities: **Type**, **Write**, **Read** at the desk; **Sleep**, **Relax** on the bed.
  The desk front hides the knees; the quilt covers the sleeper; the cap is hung on the
  bedpost while sleeping. Pointer (click the desk/bed) and keyboard (Tab to the desk/bed
  button, Enter, arrow keys) both open the same activity menu.
- **Room choices.** 3 bedding sets, 3 desk finishes, 3 print sets, sunset/night views,
  independently switchable lamp and string lights. Appearance, room and activity persist.
- **Focus.** Pomodoro with editable focus/short/long durations and long-break cadence;
  start, pause, resume, skip break, end session. Remaining time is derived from saved
  timestamps; the server reconciles phase boundaries under a row lock and records each
  completed run once (unique `run_id`), even with several tabs or reloads.
- **Tasks** (Today / Upcoming / Completed, notes, due dates, edit, reopen, delete),
  **Notebook** (multiple notes, search, autosave with visible state, drafts survive
  switching notes/panels, local backup and retry on failure), **Habits** (check a day,
  correct any of the last 14 days, no streaks), **Calendar** (month view, day agenda,
  tasks + app events + Google events with labels, all-day as dates, timed in your
  timezone) and **Session history** (completed sessions, total focused time).
- **Google Calendar** is a separate "Connect" action with PKCE + state bound to the
  signed-in user, the narrowest read-only scope, offline refresh tokens encrypted
  server-side, recurring instances expanded (`singleEvents=true`), all-day end dates
  converted from exclusive to inclusive, reconnect/disconnect (with token revocation),
  and graceful fallbacks when access is declined or Google is down.

## Verification status

**Verified automatically with fixtures** (all passing at the time of writing:
59 Vitest tests, 13 Playwright journeys):

1. Signed-out visitors are redirected from `/room` and get 401 from every private API;
   two test users cannot read, edit or delete each other's tasks, notes, events, habits.
2. Start focus → switch to Read → write a note → reload: timer still running and
   reconciled, note intact, activity still Read. A failed save shows a retry and keeps text.
3. A 1-minute session with two tabs open (plus a third client reloading) records exactly
   one history entry.
4. A dated task appears in the calendar, moves when its date is edited from the
   calendar, and completes from there; an all-day event stays on its date in
   `America/Los_Angeles`.
5. An **Apple** fixture user connects the **fixture** Google Calendar, sees Google +
   app events together (correct labels, all-day dates, local times, recurring
   instances, cancelled events hidden), keeps the same identity, then disconnects:
   Google entries disappear, app data remains, the token is revoked. Declined consent
   and a Google outage leave the calendar usable.
6. Customising skin, hair, glasses, beard, cap, headphones and bedding persists across a
   second browser; layering rules (hat over hair, band on top, hands on props, seat on
   chair, sleeper fully under the quilt) are asserted for several looks and every pose.
7. At 1366×768 and 390×844, pointer and keyboard routes select an activity, start a
   timer and write a note; room-only view and its exit work.

Fixture identities come from `POST /api/test-auth/sign-in`, which returns 404 unless
the server has `TEST_AUTH_SECRET` set **and** the request carries it. Google is
replaced by `tests/fixtures/google-mock.ts`.

**Requires your credentials for a live check (not exercised here):**
- Real **Sign in with Google** and **Sign in with Apple** round trips (Apple also needs
  an HTTPS domain).
- Real **Google Calendar** consent, token refresh against Google, and live event data.

## Screenshots

In `screenshots/` (regenerated by `npm run test:e2e`):

- `01-bedroom-sunset.png` — the unobstructed bedroom
- `laptop-pointer-notebook.png`, `laptop-keyboard-notebook.png` — a productivity panel in use
- `06-custom-typing.png`, `06-custom-reading.png`, `06-custom-sleeping.png`,
  `06-custom-relaxing.png` — a customised character in four activities
- `07-night-lamp-off.png` — night view, lamp off, other bedding/desk/prints
- `laptop-room-view.png` — room-only view with just the timer
- `mobile-room.png`, `mobile-pointer-notebook.png`, `mobile-calendar.png` — phone layout
- `character-sheet.png` — five looks × five activities from the shared renderer

## Editing the art

| What | Where |
| --- | --- |
| Scene size, draw order, hotspots, light positions | `src/art/data/scene.json` |
| Bedding / desk / print / window variants | `src/art/data/room-options.json` |
| Character options and colour ramps | `src/art/data/appearance.json` |
| Pose anchors and animation frames | `src/art/data/poses.json` |
| Room painters (one function per piece) | `src/art/room/*.ts` |
| Head grid, hair/cap/headphone fitting | `src/art/character/head.ts` |
| Body, clothing, props | `src/art/character/render.ts` |

`npm run art` rewrites `public/art/room/*.png` + `manifest.json` and writes full-scene
composites to `art-preview/`. `npm run art:sheet` renders the character contact sheet.
The character is rendered at runtime from the same code in the room and in the
Customize preview.

The supplied `references/style-guide.png` is a visual reference only and is not used
by the app.

## Deferred (by design for this release)

Music, companions, collectibles, multiplayer, extra rooms, cosmetic economies, rich-text
notes, and push/sound notifications at the end of a session.
