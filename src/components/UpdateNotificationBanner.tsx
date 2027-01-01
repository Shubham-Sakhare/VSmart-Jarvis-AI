import { useEffect, useState } from 'react';
import { ArrowDownToLine, CheckCircle2, RefreshCw, Sparkles, X } from 'lucide-react';
import type { DesktopUpdateState } from '../../shared/types.ts';

export interface DesktopUpdaterBridge {
  isElectron?: boolean;
  getUpdateStatus?: () => Promise<DesktopUpdateState | undefined>;
  checkForUpdates?: () => Promise<DesktopUpdateState | undefined>;
  downloadUpdate?: () => Promise<DesktopUpdateState | undefined>;
  installUpdate?: () => Promise<{ ok: boolean; message: string } | undefined>;
  onUpdateEvent?: (callback: (state: DesktopUpdateState) => void) => () => void;
}

export function getDesktopUpdaterBridge(): DesktopUpdaterBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { vsmartDesktop?: DesktopUpdaterBridge };
  if (win.vsmartDesktop?.isElectron && typeof win.vsmartDesktop.getUpdateStatus === 'function') {
    return win.vsmartDesktop;
  }
  return null;
}

export function UpdateNotificationBanner() {
  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    const bridge = getDesktopUpdaterBridge();
    if (!bridge) return;
    let active = true;

    void bridge.getUpdateStatus?.().then((initial) => {
      if (active && initial) {
        setUpdateState(initial);
      }
    });

    const unsubscribe = bridge.onUpdateEvent?.((next) => {
      if (active && next) {
        setUpdateState(next);
        if (next.phase === 'downloading' || next.phase === 'downloaded') {
          setDismissedVersion(null);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  if (!updateState || !updateState.supported) return null;

  const { phase, latestVersion, progressPercent = 0, releaseNotes } = updateState;
  const isVisiblePhase =
    phase === 'available' || phase === 'downloading' || phase === 'downloaded';

  if (!isVisiblePhase) return null;
  if (phase === 'available' && latestVersion && dismissedVersion === latestVersion) {
    return null;
  }

  const bridge = getDesktopUpdaterBridge();
  const handleDownload = async () => {
    if (!bridge?.downloadUpdate || actionBusy) return;
    setActionBusy(true);
    try {
      const next = await bridge.downloadUpdate();
      if (next) setUpdateState(next);
    } finally {
      setActionBusy(false);
    }
  };

  const handleInstall = async () => {
    if (!bridge?.installUpdate || actionBusy) return;
    setActionBusy(true);
    try {
      await bridge.installUpdate();
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-20 right-4 z-[85] w-[calc(100vw-2rem)] max-w-sm rounded-2xl holo-neon-card border border-[var(--vsmart-border)] bg-[#06091a]/92 backdrop-blur-2xl p-4 shadow-[0_18px_48px_rgba(0,0,0,0.65),0_0_24px_rgba(34,211,238,0.2)] space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--vsmart-accent)]/15 border border-[var(--vsmart-border)]/70 text-[var(--vsmart-accent)]">
            {phase === 'downloaded' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            ) : phase === 'downloading' ? (
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-white leading-tight">
              {phase === 'downloaded'
                ? `Update v${latestVersion ?? ''} Ready to Install`
                : phase === 'downloading'
                  ? `Downloading Update v${latestVersion ?? ''}...`
                  : `New Update v${latestVersion ?? ''} Available`}
            </h3>
            <p className="text-[11px] text-slate-300 mt-1 leading-snug">
              {phase === 'downloaded'
                ? 'Restart VSmart AI to finish installing. Your license, API key, and pinned apps stay safe.'
                : phase === 'downloading'
                  ? `${progressPercent}% downloaded — runs inside the app, no manual installer needed.`
                  : updateState.message}
            </p>
          </div>
        </div>

        {phase === 'available' && (
          <button
            type="button"
            aria-label="Dismiss update notification"
            onClick={() => setDismissedVersion(latestVersion ?? 'latest')}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {phase === 'available' && releaseNotes && (
        <p className="text-[10.5px] vsmart-text-muted line-clamp-2 border-t border-[var(--vsmart-line)] pt-2">
          {releaseNotes}
        </p>
      )}

      {phase === 'downloading' && (
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10 border border-[var(--vsmart-line)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--vsmart-accent)] via-[var(--vsmart-accent-2)] to-[var(--vsmart-accent-3)] transition-all duration-300"
              style={{ width: `${Math.max(4, Math.min(100, progressPercent))}%` }}
            />
          </div>
        </div>
      )}

      {phase === 'available' && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setDismissedVersion(latestVersion ?? 'latest')}
            className="px-3 py-1.5 rounded-xl text-[11px] font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Later
          </button>
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => void handleDownload()}
            className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-semibold text-white transition-all cursor-pointer disabled:opacity-50"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Update Now</span>
          </button>
        </div>
      )}

      {phase === 'downloaded' && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => void handleInstall()}
            className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-semibold text-white transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${actionBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Restart &amp; Install</span>
          </button>
        </div>
      )}
    </aside>
  );
}
