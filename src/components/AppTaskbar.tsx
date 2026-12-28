import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  FolderOpen,
  ImagePlus,
  LayoutGrid,
  Loader2,
  PinOff,
  Sparkles,
  Terminal,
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
  activeTab?: string;
  isAppsModalOpen?: boolean;
  launchingAppId?: string | null;
  statusToast?: { ok: boolean; text: string } | null;
  onOpenApps: () => void;
  onLaunchApp: (app: SystemAppItem) => void;
  onUnpinApp: (appId: string) => void;
  onOpenIconPicker?: (app: SystemAppItem) => void;
  onDismissToast?: () => void;
  onRunCommand?: () => void;
  onOpenCode?: () => void;
  onQuickCreate?: () => void;
}

function getWaveClass(hoveredIndex: number | null, itemIndex: number): string {
  if (hoveredIndex === null) return '';
  const dist = Math.abs(hoveredIndex - itemIndex);
  if (dist === 0) return 'sm:scale-[1.22] sm:-translate-y-2 z-20';
  if (dist === 1) return 'sm:scale-[1.11] sm:-translate-y-1 z-10';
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
  activeTab = 'console',
  isAppsModalOpen = false,
  launchingAppId = null,
  statusToast = null,
  onOpenApps,
  onLaunchApp,
  onUnpinApp,
  onOpenIconPicker,
  onDismissToast,
  onRunCommand,
  onOpenCode,
  onQuickCreate,
}: AppTaskbarProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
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

  const quickActions = [
    {
      id: 'run',
      label: 'Run',
      tooltip: 'Quick Command (Ctrl+K)',
      icon: Terminal,
      active: false,
      onClick: onRunCommand ?? onOpenApps,
      iconAccent: 'group-hover:text-[var(--vsmart-accent)]',
    },
    {
      id: 'open',
      label: 'Open',
      tooltip: 'Browse Installed Apps',
      icon: FolderOpen,
      active: false,
      onClick: onOpenApps,
      iconAccent: 'group-hover:text-sky-300',
    },
    {
      id: 'code',
      label: 'Code',
      tooltip: 'Open Code Studio',
      icon: Code2,
      active: activeTab === 'studio',
      onClick: onOpenCode ?? onOpenApps,
      iconAccent: 'group-hover:text-indigo-300',
    },
    {
      id: 'create',
      label: 'Create',
      tooltip: 'Create with AI',
      icon: Sparkles,
      active: false,
      onClick: onQuickCreate ?? onRunCommand ?? onOpenApps,
      iconAccent: 'group-hover:text-[var(--vsmart-accent-3)]',
    },
  ];

  // Unified tile index offsets so wave hover flows seamlessly across the entire shelf
  const pinnedStartIndex = 1 + quickActions.length;

  return (
    <>
      <footer
        aria-label="App Taskbar"
        data-testid="bottom-app-taskbar"
        className="relative shrink-0 z-30 w-full px-2 sm:px-4 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-2.5 pointer-events-none select-none"
      >
        {/* Radiant theme-matched plasma reflection beneath centered dock */}
        <div
          aria-hidden="true"
          className="vsmart-dock-glow pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-1 w-[72%] max-w-[540px] h-7 rounded-full blur-2xl"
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

        {/* Centered Unique Obsidian-Plasma Glass Dock Shelf (Mobile & Desktop) */}
        <div className="relative flex justify-center w-full">
          <nav
            aria-label="Pinned Apps Dock"
            onMouseLeave={() => setHoveredIndex(null)}
            className="holo-mac-dock pointer-events-auto w-full sm:w-auto max-w-full flex items-end justify-between sm:justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 rounded-[22px] sm:rounded-[24px] overflow-x-auto sm:overflow-visible taskbar-scroll"
          >
            {/* Primary Glowing Hero Tile: Apps Launchpad */}
            <div
              onMouseEnter={() => setHoveredIndex(0)}
              className="group pointer-events-auto relative flex flex-col items-center shrink-0 flex-1 sm:flex-none"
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
                title="Open Apps"
                className={`vsmart-dock-tile-hero w-full min-w-[54px] max-w-[74px] sm:w-[60px] h-[54px] sm:h-[56px] rounded-[15px] flex flex-col items-center justify-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 ${getWaveClass(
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

            {/* Unique Quick-Action Glass Tiles (Run · Open · Code · Create) */}
            {quickActions.map((action, idx) => {
              const Icon = action.icon;
              const tileIndex = idx + 1;
              return (
                <div
                  key={action.id}
                  onMouseEnter={() => setHoveredIndex(tileIndex)}
                  className="group pointer-events-auto relative flex flex-col items-center shrink-0 flex-1 sm:flex-none"
                >
                  <span
                    role="tooltip"
                    className="vsmart-tooltip-bg hidden sm:block pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-3 transition-all duration-150 absolute left-1/2 -translate-x-1/2 -top-10 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white whitespace-nowrap z-40"
                  >
                    {action.tooltip}
                  </span>
                  <button
                    type="button"
                    onClick={action.onClick}
                    aria-label={action.tooltip}
                    title={action.tooltip}
                    className={`vsmart-dock-tile w-full min-w-[54px] max-w-[74px] sm:w-[60px] h-[54px] sm:h-[56px] rounded-[15px] flex flex-col items-center justify-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                      action.active
                        ? 'ring-1 ring-[var(--vsmart-accent)]/80 shadow-[0_0_22px_-4px_var(--vsmart-shadow-a)]'
                        : ''
                    } ${getWaveClass(hoveredIndex, tileIndex)}`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] text-slate-100 transition-colors relative z-10 drop-shadow-[0_1px_2px_rgba(2,6,23,0.65)] ${
                        action.active ? 'text-[var(--vsmart-accent)]' : action.iconAccent
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-[10px] font-semibold tracking-[0.015em] text-slate-200/95 group-hover:text-white leading-none relative z-10">
                      {action.label}
                    </span>
                  </button>
                  <span
                    aria-hidden="true"
                    className={`mt-1 h-[3px] rounded-full transition-all duration-200 ${
                      action.active
                        ? 'w-5 bg-[var(--vsmart-accent)] shadow-[0_0_10px_var(--vsmart-accent)] opacity-100'
                        : 'w-1 bg-transparent opacity-0 group-hover:w-3 group-hover:bg-[var(--vsmart-accent)]/70 group-hover:opacity-100'
                    }`}
                  />
                </div>
              );
            })}

            {/* Glowing Hairline Divider before User-Pinned System Apps */}
            {pinnedApps.length > 0 && (
              <span
                aria-hidden="true"
                className="self-center h-9 w-px mx-0.5 sm:mx-1 bg-gradient-to-b from-transparent via-[var(--vsmart-border)] to-transparent shrink-0 opacity-85"
              />
            )}

            {/* User-Pinned System App Tiles (Right-Click for Open / Change Icon / Unpin) */}
            {pinnedApps.map((app, idx) => {
              const isLaunching = launchingAppId === app.id;
              const isActive = activeAppId === app.id;
              const dockIndex = pinnedStartIndex + idx;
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
                  {/* Hover-only full app name tooltip */}
                  <span
                    role="tooltip"
                    className="vsmart-tooltip-bg hidden sm:block pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-3 transition-all duration-150 absolute left-1/2 -translate-x-1/2 -top-10 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white whitespace-nowrap z-40"
                  >
                    {app.name}
                  </span>

                  <button
                    type="button"
                    onClick={() => onLaunchApp(app)}
                    disabled={isLaunching}
                    aria-label={`Open ${app.name}`}
                    title={`${app.name} (Right-click for options)`}
                    className={`vsmart-dock-tile w-[56px] sm:w-[60px] h-[54px] sm:h-[56px] rounded-[15px] flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${getWaveClass(
                      hoveredIndex,
                      dockIndex
                    )}`}
                  >
                    <span
                      className={`w-7 h-7 rounded-[9px] border flex items-center justify-center shrink-0 relative z-10 shadow-[0_2px_8px_rgba(2,6,23,0.65)] ${
                        visual.mode === 'image' ? 'bg-white/[0.06] border-white/15' : visual.gradientClass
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

                  {/* Glowing pill indicator beneath active or hovered pinned app */}
                  <span
                    aria-hidden="true"
                    className={`mt-1 h-[3px] rounded-full transition-all duration-200 ${
                      isLaunching
                        ? 'w-6 bg-[var(--vsmart-accent)] shadow-[0_0_12px_var(--vsmart-accent)] opacity-100'
                        : isActive
                          ? 'w-4 bg-[var(--vsmart-accent)] shadow-[0_0_10px_var(--vsmart-accent)] opacity-100'
                          : 'w-1 bg-transparent opacity-0 group-hover:w-3 group-hover:bg-[var(--vsmart-accent-3)]/80 group-hover:opacity-100'
                    }`}
                  />
                </div>
              );
            })}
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
