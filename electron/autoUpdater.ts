// Electron Auto-Updater Manager (Generic HTTPS Feed -> vtecheasy/Products-Download)
// Keeps VTechEasy website/licensing untouched and provides 1-click in-app updates via latest.yml + .blockmap.

import { createRequire } from 'node:module';
import type { DesktopUpdateState } from '../shared/types.ts';
import { logger } from '../server/services/logger.ts';

export const DEFAULT_VTECH_UPDATE_FEED_URL =
  'https://github.com/vtecheasy/Products-Download/releases/download/vsmart-ai-latest';

export const DEFAULT_VTECH_UPDATE_RELEASE_PAGE =
  'https://github.com/vtecheasy/Products-Download/releases/tag/vsmart-ai-latest';

const STARTUP_CHECK_DELAY_MS = 15_000;
const PERIODIC_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '0.0.0.0') {
    return true;
  }
  if (lower.startsWith('10.') || lower.startsWith('192.168.') || lower.startsWith('169.254.')) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(lower);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function resolveUpdateFeedUrl(rawOverride?: string): string {
  const candidate = rawOverride?.trim();
  if (!candidate) return DEFAULT_VTECH_UPDATE_FEED_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return DEFAULT_VTECH_UPDATE_FEED_URL;
    if (isPrivateOrLocalHostname(parsed.hostname)) return DEFAULT_VTECH_UPDATE_FEED_URL;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return DEFAULT_VTECH_UPDATE_FEED_URL;
  }
}

