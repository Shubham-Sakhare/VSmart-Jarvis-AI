import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Pin,
  PinOff,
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
  onOpenIconPicker?: (app: SystemAppItem) => void;
  onDismissToast?: () => void;
}

function getWaveClass(hoveredIndex: number | null, itemIndex: number): string {
  if (hoveredIndex === null) return '';
  const dist = Math.abs(hoveredIndex - itemIndex);
  if (dist === 0) return 'scale-[1.30] -translate-y-2.5 z-20';
  if (dist === 1) return 'scale-[1.15] -translate-y-1.5 z-10';
  if (dist === 2) return 'scale-[1.06] -translate-y-0.5';
  return '';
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
  onOpenIconPicker,
  onDismissToast,
}: AppTaskbarProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [openAppsHovered, setOpenAppsHovered] = useState<boolean>(false);
  const [iconUrls, setIconUrls] = useState<Record<string, string | null>>({});
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const [menuState, setMenuState] = useState<{
    app: SystemAppItem;
    x: number;
    y: number;
  } | null>(null);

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

  return (
    <>
      <footer
        aria-label="App Taskbar"
        data-testid="bottom-app-taskbar"
        className="relative shrink-0 z-30 w-full px-3 sm:px-4 pt-1 pb-2 pointer-events-none select-none"
      >
        {/* Subtle theme-matched neon reflection glow beneath centered dock */}
        <div
          aria-hidden="true"
          className="vsmart-dock-glow pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-1 w-64 sm:w-96 h-6 rounded-full blur-2xl"
        />

        {/* Compact floating toast pill centered above the dock */}
        {statusToast && (
          <div className="w-full flex justify-center mb-1.5">
            <div
              role="status"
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
            </div>
          </div>
        )}

        {/* 3-Zone Bottom Bar: Left Corner Open Apps Pod | Mathematically Centered Pinned Apps Dock | Right Spacer */}
        <div className="relative grid grid-cols-[auto_1fr] sm:grid-cols-[1fr_auto_1fr] items-end gap-2 sm:gap-2.5 w-full pb-[env(safe-area-inset-bottom)] sm:pb-0">
          {/* LEFT CORNER: Clean Borderless Open Apps Launchpad Icon (independent hover state) */}
          <div className="flex items-end justify-start shrink-0 pb-1 pl-0.5">
            <div
              onMouseEnter={() => setOpenAppsHovered(true)}
              onMouseLeave={() => setOpenAppsHovered(false)}
              className="group pointer-events-auto relative flex flex-col items-center shrink-0"
            >
              <span
                role="tooltip"
                className="vsmart-tooltip-bg pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-2 transition-all duration-150 absolute left-0 -top-10 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white whitespace-nowrap z-40"
              >
                Open Apps
              </span>
              <button
                type="button"
                onClick={onOpenApps}
                aria-label="Open Apps"
                title="Open Apps"
                className={`holo-mac-icon vsmart-btn-primary !border-0 w-10 h-10 rounded-[13px] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                  openAppsHovered ? 'scale-[1.22] -translate-y-2 z-20' : ''
                }`}
              >
                <LayoutGrid
                  className="w-5 h-5 text-white drop-shadow-[0_1px_2px_rgba(2,6,23,0.55)]"
                  aria-hidden="true"
                />
              </button>
              <span
                aria-hidden="true"
                className={`mt-1 h-1 rounded-full transition-all duration-200 ${
                  isAppsModalOpen
                    ? 'w-2 bg-[var(--vsmart-accent)] shadow-[0_0_8px_var(--vsmart-accent)] opacity-100'
                    : 'w-1 bg-transparent opacity-0'
                }`}
              />
            </div>
          </div>

          {/* EXACT CENTER: Floating macOS-Style Pinned Apps Dock (isolated wave hover state) */}
          <div className="flex items-end justify-start sm:justify-center min-w-0">
            <nav
              aria-label="Pinned Apps Dock"
              onMouseLeave={() => setHoveredIndex(null)}
              className="holo-mac-dock pointer-events-auto max-w-full flex items-end gap-2 px-2.5 sm:px-3 py-1.5 rounded-[22px] overflow-x-auto sm:overflow-visible taskbar-scroll"
            >
              {/* Pinned System Apps Icons (Clean Icon-Only — Right-Click for Options) */}
              <div
                className={`flex items-end gap-2 ${
                  pinnedApps.length > 10
                    ? 'max-w-[calc(100vw-130px)] sm:max-w-[68vw] overflow-x-auto pt-10 -mt-10 pb-0.5 pointer-events-none taskbar-scroll'
                    : ''
                }`}
              >
                {pinnedApps.length === 0 ? (
                  <div
                    onMouseEnter={() => setHoveredIndex(0)}
                    className="group pointer-events-auto relative flex flex-col items-center shrink-0"
                  >
                    <span
                      role="tooltip"
                      className="vsmart-tooltip-bg pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-2 transition-all duration-150 absolute -top-10 px-2.5 py-1 rounded-lg text-[11px] font-medium vsmart-text-accent whitespace-nowrap z-40"
                    >
                      Pin Apps
                    </span>
                    <button
                      type="button"
                      onClick={onOpenApps}
                      aria-label="Pin apps from Open Apps"
                      title="Pin apps from Open Apps"
                      className={`holo-mac-icon flex items-center gap-2 px-3.5 h-10 rounded-[14px] bg-[var(--vsmart-surface-soft)] hover:bg-[var(--vsmart-btn-soft-hover)] border border-dashed border-[var(--vsmart-border)] hover:border-[var(--vsmart-accent)] vsmart-text-accent hover:text-white cursor-pointer text-[11.5px] font-medium whitespace-nowrap ${getWaveClass(
                        hoveredIndex,
                        0
                      )}`}
                    >
                      <Pin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">Pin Apps</span>
                    </button>
                    <span aria-hidden="true" className="mt-1 w-1 h-1 rounded-full bg-transparent" />
                  </div>
                ) : (
                  pinnedApps.map((app, idx) => {
                    const isLaunching = launchingAppId === app.id;
                    const dockIndex = idx;
                    const visual = resolveAppTileVisual(
                      app,
                      customIcons[app.id],
                      iconUrls[app.id],
                      failedIcons[app.id]
                    );
                    const isCustomImage = customIcons[app.id]?.type === 'image';

                    return (
                      <div
                        key={app.id}
                        onMouseEnter={() => setHoveredIndex(dockIndex)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setMenuState({
                            app,
                            x: Math.min(e.clientX, window.innerWidth - 200),
                            y: Math.max(12, e.clientY - (onOpenIconPicker ? 124 : 88)),
                          });
                        }}
                        className="group pointer-events-auto relative flex flex-col items-center shrink-0"
                      >
                        {/* Hover-only app name tooltip */}
                        <span
                          role="tooltip"
                          className="vsmart-tooltip-bg pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-3 transition-all duration-150 absolute -top-10 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white whitespace-nowrap z-40"
                        >
                          {app.name}
                        </span>

                        {/* Clean Glossy Icon Tile (No Corner X — Right-Click for Change Icon / Unpin) */}
                        <button
                          type="button"
                          onClick={() => onLaunchApp(app)}
                          disabled={isLaunching}
                          aria-label={`Open ${app.name}`}
                          title={`${app.name} (Right-click for options)`}
                          className={`holo-mac-icon w-10 h-10 rounded-[14px] border flex items-center justify-center cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 hover:shadow-[0_10px_24px_-4px_var(--vsmart-shadow-a)] ${getWaveClass(
                            hoveredIndex,
                            dockIndex
                          )} ${visual.gradientClass}`}
                        >
                          {isLaunching ? (
                            <Loader2 className="w-4.5 h-4.5 text-white animate-spin" aria-hidden="true" />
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
                              className="w-6.5 h-6.5 object-contain rounded-md relative z-10 pointer-events-none drop-shadow-[0_2px_4px_rgba(2,6,23,0.65)]"
                            />
                          ) : (
                            <TaskbarCategoryIcon
                              category={app.category}
                              appName={app.name}
                              presetId={visual.presetId}
                              className="w-5 h-5"
                            />
                          )}
                        </button>

                        {/* Active-only macOS-style indicator dot (hidden for inactive apps) */}
                        <span
                          aria-hidden="true"
                          className={`mt-1 h-1 rounded-full transition-all duration-200 ${
                            isLaunching
                              ? 'w-2.5 bg-[var(--vsmart-accent)] shadow-[0_0_10px_var(--vsmart-accent)] opacity-100'
                              : activeAppId === app.id
                                ? 'w-1.5 bg-[var(--vsmart-accent)] shadow-[0_0_8px_var(--vsmart-accent)] opacity-100'
                                : 'w-1 bg-transparent opacity-0'
                          }`}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </nav>
          </div>

          {/* Right symmetry spacer so pinned apps dock remains strictly centered */}
          <div className="hidden sm:block" aria-hidden="true" />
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
