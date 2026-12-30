import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  LayoutGrid,
  Loader2,
  PinOff,
  Plus,
  X,
} from 'lucide-react';
import type { SystemAppCategory, SystemAppItem } from './SystemAppsModal.tsx';
import {
  getGradientTileClass,
  getPresetIconComponent,
  getSmartBrandStyle,
  type CustomAppIconEntry,
} from '../services/appIcons.ts';

export const PINNED_APPS_STORAGE_KEY = 'vsmart_pinned_taskbar_apps';

export function loadPinnedApps(): SystemAppItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PINNED_APPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SystemAppItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SystemAppItem).id === 'string' &&
        typeof (item as SystemAppItem).name === 'string' &&
        typeof (item as SystemAppItem).category === 'string'
    );
  } catch {
    return [];
  }
}

export function savePinnedApps(apps: SystemAppItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PINNED_APPS_STORAGE_KEY, JSON.stringify(apps));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export async function launchSystemAppById(
  appId: string,
  appName: string
): Promise<{ ok: boolean; appName?: string; message: string }> {
  const electronWin = window as unknown as {
    vsmartDesktop?: {
      isElectron?: boolean;
      launchInstalledApp?: (
        id: string
      ) => Promise<{ ok: boolean; appName?: string; message: string }>;
    };
  };

  if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.launchInstalledApp) {
    return electronWin.vsmartDesktop.launchInstalledApp(appId);
  }

  const res = await fetch('/api/system/apps/launch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ appId }),
  });
  const data = (await res.json()) as { ok: boolean; appName?: string; message: string };
  return {
    ok: Boolean(data.ok),
    appName: data.appName,
    message: data.message || (data.ok ? `${appName} लॉन्च किया गया।` : `${appName} ओपन नहीं हो पाया।`),
  };
}

export function resolveAppTileVisual(
  app: Pick<SystemAppItem, 'id' | 'name' | 'category'>,
  customEntry?: CustomAppIconEntry | null,
  nativeIconUrl?: string | null,
  nativeFailed?: boolean
): {
  mode: 'image' | 'preset';
  imageSrc?: string;
  presetId: string;
  gradientClass: string;
} {
  if (customEntry?.type === 'image') {
    return {
      mode: 'image',
      imageSrc: customEntry.dataUrl,
      presetId: 'app',
      gradientClass: 'bg-[var(--vsmart-surface-elevated)] border-[var(--vsmart-border)]',
    };
  }
  if (customEntry?.type === 'preset') {
    return {
      mode: 'preset',
      presetId: customEntry.presetId,
      gradientClass: getGradientTileClass(customEntry.gradientId),
    };
  }
  if (nativeIconUrl && !nativeFailed) {
    return {
      mode: 'image',
      imageSrc: nativeIconUrl,
      presetId: 'app',
      gradientClass: 'bg-[var(--vsmart-surface-elevated)] border-[var(--vsmart-border)]',
    };
  }
  const smart = getSmartBrandStyle(app.name, app.category);
  return {
    mode: 'preset',
    presetId: smart.presetId,
    gradientClass: getGradientTileClass(smart.gradientId),
  };
}

export function TaskbarCategoryIcon({
  category,
  appName = '',
  presetId,
  className = 'w-4 h-4',
}: {
  category: SystemAppCategory;
  appName?: string;
  presetId?: string;
  className?: string;
}) {
  const resolvedPreset = presetId ?? getSmartBrandStyle(appName, category).presetId;
  const Icon = getPresetIconComponent(resolvedPreset);
  return (
    <Icon
      className={`${className} text-white drop-shadow-[0_1px_2px_rgba(2,6,23,0.55)]`}
      aria-hidden="true"
    />
  );
}

interface AppTaskbarProps {
  pinnedApps: SystemAppItem[];
  customIcons?: Record<string, CustomAppIconEntry>;
  activeAppId?: string | null;
  isAppsModalOpen?: boolean;
  launchingAppId?: string | null;
  statusToast?: { ok: boolean; text: string } | null;
  onOpenApps: () => void;
  onLaunchApp: (app: SystemAppItem) => void;
  onUnpinApp: (appId: string) => void;
  onReorderApps?: (fromIndex: number, toIndex: number) => void;
  onOpenIconPicker?: (app: SystemAppItem) => void;
  onDismissToast?: () => void;
}

