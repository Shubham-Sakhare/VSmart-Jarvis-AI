# VSmart AI Desktop (Jarvis AI)

Personal Desktop Voice Assistant & Autonomous Coding Studio built with **Electron**, **React 19**, **Express**, and **Gemini AI** (with optional local **Ollama** support).

Supports natural **English, Hindi, Marathi, and Hinglish** voice interaction, holographic 3D UI, sandboxed project editing/preview, system app launching, productivity memory, routines, and commercial 1-device licensing.

## Features

- **Voice & Multilingual Assistant**: Fast-path local intent router + Gemini AI orchestration with streaming SSE responses, barge-in TTS, echo guard, and optional wake word.
- **Code Studio & Autonomous Execution**: Sandboxed project workspace (`vsmart_workspace/Projects`), live HTML preview with runtime error capture, codebase search, deep audit, snapshots/diffs, and safe code runner.
- **Desktop Integration (Electron)**: Global hotkey (`Ctrl+Shift+Space`), floating mini-bar, system tray, installed app discovery/launcher, screenshot capture, native Windows CoreAudio volume control, and cross-platform `close_app`.
- **Productivity & Memory**: Persistent memories, reminders, notes, tasks, routines/macros, Gmail OAuth view, and multi-session chat continuity.
- **Security Controls**:
  - Server defaults to loopback (`127.0.0.1`) to avoid unintended LAN exposure.
  - Security headers (`nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), same-origin CSRF guard on mutating `/api/*` routes, and in-memory rate limiting on AI/tool/license endpoints.
  - Symlink-safe workspace sandbox (`fs.realpathSync` containment checks) and TTL pruning for `pendingConfirmations` (15 min TTL, max 50 retained).
  - Redirect-safe SSRF guard (`redirect: 'manual'`, IPv6/decimal/hex/internal hostname blocking, 2 MB body cap) in `read_webpage`.
  - Confirmation gate on destructive tools and hardened dangerous command filtering.
  - ASAR packaging enabled for desktop builds (`electron-builder.json`).

## Prerequisites

- **Node.js 22+**
- **npm**
- A Gemini API key (`GEMINI_API_KEY`) — or a local [Ollama](https://ollama.com/) server

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local and set GEMINI_API_KEY

# 3. Start dev server (Express + Vite middleware)
npm run dev
```

Open `http://127.0.0.1:3000`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run Express + Vite dev server (`tsx server.ts`) |
| `npm run lint` | TypeScript typecheck (`tsc --noEmit`) |
| `npm test` | Run automated unit & security test suite |
| `npm run build` | Build frontend (`dist/`) and server bundle (`server.js`) |
| `npm run build:electron` | Bundle Electron main, preload, and embedded server |
| `npm run dist:win` | Build Windows NSIS installer (`.exe`) into `release/` |
| `npm run start` | Start production server (`node server.js`) |
| `npm run clean` | Remove build outputs (`dist`, `server.js`, `electron-dist`, `release`) |

## Project Structure

```text
├── electron/               # Electron main process, preload bridge, IPC handlers, tray & automator
├── server/
│   ├── middleware/         # Security headers, CSRF origin guard, rate limiter, error handler
│   ├── routes/             # Modular Express route groups (system, projects, memory, license)
│   └── services/           # AI orchestrator, tools, store, logger, licensing, diagnostics
├── shared/                 # Shared TypeScript types
├── src/                    # React 19 UI components, 3D hologram builders, voice & TTS engines
├── tests/                  # Automated unit, integration & security tests
└── docs/                   # Setup & live-site license integration guides
```

## Environment Variables

See [`.env.example`](.env.example) for the complete list:

- `GEMINI_API_KEY` — Primary Gemini API key
- `HOST` — Bind address (default: `127.0.0.1`; set `0.0.0.0` explicitly in containers)
- `PORT` — Server port (default: `3000`)
- `VSMART_LOG_LEVEL` — `debug` | `info` | `warn` | `error` (default: `info`)
- `VSMART_REQUIRE_LICENSE` — Enable license gate on startup (enabled automatically in packaged builds)
- `VSMART_LICENSE_SERVER_URL` — Remote license server URL
- `VSMART_LICENSE_ADMIN_KEY` — Secret key for `x-vsmart-admin-key` admin endpoints
- `VSMART_UPDATE_FEED_URL` — Optional HTTPS update manifest URL

## Security & Migration Notes

- **Runtime data is never committed**: `server/data/` (including `.license_signing_key`, `licenses.json`, `vsmart_store.json`) is gitignored. If an older signing key was ever pushed to a public remote, rotate it immediately and purge it from git history.
- **License backend hosting**: For fastest and most reliable activation without browser-challenge workarounds, host the license REST API on a standard HTTPS API host (e.g., Cloudflare Workers, Render, Railway, or VPS) rather than shared hosting with JS anti-bot gates.
- **Windows installer icon**: Consider providing a multi-resolution `.ico` file in `electron-builder.json` for crisp desktop/taskbar icon rendering.
