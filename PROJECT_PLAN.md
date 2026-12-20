# RUSH JR. – Project Plan

## Phase 1 – Foundation ✅ (this version)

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

## Known limitations (Phase 1)

- No streaming: the full reply appears at once (typing indicator while waiting).
- Single user, no accounts. `RUSH_APP_TOKEN` is a shared secret, entered once in the app's
  System screen and stored on the device (not part of the public web build).
- No HTTPS built in: put a reverse proxy (Caddy/nginx) or tunnel in front before using it outside your LAN.
- Context = last 40 messages; older messages of very long conversations are not sent to the model.
- Voice, tasks, calendar, web search and long-term memory are not implemented. Their screens
  say so plainly; RUSH JR. is also instructed to say these aren't available.
- Markdown in replies is shown as plain text.
- No rate limiting on the backend.
- Web app (GitHub Pages) needs an HTTPS backend; Home Screen web apps can't use all native features (relevant for Voice later).

## Phase 2 – Memory, Voice, Streaming

- Streaming replies (SSE) with interruptible generation
- MEMORY ENGINE: long-term memories table, retrieval into context, view/edit/delete in app,
  explicit consent before storing anything sensitive, global on/off switch
- VOICE ENGINE: speech-to-text input, text-to-speech output, speaking state on the orb, interrupt
- Markdown rendering

## Phase 3 – Actions

- ACTION ENGINE via Claude tool use: `create_task`, `list_tasks`, `prepare_calendar_event`, `search`
- Per-tool risk level; important actions become "pending" and need an explicit tap to approve
- Tasks screen backed by real data
- Never any tool that executes shell commands or arbitrary code

## Phase 4 – Intelligence & Hardening

- Multi-step planning, research, summarization
- PostgreSQL repository + migrations
- Real authentication (accounts / device keys), rate limiting, HTTPS deployment
- EAS build for TestFlight
