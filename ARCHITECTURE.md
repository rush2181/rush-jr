# RUSH JR. – Architecture

## Overview

```
 iPhone (Expo app)                    Backend (FastAPI)                         Anthropic
┌───────────────────┐  HTTPS/JSON   ┌──────────────────────────────────────┐   ┌─────────┐
│ screens (router)  │ ────────────▶ │ api/      routes, schemas, security  │   │ Claude  │
│ hooks (useChat,   │               │ core/     RushCore, personality,     │──▶│   API   │
│   useSpeech)      │               │           memory (tools + guard)     │   │ + web   │
│ api/client.ts     │ ◀──────────── │ providers/ AIProvider ← Anthropic    │   │ search  │
└───────────────────┘               │           (tool loop)                │   └─────────┘
     no secrets                     │ storage/  Repository                 │
  speech runs in the                │           ├─ SQLite (default)        │
  browser (Web Speech)              │           └─ PostgreSQL (DATABASE_URL)│
                                    └──────────────────────────────────────┘
```

Rule: the app never talks to an AI vendor directly. Every model call, secret and
permission decision lives in the backend.

## Backend (`backend/app`)

| Layer | File(s) | Responsibility |
|---|---|---|
| Config | `config.py` | Typed settings from env / `.env` (`pydantic-settings`). Secrets are `SecretStr`. |
| API | `api/routes.py`, `api/schemas.py` | HTTP endpoints, request validation, response models. |
| Security | `api/security.py` | Optional bearer token (`RUSH_APP_TOKEN`), constant-time compare. |
| CORE | `core/orchestrator.py` | `RushCore.chat()`: load history + memories → call provider with tools → persist. |
| MEMORY | `core/memory.py` | Memory tools (`save_memory`, `update_memory`, `delete_memory`), the content guard, limits, rendering of memories into the prompt. |
| PERSONALITY | `core/personality.py` | Frozen, versioned system prompt (incl. memory rules). |
| Providers | `providers/base.py`, `anthropic_provider.py`, `registry.py` | Vendor-neutral `AIProvider` protocol + Claude implementation with a tool loop. |
| Storage | `storage/repository.py`, `storage/models.py` | `Repository` protocol; one SQL implementation for SQLite and PostgreSQL (`build_repository`). |
| App factory | `main.py` | `create_app(settings, provider, repo)` wires everything; tests inject doubles. |

### Request flow: `POST /api/v1/chat`

1. Pydantic validates `{message, conversation_id?}` (trimmed, non-blank, size limit, no extra fields).
2. Token check if `RUSH_APP_TOKEN` is set.
3. `RushCore` loads the last `RUSH_HISTORY_WINDOW` messages (window always starts on a user turn)
   and all memories (if memory is on).
4. The system prompt has two blocks: the frozen personality (cached with `cache_control`) and a
   small per-request block (date + memories), so memory changes don't invalidate the cache.