export function extractReleaseNotesText(releaseNotes: unknown): string | undefined {
  if (!releaseNotes) return undefined;
  let text = '';
  if (typeof releaseNotes === 'string') {
    text = releaseNotes;
  } else if (Array.isArray(releaseNotes)) {
    text = releaseNotes
      .map((entry) => {
        if (typeof entry === 'string') return entry;
        if (entry && typeof entry === 'object' && 'note' in entry && typeof entry.note === 'string') {
          return entry.note;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  const cleaned = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, 800) : undefined;
}

export function sanitizeUpdateError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('404') || lower.includes('cannot find latest.yml') || lower.includes('not found')) {
    return 'No update manifest (latest.yml) is published yet on vtecheasy/Products-Download.';
  }
  if (lower.includes('enotfound') || lower.includes('econnrefused') || lower.includes('err_internet_disconnected') || lower.includes('timeout')) {
    return 'Unable to reach the update server right now (offline or network timeout).';
  }
  const firstLine = raw.split(/\r?\n/)[0]?.trim() || '';
  return firstLine ? `Update check failed: ${firstLine.slice(0, 160)}` : 'Update check failed. Please try again later.';
}

export function createInitialUpdateState(
  currentVersion: string,
  supported: boolean,
  feedUrl: string
): DesktopUpdateState {
  return {
    supported,
    phase: 'idle',
    currentVersion,
    feedUrl,
    message: supported
      ? `Running VSmart AI v${currentVersion}. Ready to check for updates.`
      : `Running VSmart AI v${currentVersion}. In-app auto-update is active in the installed Windows app (.exe).`,
  };
}

interface ElectronUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowDowngrade: boolean;
  setFeedURL: (options: { provider: 'generic'; url: string; channel?: string }) => void;
  checkForUpdates: () => Promise<unknown>;
  downloadUpdate: () => Promise<unknown>;
  quitAndInstall: (isSilent?: boolean, isForceRunAfter?: boolean) => void;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface DesktopAutoUpdaterController {
  getState: () => DesktopUpdateState;
  startBackgroundChecks: () => void;
  stopBackgroundChecks: () => void;
  checkForUpdates: () => Promise<DesktopUpdateState>;
  downloadUpdate: () => Promise<DesktopUpdateState>;
  installUpdate: () => { ok: boolean; message: string };
}

export function createDesktopAutoUpdater(opts: {
  isPackaged: boolean;
  currentVersion: string;
  feedUrlOverride?: string;
  onStateChange: (state: DesktopUpdateState) => void;
  beforeInstall: () => void;
}): DesktopAutoUpdaterController {
  const feedUrl = resolveUpdateFeedUrl(opts.feedUrlOverride);
  let state: DesktopUpdateState = createInitialUpdateState(
    opts.currentVersion,
    opts.isPackaged,
    feedUrl
  );
  let updaterInstance: ElectronUpdaterLike | null = null;
  let startupTimer: ReturnType<typeof setTimeout> | null = null;
  let periodicTimer: ReturnType<typeof setInterval> | null = null;
  let activeCheckPromise: Promise<DesktopUpdateState> | null = null;
  let activeDownload = false;

  const emit = (patch: Partial<DesktopUpdateState>): DesktopUpdateState => {
    state = { ...state, ...patch };
    opts.onStateChange(state);
    return state;
  };

  const ensureUpdater = (): ElectronUpdaterLike | null => {
    if (!opts.isPackaged) return null;
    if (updaterInstance) return updaterInstance;
    try {
      const req =
        typeof __filename === 'string'
          ? createRequire(__filename)
          : createRequire(import.meta.url);
      const pkg = req('electron-updater') as { autoUpdater?: ElectronUpdaterLike };
      const updater = pkg.autoUpdater;
      if (!updater) {
        logger.warn('electron-updater autoUpdater export missing');
        return null;
      }

      updater.autoDownload = false;
      updater.autoInstallOnAppQuit = true;
      updater.allowDowngrade = false;
      updater.setFeedURL({
        provider: 'generic',
        url: feedUrl,
        channel: 'latest',
      });

      updater.on('checking-for-update', () => {
        emit({
          phase: 'checking',
          checkedAt: new Date().toISOString(),
          message: 'Checking for a newer VSmart AI version...',
        });
      });

      updater.on('update-available', (rawInfo) => {
        const info = (rawInfo || {}) as {
          version?: string;
          releaseNotes?: unknown;
          releaseDate?: string;
        };
        const latestVersion = (info.version || '').replace(/^v/i, '').trim() || undefined;
        emit({
          phase: 'available',
          latestVersion,
          releaseNotes: extractReleaseNotesText(info.releaseNotes),
          releaseDate: typeof info.releaseDate === 'string' ? info.releaseDate : undefined,
          progressPercent: 0,
          checkedAt: new Date().toISOString(),
          message: latestVersion
            ? `Update v${latestVersion} is available! Click "Download Update" to install it right inside VSmart AI.`
            : 'A new VSmart AI update is available!',
        });
      });

      updater.on('update-not-available', () => {
        emit({
          phase: 'not-available',
          latestVersion: opts.currentVersion,
          progressPercent: undefined,
          checkedAt: new Date().toISOString(),
          message: `You are up to date (v${opts.currentVersion}).`,
        });
      });

      updater.on('download-progress', (rawProgress) => {
        const p = (rawProgress || {}) as {
          percent?: number;
          transferred?: number;
          total?: number;
          bytesPerSecond?: number;
        };
        const pct = typeof p.percent === 'number' ? Math.max(0, Math.min(100, Math.round(p.percent))) : 0;
        emit({
          phase: 'downloading',
          progressPercent: pct,
          transferredBytes: typeof p.transferred === 'number' ? p.transferred : undefined,
          totalBytes: typeof p.total === 'number' ? p.total : undefined,
          bytesPerSecond: typeof p.bytesPerSecond === 'number' ? p.bytesPerSecond : undefined,
          message: `Downloading update... ${pct}%`,
        });
      });

      updater.on('update-downloaded', (rawInfo) => {
        activeDownload = false;
        const info = (rawInfo || {}) as {
          version?: string;
          releaseNotes?: unknown;
          releaseDate?: string;
        };
        const latestVersion = (info.version || state.latestVersion || '').replace(/^v/i, '').trim() || undefined;
        emit({
          phase: 'downloaded',
          latestVersion,
          releaseNotes: extractReleaseNotesText(info.releaseNotes) ?? state.releaseNotes,
          releaseDate: typeof info.releaseDate === 'string' ? info.releaseDate : state.releaseDate,
          progressPercent: 100,
          message: latestVersion
            ? `Update v${latestVersion} is downloaded and ready! Click "Restart & Install" to update.`
            : 'Update downloaded and ready! Click "Restart & Install" to update.',
        });
      });

      updater.on('error', (err) => {
        activeDownload = false;
        const message = sanitizeUpdateError(err);
        logger.warn('Auto-updater error', { message });
        emit({
          phase: 'error',
          checkedAt: new Date().toISOString(),
          message,
        });
      });

      updaterInstance = updater;
      return updater;
    } catch (err) {
      logger.warn('Failed to initialize electron-updater', { error: err });
      return null;
    }
  };

  const checkForUpdates = async (): Promise<DesktopUpdateState> => {
    if (!opts.isPackaged) {
      return state;
    }
    if (state.phase === 'downloading' || state.phase === 'downloaded') {
      return state;
    }
    if (activeCheckPromise) {
      return activeCheckPromise;
    }
    const updater = ensureUpdater();
    if (!updater) {
      return emit({
        phase: 'error',
        checkedAt: new Date().toISOString(),
        message: 'Auto-updater is unavailable in this build.',
      });
    }

    activeCheckPromise = (async () => {
      try {
        emit({
          phase: 'checking',
          checkedAt: new Date().toISOString(),
          message: 'Checking for updates...',
        });
        await updater.checkForUpdates();
        return state;
      } catch (err) {
        return emit({
          phase: 'error',
          checkedAt: new Date().toISOString(),
          message: sanitizeUpdateError(err),
        });
      } finally {
        activeCheckPromise = null;
      }
    })();

    return activeCheckPromise;
  };

  const downloadUpdate = async (): Promise<DesktopUpdateState> => {
    if (!opts.isPackaged) return state;
    if (state.phase === 'downloaded' || activeDownload) return state;
    const updater = ensureUpdater();
    if (!updater) {
      return emit({
        phase: 'error',
        message: 'Auto-updater is unavailable in this build.',
      });
    }
    activeDownload = true;
    emit({
      phase: 'downloading',
      progressPercent: 0,
      message: 'Starting update download...',
    });
    try {
      await updater.downloadUpdate();
      return state;
    } catch (err) {
      activeDownload = false;
      return emit({
        phase: 'error',
        message: sanitizeUpdateError(err),
      });
    }
  };

  const installUpdate = (): { ok: boolean; message: string } => {
    if (!opts.isPackaged || !updaterInstance || state.phase !== 'downloaded') {
      return { ok: false, message: 'No downloaded update is ready to install.' };
    }
    try {
      opts.beforeInstall();
      updaterInstance.quitAndInstall(false, true);
      return { ok: true, message: 'Restarting VSmart AI to install the update...' };
    } catch (err) {
      const msg = sanitizeUpdateError(err);
      emit({ phase: 'error', message: msg });
      return { ok: false, message: msg };
    }
  };

  const startBackgroundChecks = () => {
    if (!opts.isPackaged) return;
    if (startupTimer || periodicTimer) return;
    startupTimer = setTimeout(() => {
      startupTimer = null;
      void checkForUpdates();
    }, STARTUP_CHECK_DELAY_MS);
    periodicTimer = setInterval(() => {
      void checkForUpdates();
    }, PERIODIC_CHECK_INTERVAL_MS);
  };

  const stopBackgroundChecks = () => {
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
    if (periodicTimer) {
      clearInterval(periodicTimer);
      periodicTimer = null;
    }
  };

  return {
    getState: () => state,
    startBackgroundChecks,
    stopBackgroundChecks,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
  };
}
