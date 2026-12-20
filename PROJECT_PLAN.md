# RUSH JR. – Project Plan

## Phase 1 – Foundation ✅

- [x] Project structure (`app/`, `backend/`), docs
- [x] Expo app (SDK 58, Expo Router, TypeScript strict)
- [x] RUSH JR. interface: dashboard, orb, glass composer, design tokens
- [x] Conversation screen with loading, error and retry states
- [x] FastAPI backend with validation, uniform errors, optional app token
- [x] Claude via backend (Anthropic SDK, `claude-opus-5-5`, refusal fallback)
- [x] Persistent conversation history (SQLite), list/load/delete
- [x] Personality engine (versioned system prompt)
- [x] Backend tests (18), TypeScript check, iOS bundle build
- [x] Web app for the iPhone Home Screen via GitHub Pages (icon, full-screen, connection settings in the app)

### How Phase 1 was verified

| Check | Result |
|---|---|
| `pytest` (API, storage, history window, auth, error mapping, Claude request shape) | 18 passed |
| Real SDK against a local mock HTTP server (request body + beta header on the wire) | OK |
| `uvicorn` startup, `/health`, `/chat` without key → 503 with safe message | OK |
| `tsc --noEmit` | 0 errors |
| `expo export --platform ios` (Metro bundle) | OK; no secrets in bundle |
| Browser test (Playwright, iPhone viewport) of home → chat → follow-up → back, against the real backend with a test provider | OK, no console errors |
| Offline backend → "Can't reach" banner with retry | OK |
| **A real reply from Claude** | **Not tested yet**: no API key in the dev environment. Next step: set `ANTHROPIC_API_KEY` and send one message. |
| Running on a physical iPhone / simulator | Not tested (no Mac/device in the dev environment) |

## Phase 2 – Memory, Voice, Hosting (in progress, this version)

- [x] MEMORY ENGINE: Claude saves/updates/deletes memories via tools ("merk dir…", "vergiss…"),
      memories go into every conversation, server-side guard against secrets, limits
- [x] Memory screen: on/off switch, list with category and source, add, edit, forget, forget all
- [x] "Remembered" chips under replies (every write is visible)
- [x] Web search (Claude's server-side `web_search` tool, max 3 per message, switchable)
- [x] VOICE ENGINE (web): speech-to-text (Web Speech API), spoken replies, DE/EN, interrupt,
      honest fallback to keyboard dictation where recognition is unavailable
- [x] PostgreSQL storage (`DATABASE_URL`), same code path as SQLite
- [x] One-click backend hosting: `render.yaml` (Render) + Neon Postgres guide in README
- [x] Fixes: delete confirmations now work on web (`Alert.alert` is a no-op there); Enter sends on web
- [ ] Streaming replies (SSE)
- [ ] Native voice (iOS build): `expo-speech` + native speech recognition
- [ ] Markdown rendering

### How Phase 2 was verified

| Check | Result |
|---|---|
| `pytest`: memory tools, guard (blocks password/PIN/IBAN/card, allows normal text), memory API, on/off, tool loop, `pause_turn` + container, web-search tool, error mapping | 39 passed |
| Same repository tests against a real PostgreSQL 16 | passed (3 tests) |
| Browser test (Playwright, iPhone viewport, static web export like GitHub Pages, real backend on PostgreSQL, scripted test model calling the real memory tools): chip appears → memory reaches the next request → memory screen add/edit/blocked PIN/forget/off survives reload → off means no tools and no memories in the prompt → voice: recognition → reply → memory chip → spoken in de-DE → language saved → forget all → fallback without recognition | all OK; only console error is the intended 422 for the blocked PIN |
| `tsc --noEmit`, `expo export --platform ios` | OK |
| **Real Claude deciding when to save a memory, real web search** | **Not tested**: no API key in the dev environment |
| **Speech recognition on a real iPhone** | **Not tested**; the browser test used a simulated recognizer. Known to be unreliable in iOS Home Screen web apps |
| Render/Neon deployment | Not tested (needs the user's accounts); `render.yaml` follows Render's blueprint format |

## Known limitations

- No streaming: the full reply appears at once (typing indicator while waiting).
- Single user, no accounts. `RUSH_APP_TOKEN` is a shared secret, entered once in the app's
  System screen and stored on the device (not part of the public web build).
- No HTTPS built in: put a reverse proxy (Caddy/nginx) or tunnel in front before using it outside your LAN.
- Context = last 40 messages; older messages of very long conversations are not sent to the model.
- Tasks and calendar are not implemented. Their screen says so plainly; RUSH JR. is also
  instructed to say these aren't available. (Memory, web search and web voice came in Phase 2.)
- Web search is billed per search by Anthropic in addition to tokens; switch off with `RUSH_WEB_SEARCH=false`.
- Free Render servers sleep after 15 minutes; the first message afterwards takes about a minute.
- Markdown in replies is shown as plain text.
- No rate limiting on the backend.
- Web app (GitHub Pages) needs an HTTPS backend; Home Screen web apps can't use all native features (relevant for Voice later).

## Phase 3 – Actions

- ACTION ENGINE via Claude tool use: `create_task`, `list_tasks`, `prepare_calendar_event`, `search`
- Per-tool risk level; important actions become "pending" and need an explicit tap to approve
- Tasks screen backed by real data
- Never any tool that executes shell commands or arbitrary code

## Phase 4 – Intelligence & Hardening

- Multi-step planning, research, summarization
- Database migrations (Alembic)
- Real authentication (accounts / device keys), rate limiting, HTTPS deployment
- EAS build for TestFlight
