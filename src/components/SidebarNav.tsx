import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Camera,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Cpu,
  FolderOpen,
  FolderPlus,
  Globe,
  Home,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ActiveTab } from './TopNav.tsx';

const SIDEBAR_COLLAPSE_STORAGE_KEY = 'vsmart_sidebar_collapsed';

function readInitialCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface SidebarNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  assistantName: string;
  onQuickWebSearch: () => void;
  onQuickScreenshot: () => void;
  onQuickClipboard?: () => void;
  gmailConnected?: boolean;
  gmailUserEmail?: string | null;
  userDisplayName?: string | null;
}

const PRIMARY_NAV: Array<{
  id: ActiveTab;
  label: string;
  icon: typeof Home;
  iconColor: string;
  iconPod: string;
  dotColor: string;
}> = [
  {
    id: 'console',
    label: 'Home',
    icon: Home,
    iconColor: 'text-[var(--vsmart-accent)]',
    iconPod: 'bg-[var(--vsmart-accent)]/12 border-[var(--vsmart-accent)]/30',
    dotColor: 'bg-[var(--vsmart-accent)]',
  },
  {
    id: 'studio',
    label: 'Code Studio',
    icon: Code2,
    iconColor: 'text-sky-300',
    iconPod: 'bg-sky-500/12 border-sky-400/25',
    dotColor: 'bg-sky-400',
  },
  {
    id: 'gmail',
    label: 'Gmail',
    icon: Mail,
    iconColor: 'text-rose-300',
    iconPod: 'bg-rose-500/12 border-rose-400/25',
    dotColor: 'bg-rose-400',
  },
  {
    id: 'automation',
    label: 'Automation',
    icon: Cpu,
    iconColor: 'text-amber-300',
    iconPod: 'bg-amber-500/12 border-amber-400/25',
    dotColor: 'bg-amber-400',
  },
  {
    id: 'memory',
    label: 'Memory',
    icon: Briefcase,
    iconColor: 'text-violet-300',
    iconPod: 'bg-violet-500/12 border-violet-400/25',
    dotColor: 'bg-violet-400',
  },
  {
    id: 'guide',
    label: 'User Guide',
    icon: BookOpen,
    iconColor: 'text-emerald-300',
    iconPod: 'bg-emerald-500/12 border-emerald-400/25',
    dotColor: 'bg-emerald-400',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    iconColor: 'text-cyan-200',
    iconPod: 'bg-cyan-500/12 border-cyan-400/25',
    dotColor: 'bg-cyan-300',
  },
];

