import { useEffect, useState } from 'react';
import type { AssistantStatus } from '../../shared/types.ts';

export interface DesktopWindowControlsBridge {
  isElectron?: boolean;
  minimizeWindow?: () => Promise<unknown>;
  toggleMaximizeWindow?: () => Promise<{ ok?: boolean; maximized?: boolean } | undefined>;
  closeWindow?: () => Promise<unknown>;
  isWindowMaximized?: () => Promise<{ maximized?: boolean } | undefined>;
  onWindowMaximizedChange?: (callback: (maximized: boolean) => void) => () => void;
}

export function getWindowControlsBridge(): DesktopWindowControlsBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { vsmartDesktop?: DesktopWindowControlsBridge };
  if (
    win.vsmartDesktop?.isElectron &&
    typeof win.vsmartDesktop.minimizeWindow === 'function' &&
    typeof win.vsmartDesktop.toggleMaximizeWindow === 'function' &&
    typeof win.vsmartDesktop.closeWindow === 'function'
  ) {
    return win.vsmartDesktop;
  }
  return null;
}

interface WindowTitleBarProps {
  assistantName?: string;
  version?: string;
  status?: AssistantStatus;
  privacyMuted?: boolean;
  hidden?: boolean;
  /** Optional override for SSR/unit tests without window.vsmartDesktop. */
  forceVisible?: boolean;
}

export function WindowTitleBar({
  assistantName = 'VSmart AI',
  version = '1.0.4',
  status = 'standby',
  privacyMuted = false,
  hidden = false,
  forceVisible = false,
}: WindowTitleBarProps) {
  const [isElectronDesktop, setIsElectronDesktop] = useState(forceVisible);
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const bridge = getWindowControlsBridge();
    if (!bridge) {
      setIsElectronDesktop(forceVisible);
      return;
    }
    setIsElectronDesktop(true);
    let active = true;

    void bridge.isWindowMaximized?.().then((res) => {
      if (active && typeof res?.maximized === 'boolean') {
        setIsMaximized(res.maximized);
      }
    });

    const unsub = bridge.onWindowMaximizedChange?.((next) => {
      if (active) setIsMaximized(Boolean(next));
    });

    return () => {
      active = false;
      unsub?.();
    };
  }, [forceVisible]);

  if (hidden || !isElectronDesktop) return null;

  const statusLabel = privacyMuted
    ? 'Muted'
    : status === 'listening'
      ? 'Listening'
      : status === 'speaking'
        ? 'Speaking'
        : status === 'thinking' || status === 'executing'
          ? 'Active'
          : 'Ready';

  const statusDotClass = privacyMuted
    ? 'bg-rose-400'
    : status === 'listening' || status === 'speaking' || status === 'thinking' || status === 'executing'
      ? 'bg-[var(--vsmart-accent)] shadow-[0_0_8px_var(--vsmart-accent)]'
      : 'bg-emerald-400';

  const handleMinimize = () => {
    void getWindowControlsBridge()?.minimizeWindow?.();
  };

  const handleToggleMaximize = () => {
    const bridge = getWindowControlsBridge();
    void bridge?.toggleMaximizeWindow?.().then((res) => {
      if (typeof res?.maximized === 'boolean') {
        setIsMaximized(res.maximized);
      }
    });
  };

  const handleClose = () => {
    void getWindowControlsBridge()?.closeWindow?.();
  };

  return (
    <div
      role="banner"
      aria-label="Window title bar"
      onDoubleClick={handleToggleMaximize}
      className="vsmart-window-titlebar vsmart-titlebar-drag relative z-[90] h-[34px] shrink-0 w-full flex items-center justify-between select-none"
    >
      {/* Left: Brand mark + app name + subtle version & live dot */}
      <div className="flex items-center gap-2 pl-3 pr-2 min-w-0">
        <span className="w-[18px] h-[18px] rounded-full p-[1px] bg-gradient-to-br from-[var(--vsmart-accent)] via-[var(--vsmart-accent-2)] to-[var(--vsmart-accent-3)] shadow-[0_0_10px_var(--vsmart-shadow-a)] flex items-center justify-center shrink-0">
          <img
            src="/assets/aistudio/favicon_b8874ef5.png"
            alt=""
            aria-hidden="true"
            className="w-full h-full rounded-full object-contain bg-[var(--vsmart-bg-base)] p-[1px]"
          />
        </span>
        <span className="text-[11.5px] font-semibold tracking-wide text-slate-100 truncate">
          {assistantName}
        </span>
        <span className="px-1.5 py-[1px] rounded-full border border-[var(--vsmart-border)]/50 bg-[var(--vsmart-btn-soft-bg)] text-[9.5px] font-mono font-medium text-[var(--vsmart-accent-text)] leading-none shrink-0">
          v{version}
        </span>
        <span className="hidden sm:inline-flex items-center gap-1 pl-1 text-[10px] text-[var(--vsmart-muted-text)] shrink-0">
          <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} aria-hidden="true" />
          <span>{statusLabel}</span>
        </span>
      </div>

      {/* Center spacer remains draggable */}
      <div className="flex-1 h-full" aria-hidden="true" />

      {/* Right: Standard desktop window controls (non-draggable) */}
      <div
        className="vsmart-titlebar-nodrag flex items-stretch h-full shrink-0"
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Minimize window"
          title="Minimize"
          className="vsmart-win-btn w-[46px] h-full flex items-center justify-center text-[var(--vsmart-muted-text)] transition-colors cursor-pointer"
        >
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <line x1="1.5" y1="6" x2="10.5" y2="6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          </svg>
        </button>

        <button
          type="button"
          onClick={handleToggleMaximize}
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          title={isMaximized ? 'Restore' : 'Maximize'}
          className="vsmart-win-btn w-[46px] h-full flex items-center justify-center text-[var(--vsmart-muted-text)] transition-colors cursor-pointer"
        >
          {isMaximized ? (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path
                d="M3.5 3.5V2.25C3.5 1.84 3.84 1.5 4.25 1.5H9.75C10.16 1.5 10.5 1.84 10.5 2.25V7.75C10.5 8.16 10.16 8.5 9.75 8.5H8.5"
                stroke="currentColor"
                strokeWidth="1.15"
              />
              <rect x="1.5" y="3.5" width="7" height="7" rx="0.75" stroke="currentColor" strokeWidth="1.15" />
            </svg>
          ) : (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <rect x="1.75" y="1.75" width="8.5" height="8.5" rx="0.9" stroke="currentColor" strokeWidth="1.15" />
            </svg>
          )}
        </button>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close window"
          title="Close"
          className="vsmart-win-btn-close w-[46px] h-full flex items-center justify-center text-[var(--vsmart-muted-text)] transition-colors cursor-pointer"
        >
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M2.25 2.25L9.75 9.75M9.75 2.25L2.25 9.75" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