function getWaveClass(hoveredIndex: number | null, itemIndex: number): string {
  if (hoveredIndex === null) return '';
  const dist = Math.abs(hoveredIndex - itemIndex);
  if (dist === 0) return 'sm:scale-[1.24] sm:-translate-y-2.5 z-20';
  if (dist === 1) return 'sm:scale-[1.12] sm:-translate-y-1.5 z-10';
  if (dist === 2) return 'sm:scale-[1.04] sm:-translate-y-0.5';
  return '';
}

function getShortAppLabel(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 9) return trimmed;
  const firstWord = trimmed.split(/\s+/)[0];
  return firstWord.length <= 9 ? firstWord : `${firstWord.slice(0, 8)}…`;
}

export function AppTaskbar({
  pinnedApps,
  customIcons = {},
  activeAppId = null,
  isAppsModalOpen = false,
  launchingAppId = null,
  statusToast = null,
  onOpenApps,
  onLaunchApp,
  onUnpinApp,
  onReorderApps,
  onOpenIconPicker,
  onDismissToast,
}: AppTaskbarProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [iconUrls, setIconUrls] = useState<Record<string, string | null>>({});
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const [menuState, setMenuState] = useState<{
    app: SystemAppItem;
    x: number;
    y: number;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || pinnedApps.length === 0) return;
    const desktop = (
      window as unknown as {
        vsmartDesktop?: {
          isElectron?: boolean;
          getAppIcon?: (appId: string) => Promise<string | null>;
        };
      }
    ).vsmartDesktop;
    if (!desktop?.isElectron || !desktop.getAppIcon) return;

    const missing = pinnedApps.filter((a) => !(a.id in iconUrls) && !customIcons[a.id]);
    if (missing.length === 0) return;

    let cancelled = false;
    void (async () => {
      for (let i = 0; i < missing.length; i += 2) {
        if (cancelled) return;
        const batch = missing.slice(i, i + 2);
        const updates: Record<string, string | null> = {};
        await Promise.all(
          batch.map(async (app) => {
            try {
              updates[app.id] = await desktop.getAppIcon!(app.id);
            } catch {
              updates[app.id] = null;
            }
          })
        );
        if (!cancelled && Object.keys(updates).length > 0) {
          setIconUrls((prev) => ({ ...prev, ...updates }));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pinnedApps, iconUrls, customIcons]);

  useEffect(() => {
    if (!menuState) return;
    const close = () => setMenuState(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuState(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuState]);

  const openContextMenuAt = (app: SystemAppItem, clientX: number, clientY: number) => {
    const menuH = onOpenIconPicker ? 132 : 96;
    const safeX = Math.max(8, Math.min(clientX, window.innerWidth - 204));
    const safeY = Math.max(12, Math.min(clientY - menuH, window.innerHeight - menuH - 12));
    setMenuState({ app, x: safeX, y: safeY });
  };

  return (
    <>
      <footer
        aria-label="App Taskbar"
        data-testid="bottom-app-taskbar"
        className="relative shrink-0 z-30 w-full px-2.5 sm:px-4 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-2.5 pointer-events-none select-none"
      >
        {/* Ambient plasma floor glow beneath the floating dock */}
        <div
          aria-hidden="true"
          className="vsmart-dock-glow pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-1 w-[56%] max-w-[460px] h-7 rounded-full blur-2xl"
        />

        {/* Compact floating toast pill centered above the dock */}
        {statusToast && (
          <div className="w-full flex justify-center mb-1.5">
            <output
              className={`pointer-events-auto inline-flex items-center gap-1.5 max-w-[320px] px-3 py-1 rounded-full border text-[11px] font-medium backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_8px_20px_-6px_rgba(2,6,23,0.9)] ${
                statusToast.ok
                  ? 'bg-emerald-950/82 border-emerald-400/55 text-emerald-100'
                  : 'bg-rose-950/82 border-rose-400/55 text-rose-100'
              }`}
            >
              {statusToast.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{statusToast.text}</span>
              {onDismissToast && (
                <button
                  type="button"
                  onClick={onDismissToast}
                  aria-label="Dismiss notification"
                  className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </output>
          </div>
        )}

        {/* Unique Centered Obsidian-Plasma Glass Dock: Apps Launcher + User's Pinned System Apps Only */}
        <div className="relative flex justify-center w-full">
          <nav
            aria-label="Pinned Apps Dock"
            onMouseLeave={() => setHoveredIndex(null)}
            className="holo-mac-dock pointer-events-auto max-w-full inline-flex items-end gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-[24px] overflow-x-auto sm:overflow-visible taskbar-scroll"
          >
            {/* Left Micro Neon Wing Accent */}
            <span aria-hidden="true" className="vsmart-dock-wing-tick self-center shrink-0 hidden sm:block" />

            {/* Primary Glowing Hero Tile: Fetch & Pin System Apps */}
            <div
              onMouseEnter={() => setHoveredIndex(0)}
              className="group pointer-events-auto relative flex flex-col items-center shrink-0"
            >
              <span
                role="tooltip"
                className="vsmart-tooltip-bg hidden sm:block pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-3 transition-all duration-150 absolute left-1/2 -translate-x-1/2 -top-10 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white whitespace-nowrap z-40"
              >
                Open Apps
              </span>
              <button
                type="button"
                onClick={onOpenApps}
                aria-label="Open Apps"
                title="Open Apps — fetch & pin system apps"
                className={`vsmart-dock-tile-hero w-[56px] sm:w-[60px] h-[54px] sm:h-[56px] rounded-[16px] flex flex-col items-center justify-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 ${getWaveClass(
                  hoveredIndex,
                  0
                )}`}
              >
                <LayoutGrid
                  className="w-5 h-5 text-white drop-shadow-[0_1px_3px_rgba(2,6,23,0.45)] relative z-10"
                  aria-hidden="true"
                />
                <span className="text-[10px] font-bold tracking-[0.02em] text-white leading-none relative z-10">
                  Apps
                </span>
              </button>
              <span
                aria-hidden="true"
                className={`mt-1 h-[3px] rounded-full transition-all duration-200 ${
                  isAppsModalOpen
                    ? 'w-5 bg-[var(--vsmart-accent)] shadow-[0_0_10px_var(--vsmart-accent)] opacity-100'
                    : 'w-3 bg-white/55 opacity-80'
                }`}
              />
            </div>

            {/* Luminous Hairline Plasma Divider between Launcher & User's Pinned Apps */}
            <span
              aria-hidden="true"
              className="self-center h-9 w-px bg-gradient-to-b from-transparent via-[var(--vsmart-border)] to-transparent shrink-0 opacity-90"
            />

            {/* User-Fetched & Pinned System Apps Only */}
            {pinnedApps.length === 0 ? (
              <div
                onMouseEnter={() => setHoveredIndex(1)}
                className="group pointer-events-auto relative flex flex-col items-center shrink-0"
              >
                <span
                  role="tooltip"
                  className="vsmart-tooltip-bg hidden sm:block pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-3 transition-all duration-150 absolute left-1/2 -translate-x-1/2 -top-10 px-2.5 py-1 rounded-lg text-[11px] font-medium vsmart-text-accent whitespace-nowrap z-40"
                >
                  Browse &amp; Pin System Apps
                </span>
                <button
                  type="button"
                  onClick={onOpenApps}
                  aria-label="Pin apps from Open Apps"
                  title="Pin apps from Open Apps"
                  className={`vsmart-dock-pin-ghost h-[54px] sm:h-[56px] px-3.5 sm:px-4 rounded-[16px] flex items-center gap-2 vsmart-text-accent hover:text-white cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${getWaveClass(
                    hoveredIndex,
                    1
                  )}`}
                >
                  <span className="w-6 h-6 rounded-lg bg-[var(--vsmart-accent)]/16 border border-[var(--vsmart-accent)]/40 flex items-center justify-center shrink-0">
                    <Plus className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
                  </span>
                  <span className="flex flex-col items-start text-left leading-tight">
                    <span className="text-[11px] font-bold tracking-[0.01em] text-white">
                      Pin System Apps
                    </span>
                    <span className="text-[9.5px] vsmart-text-muted">
                      Fetch &amp; pin your PC apps
                    </span>
                  </span>
                </button>
                <span aria-hidden="true" className="mt-1 h-[3px] w-1 rounded-full bg-transparent opacity-0" />
              </div>
            ) : (
              pinnedApps.map((app, idx) => {
                const isLaunching = launchingAppId === app.id;
                const isActive = activeAppId === app.id;
                const isDragging = dragIndex === idx;
                const isDropTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;
                const dockIndex = idx + 1;
                const visual = resolveAppTileVisual(
                  app,
                  customIcons[app.id],
                  iconUrls[app.id],
                  failedIcons[app.id]
                );
                const isCustomImage = customIcons[app.id]?.type === 'image';
                const shortLabel = getShortAppLabel(app.name);

                return (
                  <div
                    key={app.id}
                    draggable={Boolean(onReorderApps)}
                    onDragStart={(e) => {
                      if (!onReorderApps) return;
                      setDragIndex(idx);
                      setHoveredIndex(null);
                      e.dataTransfer.effectAllowed = 'move';
                      try {
                        e.dataTransfer.setData('text/plain', String(idx));
                      } catch {
                        // Ignore restricted drag environments
                      }
                    }}
                    onDragOver={(e) => {
                      if (!onReorderApps || dragIndex === null) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverIndex !== idx) setDragOverIndex(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverIndex === idx) setDragOverIndex(null);
                    }}
                    onDrop={(e) => {
                      if (!onReorderApps) return;
                      e.preventDefault();
                      const from = dragIndex ?? Number(e.dataTransfer.getData('text/plain'));
                      if (Number.isInteger(from) && from >= 0 && from !== idx) {
                        onReorderApps(from, idx);
                      }
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    onMouseEnter={() => {
                      if (dragIndex === null) setHoveredIndex(dockIndex);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openContextMenuAt(app, e.clientX, e.clientY);
                    }}
                    onTouchStart={(e) => {
                      const touch = e.touches[0];
                      if (!touch) return;
                      suppressNextClickRef.current = false;
                      longPressStartRef.current = { x: touch.clientX, y: touch.clientY };
                      const tx = touch.clientX;
                      const ty = touch.clientY;
                      longPressTimerRef.current = window.setTimeout(() => {
                        suppressNextClickRef.current = true;
                        openContextMenuAt(app, tx, ty);
                      }, 520);
                    }}
                    onTouchMove={(e) => {
                      const start = longPressStartRef.current;
                      const touch = e.touches[0];
                      if (!start || !touch) return;
                      if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) {
                        clearLongPress();
                      }
                    }}
                    onTouchEnd={clearLongPress}
                    onTouchCancel={clearLongPress}
                    className={`group pointer-events-auto relative flex flex-col items-center shrink-0 transition-opacity ${
                      isDragging ? 'opacity-45' : 'opacity-100'
                    }`}
                  >
                    {/* Hover-only full app name tooltip */}
                    <span
                      role="tooltip"
                      className="vsmart-tooltip-bg hidden sm:flex flex-col items-center pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-3 transition-all duration-150 absolute left-1/2 -translate-x-1/2 -top-11 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white whitespace-nowrap z-40"
                    >
                      <span>{app.name}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        if (suppressNextClickRef.current) {
                          suppressNextClickRef.current = false;
                          return;
                        }
                        onLaunchApp(app);
                      }}
                      disabled={isLaunching}
                      aria-label={`Open ${app.name}`}
                      title={`${app.name} (Drag to reorder · Right-click or hold for options)`}
                      className={`vsmart-dock-tile w-[56px] sm:w-[60px] h-[54px] sm:h-[56px] rounded-[16px] flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                        isDropTarget
                          ? 'ring-2 ring-[var(--vsmart-accent)] scale-105 shadow-[0_0_24px_var(--vsmart-shadow-a)]'
                          : ''
                      } ${getWaveClass(hoveredIndex, dockIndex)}`}
                    >
                      <span
                        className={`w-7 h-7 rounded-[10px] border flex items-center justify-center shrink-0 relative z-10 shadow-[0_3px_10px_rgba(2,6,23,0.7)] ${
                          visual.mode === 'image' ? 'bg-white/[0.07] border-white/18' : visual.gradientClass
                        }`}
                      >
                        {isLaunching ? (
                          <Loader2 className="w-4 h-4 text-white animate-spin" aria-hidden="true" />
                        ) : visual.mode === 'image' && visual.imageSrc ? (
                          <img
                            src={visual.imageSrc}
                            alt=""
                            aria-hidden="true"
                            onError={() => {
                              if (!isCustomImage) {
                                setFailedIcons((prev) => ({ ...prev, [app.id]: true }));
                              }
                            }}
                            className="w-5 h-5 object-contain rounded-sm pointer-events-none"
                          />
                        ) : (
                          <TaskbarCategoryIcon
                            category={app.category}
                            appName={app.name}
                            presetId={visual.presetId}
                            className="w-4 h-4"
                          />
                        )}
                      </span>
                      <span className="text-[9.5px] font-semibold tracking-[0.01em] text-slate-200/95 group-hover:text-white leading-none max-w-[50px] truncate relative z-10">
                        {shortLabel}
                      </span>
                    </button>

                    {/* Active / Launching laser pill beneath app tile */}
                    <span
                      aria-hidden="true"
                      className={`mt-1 h-[3px] rounded-full transition-all duration-200 ${
                        isLaunching
                          ? 'w-6 bg-[var(--vsmart-accent)] shadow-[0_0_12px_var(--vsmart-accent)] opacity-100'
                          : isActive
                            ? 'w-4 bg-[var(--vsmart-accent)] shadow-[0_0_10px_var(--vsmart-accent)] opacity-100'
                            : 'w-1 bg-transparent opacity-0 group-hover:w-3 group-hover:bg-[var(--vsmart-accent-3)]/85 group-hover:opacity-100'
                      }`}
                    />
                  </div>
                );
              })
            )}

            {/* Right Micro Neon Wing Accent */}
            <span aria-hidden="true" className="vsmart-dock-wing-tick self-center shrink-0 hidden sm:block" />
          </nav>
        </div>
      </footer>

      {/* Right-Click Context Menu for Pinned Dock Icon (Open / Change Icon / Unpin) */}
      {menuState && (
        <div
          style={{ left: menuState.x, top: menuState.y }}
          className="vsmart-menu-bg fixed z-50 w-48 rounded-xl p-1 backdrop-blur-xl"
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = menuState.app;
              setMenuState(null);
              onLaunchApp(target);
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer text-left"
          >
            <TaskbarCategoryIcon
              category={menuState.app.category}
              appName={menuState.app.name}
              presetId={customIcons[menuState.app.id]?.type === 'preset' ? (customIcons[menuState.app.id] as { type: 'preset'; presetId: string }).presetId : undefined}
              className="w-3.5 h-3.5 shrink-0"
            />
            <span className="truncate">Open {menuState.app.name}</span>
          </button>
          {onOpenIconPicker && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = menuState.app;
                setMenuState(null);
                onOpenIconPicker(target);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium vsmart-text-accent hover:text-white hover:bg-white/10 transition-colors cursor-pointer text-left"
            >
              <ImagePlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Change Icon</span>
            </button>
          )}
          <div className="my-1 h-px vsmart-divider-h" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetId = menuState.app.id;
              setMenuState(null);
              onUnpinApp(targetId);
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-200 hover:text-white hover:bg-rose-500/30 transition-colors cursor-pointer text-left"
          >
            <PinOff className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />
            <span>Unpin from Taskbar</span>
          </button>
        </div>
      )}
    </>
  );
}