export function SidebarNav({
  activeTab,
  onSelectTab,
  assistantName,
  onQuickWebSearch,
  onQuickScreenshot,
  onQuickClipboard,
  gmailConnected = false,
  gmailUserEmail = null,
  userDisplayName = null,
}: SidebarNavProps) {
  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [folders, setFolders] = useState<Array<{ id: string; absPath: string; label: string }>>([]);
  const [addingFolder, setAddingFolder] = useState(false);

  // Load trusted folders on mount
  useEffect(() => {
    fetch('/api/workspace/folders')
      .then((r) => r.json())
      .then((d: { folders?: Array<{ id: string; absPath: string; label: string }> }) => {
        if (Array.isArray(d.folders)) setFolders(d.folders);
      })
      .catch(() => {});
  }, []);

  const handleOpenFolder = useCallback(async () => {
    setAddingFolder(true);
    try {
      const desktop = (window as unknown as { vsmartDesktop?: { pickFolder?: () => Promise<{ ok: boolean; folderPath?: string }> } }).vsmartDesktop;
      let folderPath: string | undefined;

      if (desktop?.pickFolder) {
        // Electron — native folder picker
        const result = await desktop.pickFolder();
        if (!result.ok || !result.folderPath) return;
        folderPath = result.folderPath;
      } else {
        // Web fallback — prompt
        folderPath = window.prompt('Folder ka full path enter karein (e.g. C:\\Users\\DELL\\my-project):') ?? undefined;
        if (!folderPath?.trim()) return;
      }

      const res = await fetch('/api/workspace/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ absPath: folderPath }),
      });
      const data = (await res.json()) as { ok?: boolean; folder?: { id: string; absPath: string; label: string }; error?: string };
      if (data.ok && data.folder) {
        setFolders((prev) => {
          const exists = prev.some((f) => f.id === data.folder!.id);
          return exists ? prev : [...prev, data.folder!];
        });
      } else if (data.error) {
        window.alert(data.error);
      }
    } catch {
      // Ignore
    } finally {
      setAddingFolder(false);
    }
  }, []);

  const handleRemoveFolder = useCallback(async (id: string) => {
    await fetch(`/api/workspace/folders/${id}`, { method: 'DELETE' });
    setFolders((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  const displayName =
    (userDisplayName && userDisplayName.trim()) ||
    (gmailUserEmail ? gmailUserEmail.split('@')[0] : '') ||
    `${assistantName} User`;
  const avatarInitial = displayName.trim().charAt(0).toUpperCase();

  const quickTiles = [
    {
      id: 'web',
      label: 'Web Search',
      shortLabel: 'Search',
      icon: Globe,
      iconClass: 'text-cyan-300',
      podClass: 'bg-cyan-500/14 border-cyan-400/30',
      hoverBorder: 'hover:border-cyan-400/55',
      onClick: onQuickWebSearch,
      active: false,
    },
    {
      id: 'shot',
      label: 'Take Screenshot',
      shortLabel: 'Capture',
      icon: Camera,
      iconClass: 'text-fuchsia-300',
      podClass: 'bg-fuchsia-500/14 border-fuchsia-400/30',
      hoverBorder: 'hover:border-fuchsia-400/55',
      onClick: onQuickScreenshot,
      active: false,
    },
  ];

  return (
    <aside
      data-collapsed={collapsed ? 'true' : 'false'}
      data-testid="left-sidebar-nav"
      className={`vsmart-sidebar-bg hidden lg:flex flex-col h-full min-h-0 self-stretch shrink-0 border-r border-[var(--vsmart-line)]/85 select-none relative overflow-hidden transition-[width] duration-200 ease-out ${
        collapsed ? 'w-[70px] px-2 items-center' : 'w-[220px] xl:w-[236px] px-3'
      }`}
    >
      {/* Top inner specular rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />
      {/* Theme-matched right edge glow rail */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-4 right-0 w-px bg-gradient-to-b from-transparent via-[var(--vsmart-accent)]/50 to-transparent"
      />
      {/* Subtle ambient depth glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full bg-[var(--vsmart-accent)]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -right-14 w-52 h-52 rounded-full bg-[var(--vsmart-accent-3)]/12 blur-3xl"
      />

      {/* TOP: Refined Brand Header + Collapse Control */}
      <div
        className={`relative z-10 shrink-0 pt-3.5 pb-3 border-b border-[var(--vsmart-line)]/60 flex items-center ${
          collapsed ? 'flex-col gap-2.5 w-full' : 'justify-between gap-2 w-full'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectTab('console')}
          title={collapsed ? 'VSmart AI — Home' : undefined}
          aria-label="VSmart AI Home"
          className={`flex items-center rounded-xl text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
            collapsed ? 'justify-center p-0.5' : 'gap-2.5 px-0.5 py-0.5 min-w-0 flex-1'
          }`}
        >
          <div className="relative shrink-0 w-9 h-9 flex items-center justify-center rounded-xl bg-gradient-to-br from-[var(--vsmart-accent)]/20 via-white/[0.05] to-transparent border border-[var(--vsmart-border)]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_0_18px_-8px_var(--vsmart-shadow-a)]">
            <img
              src="/assets/aistudio/favicon_b8874ef5.png"
              alt="VSmart AI Logo"
              className="w-6.5 h-6.5 object-contain drop-shadow-[0_0_10px_var(--vsmart-shadow-a)] group-hover:scale-105 transition-transform"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[17px] font-extrabold leading-none tracking-tight font-display flex items-center gap-1">
                <span className="text-white">VSmart</span>
                <span className="bg-gradient-to-r from-[var(--vsmart-accent)] to-amber-300 bg-clip-text text-transparent">
                  AI
                </span>
              </div>
              <div className="text-[10px] tracking-[0.04em] vsmart-text-muted/90 mt-1 truncate">
                Desktop Assistant
              </div>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Sidebar खोलें' : 'Sidebar छोटा करें'}
          className="w-7 h-7 rounded-lg bg-white/[0.03] border border-[var(--vsmart-line)]/80 hover:border-[var(--vsmart-border)]/75 hover:bg-[var(--vsmart-accent)]/12 text-slate-400 hover:text-white flex items-center justify-center shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        >
          {collapsed ? (
            <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* MIDDLE: Scrollable Workspace Navigation + 2-Col Quick Tools */}
      <div
        className={`relative z-10 flex-1 min-h-0 overflow-y-auto py-3.5 flex flex-col gap-4 ${
          collapsed ? 'items-center w-full' : 'w-full'
        }`}
      >
        {/* Primary Navigation Links */}
        <div className={collapsed ? 'w-full flex flex-col items-center' : 'w-full'}>
          {!collapsed && (
            <div className="flex items-center gap-2 px-1.5 mb-2">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[var(--vsmart-accent)] shadow-[0_0_6px_var(--vsmart-accent)] shrink-0"
              />
              <p className="text-[9.5px] font-bold uppercase tracking-[0.16em] vsmart-text-muted/85 shrink-0">
                Workspace
              </p>
              <span className="h-px flex-1 bg-gradient-to-r from-[var(--vsmart-line)] to-transparent" />
            </div>
          )}
          <nav
            className={`flex flex-col gap-1 ${collapsed ? 'items-center w-full' : 'w-full'}`}
            aria-label="Primary sidebar navigation"
          >
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const isGmailLive = item.id === 'gmail' && gmailConnected;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={item.label}
                  title={collapsed ? item.label : undefined}
                  className={`group relative flex items-center rounded-xl text-[12.5px] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
                    collapsed ? 'w-11 h-11 justify-center p-0' : 'w-full gap-2.5 px-2 py-1.5'
                  } ${
                    isActive
                      ? 'font-semibold text-white bg-gradient-to-r from-[var(--vsmart-accent)]/22 via-[var(--vsmart-accent-2)]/10 to-white/[0.02] border border-[var(--vsmart-border)]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_8px_22px_-12px_var(--vsmart-shadow-a)]'
                      : isGmailLive && collapsed
                        ? 'font-medium text-emerald-300 bg-emerald-500/12 border border-emerald-400/40 hover:border-emerald-300/75'
                        : 'font-medium text-slate-300/90 hover:text-white bg-transparent hover:bg-white/[0.05] border border-transparent hover:border-white/[0.09]'
                  }`}
                >
                  {/* Razor-sharp glowing left edge rail on active tab */}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-gradient-to-b from-[var(--vsmart-accent)] to-[var(--vsmart-accent-3)] shadow-[0_0_12px_var(--vsmart-accent)]"
                    />
                  )}
                  <span
                    className={`w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 border transition-all duration-150 ${
                      isActive
                        ? 'bg-gradient-to-br from-[var(--vsmart-accent)]/30 to-[var(--vsmart-accent-3)]/20 border-[var(--vsmart-border)]/75 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_0_14px_-4px_var(--vsmart-accent)]'
                        : collapsed
                          ? `${item.iconPod} ${item.iconColor} group-hover:scale-105`
                          : `${item.iconPod} ${item.iconColor} opacity-90 group-hover:opacity-100 group-hover:scale-105`
                    }`}
                  >
                    <Icon className="w-[14.5px] h-[14.5px]" aria-hidden="true" />
                  </span>
                  {!collapsed && (
                    <span className="truncate flex-1 text-left tracking-[0.01em]">{item.label}</span>
                  )}
                  {!collapsed && isGmailLive && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[9.5px] font-semibold text-emerald-300 shrink-0"
                      title={gmailUserEmail ? `Connected: ${gmailUserEmail}` : 'Gmail Connected'}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                      On
                    </span>
                  )}
                  {!collapsed && isActive && !isGmailLive && (
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${item.dotColor} shadow-[0_0_8px_var(--vsmart-accent)] shrink-0 mr-0.5`}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quick Tools Section — Distinctive Color-Coded 2-Col Glass Grid */}
        <div className={collapsed ? 'w-full flex flex-col items-center pt-1' : 'w-full pt-0.5'}>
          {collapsed ? (
            <div className="h-px w-8 vsmart-divider-h mb-3" />
          ) : (
            <div className="flex items-center gap-2 px-1.5 mb-2">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[var(--vsmart-accent-3)] shadow-[0_0_6px_var(--vsmart-accent-3)] shrink-0"
              />
              <h2 className="text-[9.5px] font-bold uppercase tracking-[0.16em] vsmart-text-muted/85 shrink-0">
                Quick Tools
              </h2>
              <span className="h-px flex-1 bg-gradient-to-r from-[var(--vsmart-line)] to-transparent" />
            </div>
          )}

          <div
            className={
              collapsed
                ? 'flex flex-col items-center gap-1.5 w-full'
                : 'grid grid-cols-2 gap-1.5 w-full'
            }
          >
            {quickTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  aria-label={tile.label}
                  title={tile.label}
                  className={`group flex border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
                    collapsed
                      ? 'w-10 h-10 rounded-xl items-center justify-center p-0'
                      : 'flex-col items-start gap-2 px-2.5 py-2.5 rounded-[12px_16px_12px_16px] text-left'
                  } ${
                    tile.active
                      ? 'bg-gradient-to-br from-[var(--vsmart-accent)]/28 to-[var(--vsmart-accent-3)]/18 border-[var(--vsmart-border)]/85 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_0_18px_-8px_var(--vsmart-accent)]'
                      : `bg-white/[0.03] hover:bg-white/[0.065] border-white/[0.08] ${tile.hoverBorder} text-slate-200 hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:-translate-y-0.5`
                  }`}
                >
                  <span
                    className={`rounded-[9px] flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105 ${
                      collapsed ? 'w-7 h-7' : 'w-7 h-7'
                    } ${tile.podClass}`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${tile.iconClass}`} aria-hidden="true" />
                  </span>
                  {!collapsed && (
                    <span className="text-[11px] font-semibold leading-tight truncate w-full tracking-[0.005em]">
                      {tile.shortLabel}
                    </span>
                  )}
                </button>
              );
            })}

            {onQuickClipboard && (
              <button
                type="button"
                onClick={onQuickClipboard}
                aria-label="Clipboard AI"
                title="Clipboard AI"
                className={`group flex items-center border bg-white/[0.03] hover:bg-white/[0.065] border-white/[0.08] hover:border-amber-400/50 text-slate-200 hover:text-white transition-all duration-150 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
                  collapsed
                    ? 'w-10 h-10 rounded-xl justify-center p-0'
                    : 'col-span-2 gap-2.5 px-2.5 py-2 rounded-[12px_16px_12px_16px]'
                }`}
              >
                <span className="w-7 h-7 rounded-[9px] bg-amber-500/14 border border-amber-400/30 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <ClipboardCheck
                    className="w-3.5 h-3.5 text-amber-300"
                    aria-hidden="true"
                  />
                </span>
                {!collapsed && (
                  <>
                    <span className="text-[11px] font-semibold truncate flex-1 text-left">
                      Clipboard AI
                    </span>
                    <ChevronRight
                      className="w-3 h-3 text-slate-500 group-hover:text-amber-300 group-hover:translate-x-0.5 transition-all shrink-0"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Open Folder Section */}
        <div className={collapsed ? 'w-full flex flex-col items-center pt-1' : 'w-full pt-2'}>
          {!collapsed && (
            <div className="flex items-center gap-2 px-1.5 mb-2">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#4ade80] shrink-0" />
              <h2 className="text-[9.5px] font-bold uppercase tracking-[0.16em] vsmart-text-muted/85 shrink-0">
                Open Folders
              </h2>
              <span className="h-px flex-1 bg-gradient-to-r from-[var(--vsmart-line)] to-transparent" />
            </div>
          )}

          {/* Trusted folder list */}
          {!collapsed && folders.length > 0 && (
            <div className="space-y-1 mb-1.5 w-full">
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] group"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-[11px] text-slate-200 truncate flex-1" title={folder.absPath}>
                    {folder.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveFolder(folder.id)}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-slate-500 hover:text-rose-400 transition cursor-pointer"
                    aria-label={`Remove ${folder.label}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add folder button */}
          <button
            type="button"
            onClick={() => void handleOpenFolder()}
            disabled={addingFolder}
            aria-label="Open project folder"
            title="Open Project Folder"
            className={`group flex items-center border bg-emerald-500/[0.06] hover:bg-emerald-500/[0.12] border-emerald-500/20 hover:border-emerald-400/50 text-slate-200 hover:text-white transition-all duration-150 cursor-pointer disabled:opacity-50 ${
              collapsed
                ? 'w-10 h-10 rounded-xl justify-center p-0'
                : 'w-full gap-2.5 px-2.5 py-2 rounded-xl'
            }`}
          >
            <span className="w-7 h-7 rounded-lg bg-emerald-500/14 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <FolderPlus className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
            </span>
            {!collapsed && (
              <span className="text-[11px] font-semibold truncate flex-1 text-left">
                {addingFolder ? 'Opening...' : 'Open Project Folder'}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* BOTTOM: Clean Pinned Profile Card */}
      <div
        className={`relative z-10 mt-auto shrink-0 pt-2.5 pb-3.5 flex flex-col ${
          collapsed ? 'items-center gap-2 w-full border-t border-[var(--vsmart-line)]/65' : 'w-full'
        }`}
      >
        {collapsed ? (
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            aria-label="Assistant profile and settings"
            title={`${displayName} · Settings`}
            className="w-10 h-10 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] flex items-center justify-center transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
          >
            <span className="w-7 h-7 rounded-full vsmart-btn-primary flex items-center justify-center text-[11px] font-bold text-white">
              {avatarInitial || <User className="w-3.5 h-3.5" aria-hidden="true" />}
            </span>
          </button>
        ) : (
          <div className="rounded-2xl bg-white/[0.03] border border-[var(--vsmart-line)]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_-18px_rgba(0,0,0,0.85)] overflow-hidden">
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              aria-label="Assistant profile and settings"
              title="Assistant profile & settings"
              className="group w-full flex items-center gap-2.5 px-2.5 py-2.5 text-left hover:bg-white/[0.04] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/40"
            >
              <span className="relative w-8 h-8 rounded-full vsmart-btn-primary flex items-center justify-center shrink-0 text-[12px] font-bold text-white shadow-[0_0_14px_-4px_var(--vsmart-accent)]">
                {avatarInitial || <User className="w-4 h-4" aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-semibold text-white truncate leading-tight">
                  {displayName}
                </div>
                <div className="text-[10px] vsmart-text-muted truncate mt-0.5">
                  {gmailConnected ? 'Gmail Linked' : `${assistantName} Workspace`}
                </div>
              </div>
              <ChevronRight
                className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-200 group-hover:translate-x-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
