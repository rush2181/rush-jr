# RUSH JR.

A personal AI operating system for iPhone. The Expo app talks to a FastAPI
backend, which talks to Claude. The Anthropic API key exists **only** on the backend.

> Status: **Phase 2 in progress**. Working: conversations with Claude, persistent history,
> **long-term memory** ("remember that…"), **web search**, and **voice mode** in the
> browser. Tasks/actions are planned (see `PROJECT_PLAN.md`).

```
rush-jr/
  app/       Expo + Expo Router + TypeScript (iPhone UI)
  backend/   FastAPI + Pydantic + Anthropic SDK + SQLite / PostgreSQL
  render.yaml  one-click backend hosting on Render
  ARCHITECTURE.md  PROJECT_PLAN.md
```

## Requirements

- Python 3.12+ (tested with 3.13)
- Node.js 22+ (tested with 22.23)
- An Anthropic API key (Claude Console → API keys)
- iPhone with **Expo Go** (must support Expo SDK 58), or an iOS simulator on a Mac

## 1. Start the backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # then set ANTHROPIC_API_KEY in .env
uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000 --reload
```

Check it: `curl http://localhost:8000/health` should return `"ai_configured": true`.

`--host 0.0.0.0` makes the backend reachable from your phone on the same Wi‑Fi.
For anything beyond your home network, set `RUSH_APP_TOKEN` (see Security).

## 2. Start the app

```bash
cd app
npm install
cp .env.example .env
# Simulator:       EXPO_PUBLIC_RUSH_API_URL=http://localhost:8000
# Physical iPhone: EXPO_PUBLIC_RUSH_API_URL=http://<your-computer-LAN-IP>:8000
npx expo start
```

Scan the QR code with the iPhone camera (opens Expo Go), or press `i` for the simulator.

## 3. On the iPhone Home Screen (web app via GitHub Pages)

Every push to `main` that touches `app/` builds the web version and publishes it to
**https://rush2181.github.io/rush-jr/** (workflow: `.github/workflows/deploy-web.yml`).

One-time setup on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

The page is HTTPS, so the backend must be reachable over **HTTPS** too (browsers block
calls from an HTTPS page to plain `http://`). Options: host the backend on a service
such as Render, Railway or Fly.io, or put a tunnel / reverse proxy with a certificate
in front of your own computer. On the backend set:

```
ANTHROPIC_API_KEY=...
RUSH_APP_TOKEN=<long random string>   # required: the backend is now on the internet
RUSH_CORS_ORIGINS=["https://rush2181.github.io"]
```

The easiest way is section 4 (Render + Neon, both free). Then on the iPhone:
1. Open https://rush2181.github.io/rush-jr/ in **Safari**.
2. RUSH JR. → status pill → **System**: enter the backend URL and the app token → *Save & connect*.
3. **Share → Add to Home Screen**. RUSH JR. now opens full-screen with its own icon.

The URL and token are stored only in that browser on your phone, not in the public site.
Optional: set a repository variable `RUSH_API_URL` (Settings → Secrets and variables →
Actions → Variables) to pre-fill the backend URL.

## 4. Put the backend online (Render + Neon, free tiers)

Render's free servers forget their disk on every restart, so memories go into a free
**Neon** Postgres database instead.

1. **Neon** (neon.tech) → sign up → *Create project* → copy the **connection string**
   (`postgresql://…?sslmode=require`).
2. **Render** (render.com) → sign up with GitHub → **New → Blueprint** → choose `rush-jr`.
   Render reads `render.yaml` and asks for:
   - `ANTHROPIC_API_KEY`: your key from the Claude Console
   - `DATABASE_URL`: the Neon connection string
3. Wait for *Live*. Copy the service URL (e.g. `https://rush-jr-api.onrender.com`) and,
   under **Environment**, the generated value of `RUSH_APP_TOKEN`.
4. Check `https://<your-service>.onrender.com/health`: `"ai_configured": true, "storage": "postgres"`.
5. In the app: **System** → enter URL + token → *Save & connect*.

The free server sleeps after 15 minutes without use; the first message afterwards takes
about a minute.

## Using memory and voice

- **Memory**: say or type *"Merk dir, dass …"* / *"Remember that …"*. RUSH JR. saves a short
  note and shows a *Remembered* chip under its reply. *"Vergiss …"* deletes it. The
  **Memory** screen lists everything, lets you add, edit, delete or switch memory off.
  Passwords, PINs, card and bank numbers are refused by the server, whatever the model does.
- **Voice**: Home → *Voice*. Tap the orb, speak, tap again to finish. The reply is read
  aloud (tap the orb to interrupt). Choose DE/EN at the top right.
  In Safari on iOS, and especially in the Home Screen app, the browser's speech
  recognition is unreliable. If it fails, tap the text field and use the **keyboard's mic**
  (iOS dictation); replies are still read aloud.

## Tests and checks

```bash
cd backend && .venv/bin/python -m pytest -q      # 39 tests (3 need TEST_DATABASE_URL)
TEST_DATABASE_URL=postgresql://user@host/db .venv/bin/python -m pytest -q   # incl. Postgres
cd app && npx tsc --noEmit                       # type check
```

## Configuration

Backend (`backend/.env`):

| Variable | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | – | Required for real replies |
| `RUSH_MODEL` | `claude-opus-5-5` | Claude model |
| `RUSH_EFFORT` | `medium` | `low`…`max`; lower = faster/cheaper |
| `RUSH_MAX_TOKENS` | `16000` | Max reply length |
| `RUSH_HISTORY_WINDOW` | `40` | Past messages sent as context |
| `DATABASE_URL` | empty | PostgreSQL URL; if set, used instead of SQLite |
| `RUSH_DATABASE_PATH` | `./data/rush_jr.db` | SQLite file |
| `RUSH_WEB_SEARCH` | `true` | Let Claude search the web (billed per search by Anthropic) |
| `RUSH_APP_TOKEN` | empty | Shared secret the app must send |
| `RUSH_CORS_ORIGINS` | `["http://localhost:8081"]` | Only matters for browsers |

App (`app/.env`): `EXPO_PUBLIC_RUSH_API_URL`, `EXPO_PUBLIC_RUSH_APP_TOKEN`.
Everything `EXPO_PUBLIC_*` is visible in the app bundle, so never put the Anthropic key there.

## Security

- The Anthropic key is read from the backend environment and never sent to the app.
- All input is validated by Pydantic (blank, oversized and unknown fields are rejected).
- Errors reaching the app are generic (`{"error", "message"}`); details stay in server logs.
- Memory: only what the user asks to keep (or clearly lasting preferences) is saved; the
  server rejects passwords, PINs, IBANs and card numbers; every memory is visible,
  editable and deletable, and memory can be switched off.
- Claude has no tools that act outside RUSH JR. (only memory + web search). No shell, no code execution.
- `RUSH_APP_TOKEN` protects `/api/v1/*`. It is a single-user shared secret, not real
  user accounts. Use HTTPS (e.g. a reverse proxy) before exposing the backend to the internet.

See `ARCHITECTURE.md` for design details and `PROJECT_PLAN.md` for limitations and next phases.
