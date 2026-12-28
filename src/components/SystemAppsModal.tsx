import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Laptop,
  Loader2,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  launchSystemAppById,
  resolveAppTileVisual,
  TaskbarCategoryIcon,
} from './AppTaskbar.tsx';
import type { CustomAppIconEntry } from '../services/appIcons.ts';

export type SystemAppCategory =
  | 'System'
  | 'Browsers'
  | 'Dev & Tools'
  | 'Productivity'
  | 'Media'
  | 'Apps';

export interface SystemAppItem {
  id: string;
  name: string;
  category: SystemAppCategory;
  platform: string;
  source: string;
}

interface SystemAppsResponse {
  platform: string;
  hostname: string;
  apps: SystemAppItem[];
}

interface SystemAppsModalProps {
  open: boolean;
  onClose: () => void;
  pinnedAppIds?: string[];
  customIcons?: Record<string, CustomAppIconEntry>;
  onTogglePinApp?: (app: SystemAppItem) => void;
  onOpenIconPicker?: (app: SystemAppItem) => void;
}

const CATEGORIES: Array<'All' | 'Pinned' | SystemAppCategory> = [
  'All',
  'Pinned',
  'System',
  'Browsers',
  'Dev & Tools',
  'Productivity',
  'Media',
  'Apps',
];

function formatPlatformLabel(platform: string): string {
  if (platform === 'win32') return 'Windows PC';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return platform || 'Desktop';
}

