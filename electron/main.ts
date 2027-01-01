// Electron Main Process Entry (Secure Context-Isolated Shell with System Tray, Machine ID & Bundled Server)
// Launch in dev: ELECTRON_START_URL=http://localhost:3000 electron electron/main.ts
// Packaged .exe automatically spawns bundled server.js with VSMART_REQUIRE_LICENSE=true.

import { app, BrowserWindow, desktopCapturer, globalShortcut, ipcMain, Menu, nativeImage, screen, session, shell, Tray } from 'electron';
import fs from 'node:fs';
import type http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { getMachineIdentity } from '../server/services/machineIdService.ts';
import {
  activateCurrentDevice,
  deactivateCurrentDevice,
  DEFAULT_VTECH_BUY_URL,
  DEFAULT_VTECH_LICENSE_SERVER_URL,
  defaultJsonPostTransport,
  getCurrentDeviceLicenseStatus,
  type LicenseTransportResponse,
} from '../server/services/licenseService.ts';
import {
  analyzeDevEnvironment,
  getInternalEditorById,
  openFileInDetectedEditor,
  openProjectInDetectedEditor,
} from '../server/services/codeEditorService.ts';
import {
  discoverInstalledSystemApps,
  findDiscoveredAppById,
  launchDiscoveredSystemApp,
} from '../server/services/systemAppsService.ts';
import { revealInSystemFileManager } from '../server/services/systemFsService.ts';
import { handleAllowlistedDesktopAction } from './ipcHandlers.ts';
import {
  buildTrayMenuTemplate,
  createTrayIconPngBuffer,
  shouldHideToTrayOnClose,
} from './trayManager.ts';
import { focusDesktopWindow, typeTextVisiblyOnDesktop } from './visualAutomator.ts';
import { createDesktopAutoUpdater, type DesktopAutoUpdaterController } from './autoUpdater.ts';
import { logger } from '../server/services/logger.ts';

process.on('unhandledRejection', (reason) => {
  logger.error('Electron main process unhandledRejection', { error: reason });
});
process.on('uncaughtException', (err) => {
  logger.error('Electron main process uncaughtException', { error: err });
});

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let embeddedServer: http.Server | null = null;
let autoUpdaterController: DesktopAutoUpdaterController | null = null;
let localAppUrl = 'http://127.0.0.1:3000';
let serverStartupError: string | null = null;
let isQuitting = false;
let minimizeToTray = false;
let isMiniBarMode = false;
let savedNormalBounds: { x: number; y: number; width: number; height: number } | null = null;

function loadEnvFileIntoProcess(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!/^[A-Z0-9_]+$/i.test(key)) continue;
      if (process.env[key] && process.env[key]!.trim().length > 0) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (val.length > 0) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore unreadable .env files
  }
}

function configurePackagedLicenseEnv(): void {
  const userDataDir = app.getPath('userData');
  process.env.VSMART_USER_DATA_DIR = userDataDir;

  // Load optional local .env from AppData, exe install folder, or app bundle directory
  loadEnvFileIntoProcess(path.join(userDataDir, '.env'));
  loadEnvFileIntoProcess(path.join(path.dirname(process.execPath), '.env'));
  loadEnvFileIntoProcess(path.join(app.getAppPath(), '.env'));

  if (app.isPackaged) {
    process.env.VSMART_REQUIRE_LICENSE = process.env.VSMART_REQUIRE_LICENSE || 'true';
    process.env.VSMART_LICENSE_SERVER_URL =
      process.env.VSMART_LICENSE_SERVER_URL || DEFAULT_VTECH_LICENSE_SERVER_URL;
    process.env.VSMART_LICENSE_PROVIDER = process.env.VSMART_LICENSE_PROVIDER || 'vtech_wp';
    process.env.VSMART_BUY_URL = process.env.VSMART_BUY_URL || DEFAULT_VTECH_BUY_URL;
  }
}

