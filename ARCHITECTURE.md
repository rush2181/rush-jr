# RUSH JR. – Architecture

## Overview

```
 iPhone (Expo app)                    Backend (FastAPI)                         Anthropic
┌───────────────────┐  HTTPS/JSON   ┌──────────────────────────────────────┐   ┌─────────┐
│ screens (router)  │ ────────────▶ │ api/      routes, schemas, security  │   │ Claude  │
│ hooks (useChat)   │               │ core/     RushCore, personality      │──▶│   API   │
│ api/client.ts     │ ◀──────────── │ providers/ AIProvider ← Anthropic    │   └─────────┘
└───────────────────┘               │ storage/  ConversationRepository     │
     no secrets                     │           └─ SQLite (Phase 1)        │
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
| CORE | `core/orchestrator.py` | `RushCore.chat()`: load context → call provider → persist. |
| PERSONALITY | `core/personality.py` | Frozen, versioned system prompt. |
| Providers | `providers/base.py`, `anthropic_provider.py`, `registry.py` | Vendor-neutral `AIProvider` protocol + Claude implementation. |
| Storage | `storage/repository.py`, `storage/models.py` | `ConversationRepository` protocol + SQLite implementation. |
| App factory | `main.py` | `create_app(settings, provider, repo)` wires everything; tests inject doubles. |

### Request flow: `POST /api/v1/chat`

1. Pydantic validates `{message, conversation_id?}` (trimmed, non-blank, size limit, no extra fields).
2. Token check if `RUSH_APP_TOKEN` is set.
3. `RushCore` loads the last `RUSH_HISTORY_WINDOW` messages (window always starts on a user turn).
4. `AnthropicProvider` calls `client.beta.messages.create` with:
   - model `claude-opus-5-5`, `output_config.effort` from settings (default `medium`),
     adaptive thinking (the model's default; not configured explicitly),
   - server-side refusal fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`):
     if a safety classifier declines, the API retries on a fallback model in the same call.
5. SDK errors are mapped to `ProviderError` subclasses → stable JSON errors with safe messages.
6. On success, the user message and reply are stored **in one transaction**. On failure, nothing
   is stored, so the history always alternates user/assistant.

### Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Status, model, whether AI is configured (never the key) |
| POST | `/api/v1/chat` | token* | Send a message, get Claude's reply |
| GET | `/api/v1/conversations` | token* | List conversations (newest first) |
| GET | `/api/v1/conversations/{id}/messages` | token* | Full history |
| DELETE | `/api/v1/conversations/{id}` | token* | Delete a conversation and its messages |

\* only if `RUSH_APP_TOKEN` is set.

Error format everywhere: `{"error": "<code>", "message": "<safe text>"}`.

### Adding another AI provider

Implement `AIProvider.complete(system, turns) -> Completion`, map vendor errors onto
`ProviderError` subclasses, register it in `providers/registry.py`. CORE needs no changes.

### Moving to PostgreSQL

Implement `ConversationRepository` for Postgres (same methods, same portable schema:
TEXT ids, ISO-8601 timestamps, per-conversation `seq`). Swap it in `create_app`.
At that point, consider SQLAlchemy + Alembic for migrations.

## App (`app/src`)

| Folder | Content |
|---|---|
| `app/` | Expo Router screens: `index` (dashboard), `chat`, `voice`, `tasks`, `memory`, `settings`, `_layout` |
| `components/` | `Screen`, `Orb`, `Composer`, `MessageBubble`, `TypingIndicator`, `ErrorBanner`, `Header`/`Wordmark`, `ModuleCard`, `PlannedFeature`, `Icons` |
| `hooks/` | `useChat` (optimistic send, retry, history load), `useBackendStatus` |
| `api/` | `client.ts` (fetch + timeout + typed `ApiError`), `types.ts` (mirrors backend schemas) |
| `theme/tokens.ts` | Colors, spacing, radius, typography |
| `config.ts` | Public config from `EXPO_PUBLIC_*` |

Design: deep navy/black gradient, electric cyan accents, animated orb (React Native
`Animated`, native driver), glass input pill, blue bottom glow. No icon font: the few
icons are drawn with Views to keep dependencies minimal.

Planned modules (Voice, Tasks) show an explicit "isn't available yet" screen
(`PlannedFeature`) and never simulate functionality. Memory already shows real stored
conversation history with delete; long-term memory is marked as Phase 2.

## Planned modules (where they plug in)

| Module | Plugs in at | Phase |
|---|---|---|
| MEMORY ENGINE | `core/` retrieves memories before the provider call; new `memories` table + API; explicit consent for sensitive data | 2 |
| VOICE ENGINE | App: `expo-speech` / speech recognition; backend stays text-only, or adds a STT/TTS provider interface | 2 |
| ACTION ENGINE | Claude tool use in `RushCore`; tool registry with per-tool risk level; "important" tools return a pending action the user must approve in the app; no shell/code execution tools | 3 |
| INTELLIGENCE ENGINE | Multi-step planning and research on top of the action engine (web search server tool) | 3–4 |
| Streaming | SSE endpoint + incremental rendering in `useChat` | 2 |