export function SystemAppsModal({
  open,
  onClose,
  pinnedAppIds = [],
  customIcons = {},
  onTogglePinApp,
  onOpenIconPicker,
}: SystemAppsModalProps) {
  const [apps, setApps] = useState<SystemAppItem[]>([]);
  const [platform, setPlatform] = useState<string>('');
  const [hostname, setHostname] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | 'Pinned' | SystemAppCategory>('All');
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [iconUrls, setIconUrls] = useState<Record<string, string | null>>({});
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const pinnedSet = useMemo(() => new Set(pinnedAppIds), [pinnedAppIds]);

  const loadApps = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setFeedback(null);
    try {
      const electronWin = window as unknown as {
        vsmartDesktop?: {
          isElectron?: boolean;
          listInstalledApps?: (refresh?: boolean) => Promise<SystemAppsResponse>;
        };
      };

      if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.listInstalledApps) {
        const data = await electronWin.vsmartDesktop.listInstalledApps(forceRefresh);
        setApps(data.apps ?? []);
        setPlatform(data.platform ?? '');
        setHostname(data.hostname ?? '');
      } else {
        const res = await fetch(`/api/system/apps${forceRefresh ? '?refresh=1' : ''}`);
        if (!res.ok) throw new Error('सिस्टम के इंस्टॉल्ड ऐप्स लोड नहीं हो पाए।');
        const data = (await res.json()) as SystemAppsResponse;
        setApps(data.apps ?? []);
        setPlatform(data.platform ?? '');
        setHostname(data.hostname ?? '');
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'इंस्टॉल्ड ऐप्स स्कैन नहीं हो पाए।',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadApps(false);
    }
  }, [open, loadApps]);

  useEffect(() => {
    if (!open || apps.length === 0) return;
    const desktop = (
      window as unknown as {
        vsmartDesktop?: {
          isElectron?: boolean;
          getAppIcon?: (appId: string) => Promise<string | null>;
        };
      }
    ).vsmartDesktop;
    if (!desktop?.isElectron || !desktop.getAppIcon) return;

    const batch = apps
      .filter((a) => !(a.id in iconUrls) && !customIcons[a.id])
      .slice(0, 24);
    if (batch.length === 0) return;

    let cancelled = false;
    void (async () => {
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
    })();

    return () => {
      cancelled = true;
    };
  }, [open, apps, iconUrls, customIcons]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleLaunch = async (appItem: SystemAppItem) => {
    setLaunchingId(appItem.id);
    setFeedback(null);
    try {
      const result = await launchSystemAppById(appItem.id, appItem.name);
      setFeedback({
        ok: Boolean(result.ok),
        text: result.message || (result.ok ? `${appItem.name} लॉन्च किया गया।` : `${appItem.name} ओपन नहीं हो पाया।`),
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : `${appItem.name} लॉन्च करने में समस्या आई।`,
      });
    } finally {
      setLaunchingId(null);
    }
  };

  const handlePinToggle = (appItem: SystemAppItem) => {
    if (!onTogglePinApp) return;
    const wasPinned = pinnedSet.has(appItem.id);
    onTogglePinApp(appItem);
    setFeedback({
      ok: true,
      text: wasPinned
        ? `${appItem.name} taskbar से unpin किया गया।`
        : `${appItem.name} taskbar में pin किया गया।`,
    });
  };

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {
      All: apps.length,
      Pinned: apps.filter((a) => pinnedSet.has(a.id)).length,
    };
    for (const a of apps) {
      map[a.category] = (map[a.category] ?? 0) + 1;
    }
    return map;
  }, [apps, pinnedSet]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (selectedCategory === 'Pinned' && !pinnedSet.has(a.id)) return false;
      if (
        selectedCategory !== 'All' &&
        selectedCategory !== 'Pinned' &&
        a.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.source.toLowerCase().includes(q)
      );
    });
  }, [apps, query, selectedCategory, pinnedSet]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Installed System Apps"
      onClick={onClose}
    >
      <div
        className="holo-neon-card w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Theme-Aware Neon Glossy Header */}
        <div className="vsmart-header-bg flex items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6 py-3 sm:py-4 border-b border-[var(--vsmart-line)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="holo-gloss-btn vsmart-btn-primary w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
              <Laptop className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white tracking-tight truncate font-display">
                Installed System Apps
              </h2>
              <p className="text-xs vsmart-text-muted truncate">
                {formatPlatformLabel(platform)}
                {hostname ? ` · ${hostname}` : ''} · {apps.length} apps detected · {pinnedAppIds.length} pinned
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadApps(true)}
              disabled={loading}
              className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Rescan
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Installed Apps"
              className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Category Pills */}
        <div className="px-6 py-3.5 border-b border-[var(--vsmart-line)] space-y-3 bg-[var(--vsmart-surface-soft)]">
          <div className="holo-neon-input relative rounded-2xl transition-all">
            <Search className="w-4 h-4 vsmart-text-accent absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search apps installed on this laptop (e.g. Chrome, Notepad, VS Code, Explorer)..."
              className="w-full pl-10 pr-4 py-2.5 bg-transparent text-sm text-white placeholder:text-slate-400/75 focus:outline-none"
              autoFocus
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => {
              const count = categoryCounts[cat] ?? 0;
              if (cat !== 'All' && cat !== 'Pinned' && count === 0) return null;
              if (cat === 'Pinned' && !onTogglePinApp && count === 0) return null;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'holo-gloss-btn vsmart-chip-active text-white'
                      : 'bg-[var(--vsmart-surface-soft)] border-[var(--vsmart-line)] text-slate-200 hover:border-[var(--vsmart-border)] hover:text-white'
                  }`}
                >
                  {cat === 'Pinned' && <Pin className="w-3 h-3" aria-hidden="true" />}
                  <span>{cat}</span>
                  <span className="text-[11px] opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Status feedback */}
        {feedback && (
          <div
            className={`mx-6 mt-3 px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] ${
              feedback.ok
                ? 'bg-emerald-950/55 border-emerald-400/50 text-emerald-100'
                : 'bg-rose-950/55 border-rose-400/50 text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span className="truncate">{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Apps Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center vsmart-text-accent gap-3">
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-sm">Scanning installed applications on this system...</p>
            </div>
          ) : filteredApps.length === 0 ? (
            <div className="py-16 text-center vsmart-text-muted text-sm">
              {selectedCategory === 'Pinned'
                ? 'अभी कोई app Taskbar में pin नहीं है — किसी भी app पर Pin बटन दबाएं।'
                : `No matching installed apps found for "${query}".`}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredApps.map((appItem) => {
                const isLaunching = launchingId === appItem.id;
                const isPinned = pinnedSet.has(appItem.id);
                const visual = resolveAppTileVisual(
                  appItem,
                  customIcons[appItem.id],
                  iconUrls[appItem.id],
                  failedIcons[appItem.id]
                );
                const isCustomImage = customIcons[appItem.id]?.type === 'image';

                return (
                  <div
                    key={appItem.id}
                    className={`group flex flex-col justify-between gap-2.5 p-3.5 rounded-2xl border transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] ${
                      isPinned
                        ? 'bg-[var(--vsmart-btn-soft-bg)] border-[var(--vsmart-border)] shadow-[0_0_20px_-10px_var(--vsmart-shadow-a)]'
                        : 'bg-[var(--vsmart-surface-soft)] hover:bg-[var(--vsmart-btn-soft-bg)] border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`holo-mac-icon w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${visual.gradientClass}`}
                      >
                        {visual.mode === 'image' && visual.imageSrc ? (
                          <img
                            src={visual.imageSrc}
                            alt=""
                            aria-hidden="true"
                            onError={() => {
                              if (!isCustomImage) {
                                setFailedIcons((prev) => ({ ...prev, [appItem.id]: true }));
                              }
                            }}
                            className="w-6 h-6 object-contain rounded relative z-10"
                          />
                        ) : (
                          <TaskbarCategoryIcon
                            category={appItem.category}
                            appName={appItem.name}
                            presetId={visual.presetId}
                            className="w-4.5 h-4.5"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-white truncate" title={appItem.name}>
                          {appItem.name}
                        </div>
                        <div className="text-[11px] vsmart-text-muted truncate">
                          {appItem.category} · {appItem.source}
                        </div>
                      </div>
                      {onOpenIconPicker && (
                        <button
                          type="button"
                          onClick={() => onOpenIconPicker(appItem)}
                          title={`Change icon for ${appItem.name}`}
                          aria-label={`Change icon for ${appItem.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                        >
                          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      {onTogglePinApp && (
                        <button
                          type="button"
                          onClick={() => handlePinToggle(appItem)}
                          aria-pressed={isPinned}
                          aria-label={
                            isPinned
                              ? `Unpin ${appItem.name} from taskbar`
                              : `Pin ${appItem.name} to taskbar`
                          }
                          title={isPinned ? 'Taskbar से Unpin करें' : 'Taskbar में Pin करें'}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                            isPinned
                              ? 'bg-rose-500/18 hover:bg-rose-500/32 border-rose-300/45 text-rose-100'
                              : 'vsmart-btn-soft'
                          }`}
                        >
                          {isPinned ? (
                            <>
                              <PinOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>Unpin</span>
                            </>
                          ) : (
                            <>
                              <Pin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>Pin to Taskbar</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleLaunch(appItem)}
                        disabled={isLaunching}
                        className={`holo-gloss-btn vsmart-btn-primary inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-white transition-all cursor-pointer shrink-0 disabled:opacity-50 ${
                          onTogglePinApp ? '' : 'w-full'
                        }`}
                      >
                        {isLaunching ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ExternalLink className="w-3.5 h-3.5" />
                        )}
                        Open
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[var(--vsmart-line)] bg-[var(--vsmart-surface-soft)] flex items-center justify-between gap-3 text-[11px] vsmart-text-muted">
          <span className="truncate">
            Click <strong className="vsmart-text-accent">Pin to Taskbar</strong> to dock any app · Right-click dock icons to change icon or unpin.
          </span>
          <span className="vsmart-text-accent shrink-0">Esc to close</span>
        </div>
      </div>
    </div>
  );
}
