# VSmart AI Desktop — Commercial Release & Hardening Checklist

Use this checklist before cutting a new Windows `.exe` release tag (`v*`).

## 1. Pre-Release Checks
- [ ] Bump `version` in `package.json` (semver).
- [ ] Verify CI is green on `main`: `npm ci`, `npm run lint` (`tsc --noEmit` with `strict: true`), `npm test`, `npm run build`, `npm run build:electron`.
- [ ] Review `npm audit --omit=dev --audit-level=high` for production dependency advisories.

## 2. Windows Code Signing (Recommended)
Without code signing, Windows SmartScreen shows an "Unknown Publisher" warning.
1. Obtain an EV or OV Windows code-signing certificate (`.pfx`) or cloud signing service.
2. Add GitHub Actions repository secrets:
   - `WIN_CSC_LINK` — Base64-encoded `.pfx` certificate (or HTTPS URL)
   - `WIN_CSC_KEY_PASSWORD` — Certificate password
3. `electron-builder` automatically signs the NSIS installer and executable when these env vars are present during the `build-windows-exe.yml` workflow.

## 3. Auto-Updater Upgrade Path
- Current implementation (`server/services/updateService.ts`) checks an HTTPS JSON manifest configured via `VSMART_UPDATE_FEED_URL`.
- For seamless in-app background downloads and one-click restarts:
  1. Install `electron-updater` and publish installers to GitHub Releases.
  2. Add a `"publish"` provider block in `electron-builder.json` targeting your GitHub repo.
  3. Trigger `autoUpdater.checkForUpdatesAndNotify()` inside `electron/main.ts` after window ready.

## 4. License Server Hosting Migration
- For fastest and most reliable device activation (eliminating hidden Chromium cookie challenges required by free shared hosting):
  1. Host the license activation/verify REST endpoints on a standard HTTPS API host (Cloudflare Workers, Render, Railway, or VPS).
  2. Set `VSMART_LICENSE_SERVER_URL` to the new HTTPS endpoint in release builds.
  3. Store HMAC signing secrets strictly server-side — never commit signing keys to git.

## 5. Security & Rotation
- If any older `.license_signing_key` was ever committed before `.gitignore` hardening, rotate it immediately and purge historical commits using `git-filter-repo` or BFG.

## 6. SQLite Migration Roadmap (Optional Scale Upgrade)
- `server/services/store.ts` now uses an mtime-validated in-memory cache + atomic unique temp writes + automatic `pendingConfirmations` TTL pruning (15 min, max 50).
- Once chat history/memory volume grows large, migrate storage behind the same `readStore`/`writeStore` repository boundary to SQLite (WAL mode) using Node's `node:sqlite` (once stabilized) or `better-sqlite3` rebuilt for Electron.