5. `AnthropicProvider` calls `client.beta.messages.create` with:
   - model `claude-opus-5-5`, `output_config.effort` from settings (default `medium`),
     adaptive thinking (the model's default; not configured explicitly),
   - server-side refusal fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`):
     if a safety classifier declines, the API retries on a fallback model in the same call,
   - tools: the three memory tools (strict schemas) and, if `RUSH_WEB_SEARCH`, the
     `web_search` server tool (max 3 searches per message).
   The provider runs a manual loop (max 8 steps): on `tool_use` it executes the memory tools
   (in a thread) and sends all results back in one message; on `pause_turn` (long server-side
   search) it resends to continue. Within a turn, assistant content is passed back unchanged
   (thinking blocks included). Only the final text is stored.
6. SDK errors are mapped to `ProviderError` subclasses → stable JSON errors with safe messages.
7. On success, the user message and reply are stored **in one transaction**. On failure, nothing
   is stored, so the history always alternates user/assistant.

### Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Status, model, whether AI is configured (never the key) |
| POST | `/api/v1/chat` | token* | Send a message, get Claude's reply |
| GET | `/api/v1/conversations` | token* | List conversations (newest first) |
| GET | `/api/v1/conversations/{id}/messages` | token* | Full history |
| DELETE | `/api/v1/conversations/{id}` | token* | Delete a conversation and its messages |
| GET | `/api/v1/memories` | token* | `{enabled, items}` |
| POST | `/api/v1/memories` | token* | Add a memory manually (guarded) |
| PATCH | `/api/v1/memories/{id}` | token* | Edit content / category |
| DELETE | `/api/v1/memories/{id}` | token* | Forget one memory |
| DELETE | `/api/v1/memories?confirm=true` | token* | Forget all (refused without `confirm=true`) |
| PUT | `/api/v1/memories/settings` | token* | `{enabled}`: memory on/off |

`POST /api/v1/chat` also returns `memory_events` (`saved` / `updated` / `deleted` + the memory),
so the app can show exactly what was written.

\* only if `RUSH_APP_TOKEN` is set.

Error format everywhere: `{"error": "<code>", "message": "<safe text>"}`.

### MEMORY ENGINE

- **Who decides what is saved:** Claude, through the memory tools, following the rules in the
  system prompt: save when asked ("merk dir…", "remember…") or for clearly lasting facts
  and preferences; never transient details; update instead of duplicating; delete on "vergiss…".
- **Hard guard on the server** (`check_content`), independent of the model: rejects empty or
  over-long text (500 chars), passwords/PINs/API keys written as "… ist/is/: value", IBANs and
  Luhn-valid card numbers. Max 300 memories. Errors go back to Claude as `is_error` tool results.
- **Transparency:** every write returns a memory event shown as a chip under the reply; the Memory
  screen shows, edits and deletes everything; a global switch turns saving and use off.
- **Retrieval:** all memories (≤300 short lines) go into the per-request system block. No vector
  search needed at this size; revisit if the limit grows.

### Storage

`SQLRepository` holds all SQL once (portable schema: TEXT ids, ISO-8601 timestamps,
per-conversation `seq`). `SQLiteRepository` uses one locked connection; `PostgresRepository`
(psycopg 3) opens a connection per operation, which suits serverless Postgres such as Neon.
`DATABASE_URL` selects Postgres; otherwise SQLite at `RUSH_DATABASE_PATH`. Tables are created
with `CREATE TABLE IF NOT EXISTS`; add a migration tool (Alembic) before the first schema change.

### Adding another AI provider

Implement `AIProvider.complete(system, turns, tools) -> Completion`, map vendor errors onto
`ProviderError` subclasses, register it in `providers/registry.py`. CORE needs no changes.

## App (`app/src`)

| Folder | Content |
|---|---|
| `app/` | Expo Router screens: `index` (dashboard), `chat`, `voice`, `tasks`, `memory`, `settings`, `_layout` |
| `components/` | `Screen`, `Orb`, `Composer`, `MessageBubble` (+ memory chips), `TypingIndicator`, `ErrorBanner`, `Header`/`Wordmark`, `ModuleCard`, `PlannedFeature`, `Toggle`, `Icons` |
| `hooks/` | `useChat` (optimistic send, retry, history load, memory events), `useSpeech` (Web Speech API), `useBackendStatus`, `useHydrated` |
| `lib/` | `confirm` (destructive-action dialog that also works on web), `prefs` (device-local settings) |
| `api/` | `client.ts` (fetch + timeout + typed `ApiError`), `types.ts` (mirrors backend schemas) |
| `theme/tokens.ts` | Colors, spacing, radius, typography |
| `config.ts` | Public config from `EXPO_PUBLIC_*` |

Design: deep navy/black gradient, electric cyan accents, animated orb (React Native
`Animated`, native driver), glass input pill, blue bottom glow. No icon font: the few
icons are drawn with Views to keep dependencies minimal.

Tasks shows an explicit "isn't available yet" screen (`PlannedFeature`) and never
simulates functionality.

**VOICE ENGINE (web):** `useSpeech` feature-detects `SpeechRecognition` /
`webkitSpeechRecognition` (speech-to-text, one utterance per tap, language DE/EN) and
`speechSynthesis` (reads replies aloud; tap the orb to interrupt). Because iOS only plays
speech started by a tap, a silent utterance "unlocks" audio inside the tap handler. On iOS,
speech recognition in Home Screen web apps is unreliable (WebKit bug 321436); the screen then
tells the user to use the keyboard's dictation mic and still reads replies aloud. The voice
screen uses the normal chat endpoint, so memory works by voice too. The native app build does
not have voice yet (planned: `expo-speech` + a native speech-recognition module).

## Planned modules (where they plug in)

| Module | Plugs in at | Phase |
|---|---|---|
| VOICE ENGINE (native) | `expo-speech` + native speech recognition in the iOS build | 2 |
| ACTION ENGINE | Claude tool use in `RushCore`; tool registry with per-tool risk level; "important" tools return a pending action the user must approve in the app; no shell/code execution tools | 3 |
| INTELLIGENCE ENGINE | Multi-step planning and research on top of the action engine (web search already available) | 3–4 |
| Streaming | SSE endpoint + incremental rendering in `useChat` | 2 |