/**
 * Posts JSON to the VTechEasy WordPress REST API.
 * Uses direct fetch() first; if a shared host (like InfinityFree aes.js) blocks non-browser requests,
 * transparently executes the POST inside a hidden sandboxed Chromium BrowserWindow on the same origin
 * so the browser anti-bot cookie resolves automatically with zero extra servers.
 */
async function postJsonWithElectronFallback(
  url: string,
  body: Record<string, unknown>
): Promise<LicenseTransportResponse> {
  const direct = await defaultJsonPostTransport(url, body);
  if (direct.data !== null) {
    return direct;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return direct;
    }
  } catch {
    return direct;
  }

  let hiddenWin: BrowserWindow | null = null;
  try {
    hiddenWin = new BrowserWindow({
      show: false,
      width: 320,
      height: 240,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });

    const bootstrapUrl = `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}/`;
    await new Promise<void>((resolve) => {
      let settled = false;
      let loadCount = 0;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const hardTimer = setTimeout(done, 5_500);
      let settleTimer: ReturnType<typeof setTimeout> | null = null;

      hiddenWin!.webContents.on('did-finish-load', () => {
        loadCount += 1;
        if (settleTimer) clearTimeout(settleTimer);
        // InfinityFree aes.js redirects once after ~1-2s on first load; settle faster after 2nd load
        settleTimer = setTimeout(() => {
          clearTimeout(hardTimer);
          done();
        }, loadCount >= 2 ? 350 : 1_800);
      });

      hiddenWin!.webContents.on('did-fail-load', () => {
        clearTimeout(hardTimer);
        if (settleTimer) clearTimeout(settleTimer);
        done();
      });

      void hiddenWin!.loadURL(bootstrapUrl).catch(() => {
        clearTimeout(hardTimer);
        done();
      });
    });

    const safeUrlLiteral = JSON.stringify(parsed.toString());
    const safeBodyLiteral = JSON.stringify(JSON.stringify(body));
    const script = `
      (async () => {
        const res = await fetch(${safeUrlLiteral}, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: ${safeBodyLiteral}
        });
        const text = await res.text();
        return { ok: res.ok, status: res.status, text };
      })();
    `;

    const rawResult = (await hiddenWin.webContents.executeJavaScript(script, true)) as {
      ok: boolean;
      status: number;
      text: string;
    };

    try {
      const parsedJson = JSON.parse(rawResult.text) as Record<string, unknown>;
      return {
        ok: rawResult.ok,
        status: rawResult.status,
        data: parsedJson,
      };
    } catch {
      return {
        ok: false,
        status: rawResult.status || 502,
        data: null,
        blockedByHtmlChallenge: true,
        rawError: 'VTechEasy server did not return JSON after browser challenge.',
      };
    }
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: null,
      rawError: err instanceof Error ? err.message : 'Electron license transport error',
    };
  } finally {
    if (hiddenWin && !hiddenWin.isDestroyed()) {
      hiddenWin.destroy();
    }
  }
}

async function startEmbeddedServerIfPackaged(): Promise<void> {
  if (!app.isPackaged || process.env.ELECTRON_START_URL) {
    if (process.env.ELECTRON_START_URL) {
      localAppUrl = process.env.ELECTRON_START_URL;
    }
    return;
  }

  try {
    const appPath = app.getAppPath();
    const userDataDir = app.getPath('userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    const distDir = path.join(appPath, 'dist');

    process.env.NODE_ENV = 'production';
    process.env.VSMART_EMBEDDED_SERVER = '1';
    process.env.VSMART_USER_DATA_DIR = userDataDir;
    process.env.VSMART_DIST_DIR = distDir;
    process.env.VSMART_REQUIRE_LICENSE = process.env.VSMART_REQUIRE_LICENSE || 'true';
    process.env.VSMART_LICENSE_SERVER_URL =
      process.env.VSMART_LICENSE_SERVER_URL || DEFAULT_VTECH_LICENSE_SERVER_URL;
    process.env.VSMART_LICENSE_PROVIDER = process.env.VSMART_LICENSE_PROVIDER || 'vtech_wp';
    process.env.VSMART_BUY_URL = process.env.VSMART_BUY_URL || DEFAULT_VTECH_BUY_URL;

    const serverCjsPath = path.join(__dirname, 'server.cjs');
    if (!fs.existsSync(serverCjsPath)) {
      throw new Error(`Bundled server module not found at ${serverCjsPath}`);
    }

    const runtimeRequire = createRequire(__filename);
    const serverMod = runtimeRequire(serverCjsPath) as {
      startServer?: (opts: {
        port?: number;
        host?: string;
        distDir?: string;
        allowFallbackPort?: boolean;
      }) => Promise<{ server: http.Server; port: number; url: string }>;
    };

    if (typeof serverMod?.startServer !== 'function') {
      throw new Error('Bundled server module did not export startServer().');
    }

    const started = await serverMod.startServer({
      port: 3000,
      host: '127.0.0.1',
      distDir,
      allowFallbackPort: true,
    });
    embeddedServer = started.server;
    localAppUrl = started.url;
    serverStartupError = null;
  } catch (err) {
    serverStartupError =
      err instanceof Error ? `${err.message}\n${err.stack ?? ''}`.trim() : String(err);
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadDiagnosticErrorScreen(win: BrowserWindow, detail: string): Promise<void> {
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>VSmart AI — Startup Diagnostic</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
    background:#04081B; color:#e2e8f0; font-family:system-ui,-apple-system,sans-serif; padding:24px; }
  .card { max-width:640px; width:100%; background:#0A132C; border:1px solid rgba(56,189,248,0.4);
    border-radius:16px; padding:24px; box-shadow:0 24px 60px rgba(0,0,0,0.6); }
  h1 { margin:0 0 8px; font-size:18px; color:#38bdf8; }
  p { margin:0 0 12px; font-size:13px; color:#cbd5e1; line-height:1.5; }
  pre { background:#020617; border:1px solid #1e293b; border-radius:10px; padding:12px;
    font-size:11px; color:#fda4af; white-space:pre-wrap; word-break:break-word; max-height:240px; overflow:auto; }
  .winbar { position:fixed; top:0; left:0; right:0; height:34px; display:flex; align-items:center;
    justify-content:space-between; padding:0 0 0 12px; background:#060a1e; border-bottom:1px solid rgba(96,165,250,0.22);
    -webkit-app-region:drag; user-select:none; font-size:12px; color:#cbd5e1; }
  .winbar button { -webkit-app-region:no-drag; width:46px; height:34px; border:0; background:transparent;
    color:#cbd5e1; font-size:14px; cursor:pointer; }
  .winbar button:hover { background:#e81123; color:#fff; }
</style></head>
<body>
  <div class="winbar"><span>VSmart AI</span><button type="button" onclick="window.close()" aria-label="Close">✕</button></div>
  <div class="card">
    <h1>VSmart AI Desktop could not start its local service</h1>
    <p>Please share the diagnostic message below with support:</p>
    <pre>${escapeHtml(detail)}</pre>
  </div>
</body></html>`;
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

function showMainWindow(): void {
  if (!mainWindow) {
    void createWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  if (process.platform === 'darwin') {
    app.dock?.show();
  }
}

function hideMainWindowToTray(): void {
  if (!mainWindow) return;
  mainWindow.hide();
  if (process.platform === 'darwin') {
    app.dock?.hide();
  }
}

function setupSystemTray(): void {
  if (tray) return;

  const iconBuffer = createTrayIconPngBuffer(32);
  const icon = nativeImage.createFromBuffer(iconBuffer).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('VSmart AI — Personal Voice Assistant');

  const menuTemplate = buildTrayMenuTemplate({
    onShow: showMainWindow,
    onMinimizeToTray: hideMainWindowToTray,
    onQuit: () => {
      isQuitting = true;
      tray?.destroy();
      tray = null;
      app.quit();
    },
  });

  tray.setContextMenu(Menu.buildFromTemplate(menuTemplate));

  tray.on('click', () => {
    if (!mainWindow) {
      showMainWindow();
      return;
    }
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      showMainWindow();
    }
  });

  tray.on('double-click', showMainWindow);
}

function destroySystemTray(): void {
  if (!tray) return;
  try {
    tray.destroy();
  } catch {
    // Ignore destroy error
  }
  tray = null;
}

function closeEmbeddedServerCleanly(): void {
  if (!embeddedServer) return;
  try {
    const srv = embeddedServer as http.Server & { closeAllConnections?: () => void };
    srv.closeAllConnections?.();
    srv.close();
  } catch {
    // Ignore close error on exit
  }
  embeddedServer = null;
}

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 720,
    frame: false,
    backgroundColor: '#04081B',
    title: 'VSmart AI',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      // Keep voice wake-word active only when window is open or explicitly minimized to tray
      backgroundThrottling: false,
    },
  });

  // Remove native File / Edit / View / Window / Help menu bar so app looks like a pure system software
  mainWindow.removeMenu();
  mainWindow.setMenuBarVisibility(false);

  const emitMaximizeState = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('vsmart:window-maximized', mainWindow.isMaximized());
    }
  };
  mainWindow.on('maximize', emitMaximizeState);
  mainWindow.on('unmaximize', emitMaximizeState);
  mainWindow.on('enter-full-screen', emitMaximizeState);
  mainWindow.on('leave-full-screen', emitMaximizeState);

  mainWindow.on('close', (event: { preventDefault: () => void }) => {
    if (shouldHideToTrayOnClose({ isQuitting, minimizeToTray })) {
      event.preventDefault();
      hideMainWindowToTray();
      return;
    }
    // User clicked Close (X) with minimizeToTray disabled: shut down everything cleanly (no bg process)
    isQuitting = true;
    destroySystemTray();
    closeEmbeddedServerCleanly();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.on(
    'did-fail-load',
    (_event: unknown, errorCode: number, errorDescription: string, validatedURL: string) => {
      if (mainWindow && !validatedURL.startsWith('data:')) {
        void loadDiagnosticErrorScreen(
          mainWindow,
          `Failed to load ${validatedURL}\nError ${errorCode}: ${errorDescription}`
        );
      }
    }
  );

  if (serverStartupError) {
    await loadDiagnosticErrorScreen(mainWindow, serverStartupError);
    return;
  }

  try {
    await mainWindow.loadURL(localAppUrl);
  } catch (err) {
    await loadDiagnosticErrorScreen(
      mainWindow,
      `Could not load ${localAppUrl}: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    // Completely disable default Electron application menu bar (no File/Edit/View/Window/Help)
    Menu.setApplicationMenu(null);
    configurePackagedLicenseEnv();
    await startEmbeddedServerIfPackaged();

    // Grant microphone/media access strictly for our local VSmart UI origin
    session.defaultSession.setPermissionRequestHandler(
      (webContents: { getURL: () => string }, permission: string, callback: (allowed: boolean) => void) => {
        const origin = webContents.getURL();
        const isLocalUi =
          origin.startsWith('http://127.0.0.1:') || origin.startsWith('http://localhost:');
        if (isLocalUi && (permission === 'media' || permission === 'audioCapture' || permission === 'clipboard-read')) {
          callback(true);
          return;
        }
        callback(false);
      }
    );

    ipcMain.handle(
      'vsmart:desktop-action',
      async (
        _event: unknown,
        payload: {
          action: 'open_app' | 'close_app' | 'control_volume' | 'lock_screen';
          target?: string;
          value?: number;
        }
      ) => {
        return handleAllowlistedDesktopAction(payload);
      }
    );

    ipcMain.handle('vsmart:capture-screen', async () => {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 1920, height: 1080 },
      });
      const primary = sources[0];
      if (!primary) return { ok: false, error: 'No screen source found' };
      return { ok: true, dataUrl: primary.thumbnail.toDataURL() };
    });

    ipcMain.handle('vsmart:list-apps', (_event: unknown, forceRefresh?: boolean) => {
      return discoverInstalledSystemApps(Boolean(forceRefresh));
    });

    ipcMain.handle('vsmart:launch-app', async (_event: unknown, appId: string) => {
      if (typeof appId !== 'string' || !appId.trim()) {
        return { ok: false, message: 'Invalid appId.' };
      }
      const discovered = findDiscoveredAppById(appId.trim());
      if (!discovered) {
        return { ok: false, message: 'Selected app was not found on this system.' };
      }
      if (discovered.launchKind === 'windows_shortcut' || discovered.launchKind === 'macos_app' || discovered.launchKind === 'windows_exe') {
        const errText = await shell.openPath(discovered.launchTarget);
        if (!errText) {
          return { ok: true, appName: discovered.name, message: `Launched ${discovered.name}.` };
        }
      }
      return launchDiscoveredSystemApp(discovered.id);
    });

    const appIconCache = new Map<string, string>();
    ipcMain.handle('vsmart:get-app-icon', async (_event: unknown, appId: string) => {
      if (typeof appId !== 'string' || !appId.trim()) return null;
      const cleanId = appId.trim();
      if (appIconCache.has(cleanId)) {
        return appIconCache.get(cleanId) ?? null;
      }
      const discovered = findDiscoveredAppById(cleanId);
      if (
        !discovered ||
        (discovered.launchKind !== 'windows_shortcut' &&
          discovered.launchKind !== 'windows_exe' &&
          discovered.launchKind !== 'macos_app')
      ) {
        return null;
      }

      const candidatePaths: string[] = [discovered.launchTarget];
      if (discovered.launchKind === 'windows_shortcut') {
        try {
          const link = shell.readShortcutLink(discovered.launchTarget);
          const cleanedIcon = typeof link?.icon === 'string' ? link.icon.replace(/,\s*-?\d+$/, '').trim() : '';
          if (cleanedIcon && fs.existsSync(cleanedIcon)) {
            candidatePaths.push(cleanedIcon);
          }
          if (typeof link?.target === 'string' && link.target.trim() && fs.existsSync(link.target.trim())) {
            candidatePaths.push(link.target.trim());
          }
        } catch {
          // Ignore shortcut link parse failure; fall back to launchTarget directly
        }
      }

      for (const candidate of candidatePaths) {
        for (const iconSize of ['large', 'normal'] as const) {
          try {
            const nativeImg = await app.getFileIcon(candidate, { size: iconSize });
            if (nativeImg && !nativeImg.isEmpty()) {
              const dataUrl = nativeImg.toDataURL();
              appIconCache.set(cleanId, dataUrl);
              return dataUrl;
            }
          } catch {
            // Try next size or fallback path without permanently poisoning cache
          }
        }
      }
      return null;
    });

    ipcMain.handle('vsmart:analyze-dev-environment', (_event: unknown, forceRefresh?: boolean) => {
      return analyzeDevEnvironment(Boolean(forceRefresh));
    });

    ipcMain.handle(
      'vsmart:open-project-in-editor',
      async (_event: unknown, payload: { projectName?: string; editorId?: string }) => {
        const projectName = typeof payload?.projectName === 'string' ? payload.projectName.trim() : '';
        const editorId = typeof payload?.editorId === 'string' ? payload.editorId.trim() : '';
        if (!projectName || !editorId) {
          return { ok: false, mode: 'error', editorId, message: 'Valid projectName and editorId are required.' };
        }
        const editorMeta = getInternalEditorById(editorId);
        const result = await openProjectInDetectedEditor(projectName, editorId);
        if (!result.ok && editorMeta?.launchKind === 'windows_shortcut' && editorMeta.executablePath) {
          const errText = await shell.openPath(editorMeta.executablePath);
          if (!errText) {
            return {
              ok: true,
              mode: 'external',
              editorId: editorMeta.id,
              editorName: editorMeta.name,
              projectName,
              message: `Launched ${editorMeta.name}.`,
            };
          }
        }
        return result;
      }
    );

    ipcMain.handle(
      'vsmart:open-file-in-editor',
      async (_event: unknown, payload: { projectName?: string; filePath?: string; editorId?: string }) => {
        const projectName = typeof payload?.projectName === 'string' ? payload.projectName.trim() : '';
        const filePath = typeof payload?.filePath === 'string' ? payload.filePath.trim() : '';
        const editorId = typeof payload?.editorId === 'string' ? payload.editorId.trim() : 'vscode';
        if (!projectName || !filePath) {
          return { ok: false, mode: 'error', editorId, message: 'Valid projectName and filePath are required.' };
        }
        return openFileInDetectedEditor(projectName, filePath, editorId);
      }
    );

    ipcMain.handle('vsmart:reveal-path', (_event: unknown, targetPath: string) => {
      if (typeof targetPath !== 'string' || !targetPath.trim()) {
        return { ok: false, message: 'Valid path is required.' };
      }
      return revealInSystemFileManager(targetPath.trim());
    });

    ipcMain.handle('vsmart:open-external-url', async (_event: unknown, rawUrl: string) => {
      if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        return { ok: false, error: 'URL is required.' };
      }
      try {
        const parsed = new URL(rawUrl.trim());
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
        }
        await shell.openExternal(parsed.toString());
        return { ok: true, url: parsed.toString() };
      } catch {
        return { ok: false, error: 'Invalid URL.' };
      }
    });

    ipcMain.handle('vsmart:hardware-info', () => ({
      platform: os.platform(),
      arch: os.arch(),
      totalRamGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    }));

    ipcMain.handle('vsmart:machine-id', async () => {
      return getMachineIdentity();
    });

    ipcMain.handle('vsmart:license-status', async (_event: unknown, forceVerify?: boolean) => {
      return getCurrentDeviceLicenseStatus({
        forceVerify: Boolean(forceVerify),
        customTransport: postJsonWithElectronFallback,
      });
    });

    ipcMain.handle(
      'vsmart:license-activate',
      async (_event: unknown, payload: { licenseKey?: string; email?: string }) => {
        const key = typeof payload?.licenseKey === 'string' ? payload.licenseKey.trim() : '';
        const email = typeof payload?.email === 'string' ? payload.email.trim() : '';
        return activateCurrentDevice(key, {
          email,
          customTransport: postJsonWithElectronFallback,
        });
      }
    );

    ipcMain.handle('vsmart:license-deactivate', async () => {
      const result = await deactivateCurrentDevice({
        customTransport: postJsonWithElectronFallback,
      });
      const status = await getCurrentDeviceLicenseStatus({
        forceVerify: false,
        customTransport: postJsonWithElectronFallback,
      });
      return { ...result, status };
    });

    ipcMain.handle('vsmart:window-hide', () => {
      hideMainWindowToTray();
      return { ok: true, hidden: true };
    });

    ipcMain.handle('vsmart:window-show', () => {
      showMainWindow();
      return { ok: true, visible: true };
    });

    ipcMain.handle('vsmart:window-minimize', () => {
      mainWindow?.minimize();
      return { ok: true };
    });

    ipcMain.handle('vsmart:window-maximize-toggle', () => {
      if (!mainWindow) return { ok: false, maximized: false };
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
      return { ok: true, maximized: mainWindow.isMaximized() };
    });

    ipcMain.handle('vsmart:window-close', () => {
      mainWindow?.close();
      return { ok: true };
    });

    ipcMain.handle('vsmart:window-is-maximized', () => ({
      maximized: Boolean(mainWindow?.isMaximized()),
    }));

    ipcMain.handle('vsmart:tray-config', (_event: unknown, opts: { minimizeToTray?: boolean }) => {
      if (typeof opts?.minimizeToTray === 'boolean') {
        minimizeToTray = opts.minimizeToTray;
        if (minimizeToTray) {
          setupSystemTray();
        } else {
          destroySystemTray();
        }
      }
      return { ok: true, minimizeToTray };
    });

    ipcMain.handle(
      'vsmart:visual-type',
      async (
        _event: unknown,
        payload: { text?: string; windowTitleHint?: string; pressEnter?: boolean; delayMs?: number }
      ) => {
        if (typeof payload?.text !== 'string' || !payload.text.trim()) {
          return { ok: false, summary: 'Text is required for visible typing.' };
        }
        return typeTextVisiblyOnDesktop({
          text: payload.text,
          windowTitleHint: payload.windowTitleHint,
          pressEnter: Boolean(payload.pressEnter),
          delayMs: payload.delayMs,
        });
      }
    );

    ipcMain.handle('vsmart:focus-window', async (_event: unknown, windowTitleHint: string) => {
      if (typeof windowTitleHint !== 'string' || !windowTitleHint.trim()) {
        return { ok: false, summary: 'Window title hint is required.' };
      }
      return focusDesktopWindow(windowTitleHint);
    });

    ipcMain.handle('vsmart:set-mini-mode', (_event: unknown, enabled: boolean) => {
      if (!mainWindow) return { ok: false, miniMode: false };
      const target = Boolean(enabled);
      if (target === isMiniBarMode) {
        return { ok: true, miniMode: isMiniBarMode };
      }
      if (target) {
        savedNormalBounds = mainWindow.getBounds();
        const workArea = screen.getPrimaryDisplay().workArea;
        const barW = Math.min(720, Math.max(540, Math.round(workArea.width * 0.52)));
        const barH = 112;
        const x = Math.round(workArea.x + (workArea.width - barW) / 2);
        const y = Math.round(workArea.y + 28);
        mainWindow.setMinimumSize(480, 96);
        mainWindow.setAlwaysOnTop(true, 'floating');
        mainWindow.setBounds({ x, y, width: barW, height: barH }, true);
        isMiniBarMode = true;
      } else {
        mainWindow.setAlwaysOnTop(false);
        mainWindow.setMinimumSize(1080, 720);
        if (savedNormalBounds) {
          mainWindow.setBounds(savedNormalBounds, true);
        } else {
          mainWindow.setSize(1440, 920, true);
          mainWindow.center();
        }
        isMiniBarMode = false;
      }
      return { ok: true, miniMode: isMiniBarMode };
    });

    autoUpdaterController = createDesktopAutoUpdater({
      isPackaged: app.isPackaged,
      currentVersion: app.getVersion(),
      feedUrlOverride: process.env.VSMART_UPDATE_FEED_URL,
      onStateChange: (nextState) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('vsmart:update-event', nextState);
        }
      },
      beforeInstall: () => {
        isQuitting = true;
        autoUpdaterController?.stopBackgroundChecks();
        destroySystemTray();
        closeEmbeddedServerCleanly();
      },
    });

    ipcMain.handle('vsmart:update-status', () => autoUpdaterController?.getState());
    ipcMain.handle('vsmart:update-check', () => autoUpdaterController?.checkForUpdates());
    ipcMain.handle('vsmart:update-download', () => autoUpdaterController?.downloadUpdate());
    ipcMain.handle('vsmart:update-install', () => autoUpdaterController?.installUpdate());

    if (minimizeToTray) {
      setupSystemTray();
    }
    await createWindow();
    autoUpdaterController.startBackgroundChecks();

    // Global desktop hotkey: Ctrl+Shift+Space summons VSmart from any Windows/macOS app
    globalShortcut.register('CommandOrControl+Shift+Space', () => {
      showMainWindow();
      mainWindow?.webContents.send('vsmart:toggle-mini-bar');
    });

    app.on('activate', () => {
      showMainWindow();
    });
  });

  app.on('will-quit', () => {
    autoUpdaterController?.stopBackgroundChecks();
    globalShortcut.unregisterAll();
    destroySystemTray();
    closeEmbeddedServerCleanly();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    autoUpdaterController?.stopBackgroundChecks();
    destroySystemTray();
    closeEmbeddedServerCleanly();
  });

  app.on('window-all-closed', () => {
    if (isQuitting || !minimizeToTray) {
      autoUpdaterController?.stopBackgroundChecks();
      destroySystemTray();
      closeEmbeddedServerCleanly();
      app.quit();
    }
  });
}
