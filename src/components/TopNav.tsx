import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Brain,
  Check,
  ChevronDown,
  Code2,
  Cpu,
  Home,
  Leaf,
  Mail,
  Mic,
  MicOff,
  Palette,
  PanelTop,
  Play,
  Search,
  Settings,
  ShieldBan,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import type { AssistantStatus } from '../../shared/types.ts';
import type { BuiltInHologramStyle } from './HologramAvatar.tsx';
import type { StoredCustomGlbMeta } from '../services/glbStorageService.ts';
import {
  UI_THEME_OPTIONS,
  getUiThemeOption,
  type VsmartUiTheme,
} from '../services/uiTheme.ts';

export type ActiveTab = 'console' | 'studio' | 'gmail' | 'automation' | 'memory' | 'guide' | 'settings';

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  status: AssistantStatus;
  voiceActive: boolean;
  privacyMuted: boolean;
  onToggleVoice: () => void;
  onToggleMute?: () => void;
  micPermissionState?: 'prompt' | 'granted' | 'denied' | 'unsupported';
  onAllowMicPermission?: () => void;
  onBlockMicPermission?: () => void;
  audioRms?: number;
  hasLeftSidebar?: boolean;
  miniBarOpen?: boolean;
  onToggleMiniBar?: () => void;
  onOpenCommandPalette?: () => void;
  uiTheme?: VsmartUiTheme;
  onChangeUiTheme?: (theme: VsmartUiTheme) => void;
  // Hologram & custom .GLB library dropdown controls
  builtInHologramStyle?: BuiltInHologramStyle;
  onSelectBuiltInHologram?: (style: BuiltInHologramStyle) => void;
  customGlbList?: StoredCustomGlbMeta[];
  activeCustomGlbId?: string | null;
  onSelectCustomGlb?: (id: string) => void;
  onUploadCustomGlb?: (file: File) => void;
  onDeleteCustomGlb?: (id: string) => void;
  customGlbClipNames?: string[];
  activeClipIndex?: number;
  onSelectClipIndex?: (idx: number) => void;
  calmMode?: boolean;
  onToggleCalmMode?: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: typeof Home }> = [
  { id: 'console', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'automation', label: 'Automation', shortLabel: 'Automate', icon: Zap },
  { id: 'memory', label: 'Memory', shortLabel: 'Memory', icon: Brain },
  { id: 'guide', label: 'Guide', shortLabel: 'Guide', icon: BookOpen },
  { id: 'studio', label: 'Code Studio', shortLabel: 'Code', icon: Code2 },
  { id: 'gmail', label: 'Gmail', shortLabel: 'Gmail', icon: Mail },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const ACTIVE_TAB_META: Record<ActiveTab, string> = {
  console: 'Command Deck',
  studio: 'Code Studio',
  gmail: 'Inbox & Drafts',
  automation: 'Routines & Flows',
  memory: 'Knowledge Vault',
  guide: 'Quick Guide',
  settings: 'System Settings',
};

const BUILT_IN_HOLOGRAM_OPTIONS: Array<{
  id: BuiltInHologramStyle;
  label: string;
  desc: string;
}> = [
  { id: 'neon_orb', label: 'Neon Orb', desc: 'Volumetric core sphere' },
  { id: 'jarvis_core', label: 'JARVIS Core', desc: 'Neural energy matrix' },
];

const SINGLE_THEMES = UI_THEME_OPTIONS.filter((t) => t.category === 'single');
const GRADIENT_THEMES = UI_THEME_OPTIONS.filter((t) => t.category === 'gradient');

const EQ_HEIGHTS = [0.32, 0.76, 0.48, 1.0, 0.64, 0.88, 0.38];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderBuiltInIcon(style: BuiltInHologramStyle) {
  switch (style) {
    case 'neon_orb':
      return (
        <img
          src="/assets/aistudio/favicon_b8874ef5.png"
          alt=""
          className="w-3.5 h-3.5 object-contain shrink-0"
          aria-hidden="true"
        />
      );
    case 'jarvis_core':
      return <Cpu className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />;
  }
}

export function TopNav({
  activeTab,
  onSelectTab,
  status,
  voiceActive,
  privacyMuted,
  onToggleVoice,
  onToggleMute,
  micPermissionState = 'prompt',
  onAllowMicPermission,
  onBlockMicPermission,
  audioRms = 0,
  hasLeftSidebar = false,
  miniBarOpen = false,
  onToggleMiniBar,
  onOpenCommandPalette,
  uiTheme = 'cyber_cyan',
  onChangeUiTheme,
  builtInHologramStyle = 'neon_orb',
  onSelectBuiltInHologram,
  customGlbList = [],
  activeCustomGlbId = null,
  onSelectCustomGlb,
  onUploadCustomGlb,
  onDeleteCustomGlb,
  customGlbClipNames = [],
  activeClipIndex = 0,
  onSelectClipIndex,
  calmMode = false,
  onToggleCalmMode,
}: TopNavProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [holoMenuOpen, setHoloMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [micMenuOpen, setMicMenuOpen] = useState(false);
  const holoDropdownRef = useRef<HTMLDivElement | null>(null);
  const themeDropdownRef = useRef<HTMLDivElement | null>(null);
  const micDropdownRef = useRef<HTMLDivElement | null>(null);
  const glbFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!holoMenuOpen && !themeMenuOpen && !micMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (holoMenuOpen && holoDropdownRef.current && !holoDropdownRef.current.contains(target)) {
        setHoloMenuOpen(false);
      }
      if (themeMenuOpen && themeDropdownRef.current && !themeDropdownRef.current.contains(target)) {
        setThemeMenuOpen(false);
      }
      if (micMenuOpen && micDropdownRef.current && !micDropdownRef.current.contains(target)) {
        setMicMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHoloMenuOpen(false);
        setThemeMenuOpen(false);
        setMicMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [holoMenuOpen, themeMenuOpen, micMenuOpen]);

  const isVadListening =
    voiceActive && !privacyMuted && (status === 'listening' || status === 'wake_armed');
  const isSpeaking = status === 'speaking';
  const liveLevel = isVadListening
    ? Math.min(1, Math.max(0.35, audioRms * 5.5))
    : isSpeaking
      ? 0.78
      : 0.28;

  const topStatusLabel = privacyMuted
    ? 'Muted'
    : status === 'listening'
      ? 'Listening'
      : status === 'speaking'
        ? 'Speaking'
        : 'Online';
  const topStatusTextClass = privacyMuted
    ? 'text-rose-300'
    : status === 'listening' || status === 'speaking'
      ? 'text-[var(--vsmart-accent)]'
      : 'text-emerald-300';
  const topStatusDotClass = privacyMuted
    ? 'bg-rose-400'
    : status === 'listening' || status === 'speaking'
      ? 'bg-[var(--vsmart-accent)] shadow-[0_0_8px_var(--vsmart-accent)]'
      : 'bg-emerald-400';

  const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateString = now.toLocaleDateString([], { month: 'short', day: 'numeric' });

  const activeCustomEntry = activeCustomGlbId
    ? customGlbList.find((item) => item.id === activeCustomGlbId) ?? null
    : null;
  const activeBuiltInEntry =
    BUILT_IN_HOLOGRAM_OPTIONS.find((item) => item.id === builtInHologramStyle) ?? BUILT_IN_HOLOGRAM_OPTIONS[0];
  const triggerLabel = activeCustomEntry
    ? activeCustomEntry.fileName.replace(/\.(glb|gltf)$/i, '')
    : activeBuiltInEntry.label;

  const activeThemeEntry = getUiThemeOption(uiTheme);

  const renderThemeRow = (opt: (typeof UI_THEME_OPTIONS)[number]) => {
    const isActive = uiTheme === opt.id;
    return (
      <button
        key={opt.id}
        type="button"
        role="option"
        aria-selected={isActive}
        onClick={() => {
          onChangeUiTheme?.(opt.id);
          setThemeMenuOpen(false);
        }}
        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl text-left border transition-all cursor-pointer ${
          isActive
            ? 'bg-white/12 border-[var(--vsmart-border)]/70 text-white shadow-[0_0_16px_-8px_var(--vsmart-shadow-a)]'
            : 'border-transparent text-slate-200 hover:bg-white/8 hover:text-white'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className={`w-6 h-6 rounded-lg shrink-0 border border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] ${opt.swatchClass}`}
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold leading-tight truncate">{opt.label}</div>
            <div className="text-[10px] text-slate-400 leading-tight truncate">{opt.subtitle}</div>
          </div>
        </div>
        {isActive && (
          <Check className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
        )}
      </button>
    );
  };

  return (
    <header className="vsmart-header-bg relative flex flex-col lg:flex-row lg:flex-nowrap items-stretch lg:items-center justify-between gap-2 lg:gap-2.5 mx-2 sm:mx-3.5 mt-2 mb-0.5 px-2.5 sm:px-4 py-2 lg:py-0 min-h-[54px] lg:h-[54px] rounded-[22px] lg:rounded-full backdrop-blur-xl shrink-0 z-30">
      {/* Subtle bottom hairline rail tucked inside curved capsule edges */}
      <div
        aria-hidden="true"
        className="vsmart-rail-bottom pointer-events-none absolute inset-x-12 bottom-0 h-px opacity-65"
      />

      {/* Zone 1: Mobile Brand Header + Online Pill + Settings Gear + Segmented Pill Nav Strip */}
      <div className={`flex flex-col gap-2 min-w-0 w-full lg:w-auto ${hasLeftSidebar ? 'lg:hidden' : 'lg:flex-row lg:items-center'}`}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onSelectTab('console')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-xl"
          >
            <span className="vsmart-logo-halo w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/favicon_b8874ef5.png"
                alt="VSmart AI Logo"
                className="w-6 h-6 sm:w-6.5 sm:h-6.5 object-contain drop-shadow-[0_0_12px_var(--vsmart-shadow-a)]"
              />
            </span>
            <span className="flex flex-col items-start text-left">
              <span className="text-[17px] sm:text-[18px] leading-none font-extrabold tracking-tight font-display">
                <span className="text-white">VSmart</span>{' '}
                <span className="vsmart-wordmark-gradient">AI</span>
              </span>
              <span className="text-[9.5px] sm:text-[10px] tracking-[0.03em] vsmart-text-muted/85 mt-1 leading-none">
                Smarter · Faster · More Powerful
              </span>
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-line)] text-[11px] font-semibold whitespace-nowrap">
              <span
                className={`w-1.5 h-1.5 rounded-full ${topStatusDotClass}`}
                aria-hidden="true"
              />
              <span className={topStatusTextClass}>{topStatusLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              aria-label="Open settings"
              title="Settings"
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'holo-gloss-btn vsmart-chip-active text-white'
                  : 'bg-[var(--vsmart-surface-soft)] border-[var(--vsmart-line)] text-slate-200 hover:text-white hover:border-[var(--vsmart-border)]'
              }`}
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <nav
          className="vsmart-pill-strip flex items-center gap-1 p-1 rounded-full overflow-x-auto taskbar-scroll"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.filter((item) => item.id !== 'settings').map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-[11.5px] font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'holo-gloss-btn vsmart-chip-active text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.07]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Zone 2: Desktop Active Section + Quick Command Bar */}
      <div
        className={`${
          hasLeftSidebar ? 'hidden lg:flex' : 'hidden xl:flex'
        } items-center gap-2.5 min-w-0 select-none`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {!hasLeftSidebar && (
            <>
              <span className="text-[16px] font-extrabold tracking-tight font-display shrink-0">
                <span className="text-white">VSmart</span>{' '}
                <span className="vsmart-wordmark-gradient">AI</span>
              </span>
              <span className="h-4 w-px bg-[var(--vsmart-line)] shrink-0 hidden xl:block" aria-hidden="true" />
            </>
          )}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-[var(--vsmart-border)]/65 text-[11px] font-semibold text-[var(--vsmart-accent-text)] truncate tracking-[0.02em]">
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[var(--vsmart-accent)] shadow-[0_0_8px_var(--vsmart-accent)] shrink-0"
            />
            {ACTIVE_TAB_META[activeTab]}
          </span>
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Quick Commands (Ctrl+K)"
              className="hidden 2xl:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] text-[11px] text-slate-300 hover:text-white transition-all cursor-pointer shrink-0"
            >
              <Search className="w-3 h-3 text-[var(--vsmart-accent)]" aria-hidden="true" />
              <span>Quick Command…</span>
              <kbd className="px-1.5 py-0.5 rounded bg-black/35 border border-white/15 font-mono text-[9.5px] text-slate-300">
                Ctrl K
              </kbd>
            </button>
          )}
        </div>
      </div>

      {/* Zone 3: Unified Command Control Dock */}
      <div className="flex flex-nowrap items-center justify-between lg:justify-end gap-1.5 xl:gap-2 w-full lg:w-auto shrink-0">
        {/* Segmented Control Cluster: 3D Model Dropdown + Theme Color Dropdown + Mini Bar */}
        <div className="flex items-center gap-0.5 p-1 rounded-full bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-line)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_16px_-8px_rgba(0,0,0,0.65)]">
          {/* Hologram Model & Uploaded .GLB Library Dropdown */}
          {(onSelectBuiltInHologram || onUploadCustomGlb) && (
            <div ref={holoDropdownRef} className="relative shrink-0">
              <input
                ref={glbFileInputRef}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file && onUploadCustomGlb) {
                    onUploadCustomGlb(file);
                    setHoloMenuOpen(false);
                  }
                }}
              />
              <button
                type="button"
                data-testid="topbar-hologram-dropdown"
                aria-haspopup="listbox"
                aria-expanded={holoMenuOpen}
                aria-label="Select 3D Model or uploaded GLB model"
                onClick={() => {
                  setThemeMenuOpen(false);
                  setMicMenuOpen(false);
                  setHoloMenuOpen((open) => !open);
                }}
                title="Switch 3D core model or upload/manage saved .GLB models"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 max-w-[126px] xl:max-w-[148px] ${
                  holoMenuOpen
                    ? 'holo-gloss-btn vsmart-chip-active text-white'
                    : 'text-slate-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                {activeCustomEntry ? (
                  <Box className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
                ) : (
                  renderBuiltInIcon(builtInHologramStyle)
                )}
                <span className="truncate">{triggerLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-300 shrink-0 transition-transform duration-150 ${
                    holoMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {holoMenuOpen && (
                <div
                  role="listbox"
                  aria-label="3D Hologram models"
                  className="vsmart-popover absolute right-0 top-[calc(100%+10px)] w-64 max-w-[calc(100vw-1rem)] rounded-2xl overflow-hidden z-50"
                >
                  <div className="p-2">
                    <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Core Models
                    </p>
                    <div className="space-y-0.5">
                      {BUILT_IN_HOLOGRAM_OPTIONS.map((opt) => {
                        const isActive = !activeCustomEntry && builtInHologramStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onClick={() => {
                              onSelectBuiltInHologram?.(opt.id);
                              setHoloMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer ${
                              isActive
                                ? 'bg-white/12 border border-[var(--vsmart-border)]/60 text-white'
                                : 'border border-transparent text-slate-200 hover:bg-white/8 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {renderBuiltInIcon(opt.id)}
                              <div className="min-w-0">
                                <div className="text-xs font-semibold leading-tight truncate">{opt.label}</div>
                                <div className="text-[10px] text-slate-400 leading-tight truncate">{opt.desc}</div>
                              </div>
                            </div>
                            {isActive && (
                              <Check className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Saved Uploaded .GLB Library */}
                  <div className="border-t border-[var(--vsmart-line)] p-2">
                    <div className="flex items-center justify-between px-2 pb-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Uploaded .GLB Models
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{customGlbList.length}</span>
                    </div>

                    {customGlbList.length === 0 ? (
                      <p className="px-2 py-2 text-[11px] text-slate-400/90 italic">
                        No saved .glb models yet
                      </p>
                    ) : (
                      <div className="max-h-40 overflow-y-auto space-y-0.5 pr-0.5">
                        {customGlbList.map((item) => {
                          const isActive = activeCustomGlbId === item.id;
                          const cleanName = item.fileName.replace(/\.(glb|gltf)$/i, '');
                          return (
                            <div
                              key={item.id}
                              className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl border transition-all ${
                                isActive
                                  ? 'bg-white/12 border-[var(--vsmart-border)]/60 text-white'
                                  : 'border-transparent text-slate-200 hover:bg-white/8'
                              }`}
                            >
                              <button
                                type="button"
                                role="option"
                                aria-selected={isActive}
                                onClick={() => {
                                  onSelectCustomGlb?.(item.id);
                                  setHoloMenuOpen(false);
                                }}
                                className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
                              >
                                <Box className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
                                <div className="min-w-0">
                                  <div className="text-xs font-medium truncate">{cleanName}</div>
                                  <div className="text-[10px] text-slate-400 leading-tight">
                                    {formatFileSize(item.sizeBytes)}
                                  </div>
                                </div>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                {isActive && (
                                  <Check className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
                                )}
                                {onDeleteCustomGlb && (
                                  <button
                                    type="button"
                                    aria-label={`Delete ${item.fileName}`}
                                    title={`Remove ${item.fileName}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteCustomGlb(item.id);
                                    }}
                                    className="p-1 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Animation Clip Selector (shown when active .GLB has multiple animations) */}
                  {activeCustomEntry && customGlbClipNames.length > 1 && onSelectClipIndex && (
                    <div className="border-t border-[var(--vsmart-line)] p-2">
                      <label
                        htmlFor="glb-animation-clip-select"
                        className="block px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                      >
                        Animation Clip
                      </label>
                      <select
                        id="glb-animation-clip-select"
                        aria-label="Select 3D animation clip"
                        value={activeClipIndex}
                        onChange={(e) => onSelectClipIndex(Number(e.target.value))}
                        className="vsmart-input w-full px-2.5 py-1.5 rounded-xl text-xs cursor-pointer"
                      >
                        {customGlbClipNames.map((name, idx) => (
                          <option key={`${name}-${idx}`} value={idx}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Low-GPU / Calm Mode Toggle */}
                  {onToggleCalmMode && (
                    <div className="border-t border-[var(--vsmart-line)] p-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={calmMode}
                        aria-label="Toggle Low-GPU Calm Mode"
                        data-testid="topbar-calm-mode-toggle"
                        onClick={onToggleCalmMode}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                          calmMode
                            ? 'bg-emerald-500/14 border-emerald-400/45 text-white'
                            : 'border-transparent text-slate-200 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
                              calmMode
                                ? 'bg-emerald-500/22 border-emerald-400/45 text-emerald-300'
                                : 'bg-white/[0.05] border-white/10 text-slate-300'
                            }`}
                          >
                            <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold leading-tight truncate">
                              Calm Mode (Low-GPU)
                            </div>
                            <div className="text-[10px] text-slate-400 leading-tight truncate">
                              Soft motion · lighter GPU
                            </div>
                          </div>
                        </div>
                        <span
                          aria-hidden="true"
                          className={`relative w-8 h-4.5 rounded-full border shrink-0 transition-colors ${
                            calmMode
                              ? 'bg-emerald-500/70 border-emerald-300/70'
                              : 'bg-white/10 border-white/20'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all ${
                              calmMode ? 'left-[17px]' : 'left-0.5'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Upload New .GLB Action */}
                  {onUploadCustomGlb && (
                    <div className="border-t border-[var(--vsmart-line)] p-2 bg-white/[0.02]">
                      <button
                        type="button"
                        onClick={() => glbFileInputRef.current?.click()}
                        className="holo-gloss-btn vsmart-btn-primary w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Upload .GLB / .GLTF</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Theme Color Dropdown with Named Single & Gradient Combinations */}
          {onChangeUiTheme && (
            <>
              <span className="hidden sm:block h-4 w-px bg-[var(--vsmart-line)]/80 mx-0.5 shrink-0" aria-hidden="true" />
              <div ref={themeDropdownRef} className="relative shrink-0 hidden sm:block">
              <button
                type="button"
                data-testid="topbar-theme-dropdown"
                aria-haspopup="listbox"
                aria-expanded={themeMenuOpen}
                aria-label="Select color theme"
                onClick={() => {
                  setHoloMenuOpen(false);
                  setMicMenuOpen(false);
                  setThemeMenuOpen((open) => !open);
                }}
                title={`Theme: ${activeThemeEntry.label} — click to switch`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 max-w-[126px] xl:max-w-[154px] ${
                  themeMenuOpen
                    ? 'holo-gloss-btn vsmart-chip-active text-white'
                    : 'text-slate-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 rounded-full shrink-0 border border-white/50 shadow-[0_0_8px_var(--vsmart-shadow-a)] ${activeThemeEntry.swatchClass}`}
                />
                <span className="truncate">{activeThemeEntry.label}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-300 shrink-0 transition-transform duration-150 ${
                    themeMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {themeMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Color themes"
                  className="vsmart-popover absolute right-0 top-[calc(100%+10px)] w-72 max-w-[calc(100vw-1rem)] rounded-2xl overflow-hidden z-50"
                >
                  <div className="px-3 py-2 border-b border-[var(--vsmart-line)] flex items-center justify-between bg-white/[0.02]">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white">
                      <Palette className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
                      <span>Theme Colors</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {UI_THEME_OPTIONS.length} themes
                    </span>
                  </div>

                  <div className="max-h-[380px] overflow-y-auto p-2 space-y-2.5">
                    <div>
                      <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Single Neon ({SINGLE_THEMES.length})
                      </p>
                      <div className="space-y-0.5">{SINGLE_THEMES.map(renderThemeRow)}</div>
                    </div>

                    <div className="border-t border-[var(--vsmart-line)] pt-2">
                      <p className="px-2 pb-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        <Sparkles className="w-3 h-3 text-[var(--vsmart-accent)]" aria-hidden="true" />
                        <span>Gradient Combos ({GRADIENT_THEMES.length})</span>
                      </p>
                      <div className="space-y-0.5">{GRADIENT_THEMES.map(renderThemeRow)}</div>
                    </div>
                  </div>
                </div>
              )}
              </div>
            </>
          )}

          {onToggleMiniBar && (
            <>
              <span className="hidden md:block h-4 w-px bg-[var(--vsmart-line)]/80 mx-0.5 shrink-0" aria-hidden="true" />
              <button
                type="button"
                onClick={onToggleMiniBar}
                aria-pressed={miniBarOpen}
                title="Floating Mini Voice Bar (Ctrl+Shift+Space)"
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  miniBarOpen
                    ? 'holo-gloss-btn vsmart-chip-active text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <PanelTop className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden 2xl:inline">Mini Bar</span>
              </button>
            </>
          )}
        </div>

        {/* Unified Live Status + Clock Capsule (single status badge across UI) */}
        <div className="hidden lg:flex items-center gap-2.5 px-3 py-1 rounded-full bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-line)] text-xs">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${topStatusTextClass}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${topStatusDotClass}`}
              aria-hidden="true"
            />
            {topStatusLabel}
          </span>
          <span className="h-3 w-px bg-[var(--vsmart-line)]" aria-hidden="true" />
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums whitespace-nowrap">
            <span className="text-white font-semibold">{timeString}</span>
            <span className="text-[10px] vsmart-text-muted">{dateString}</span>
          </div>
        </div>

        {/* Compact Live Neon Audio Bars (shown on spacious 2xl+ screens to keep 1280px–1366px airy) */}
        <div className="hidden 2xl:flex items-center gap-[2.5px] h-6 px-0.5" aria-hidden="true">
          {EQ_HEIGHTS.map((weight, idx) => {
            const heightPct = Math.max(22, Math.min(100, Math.round(weight * liveLevel * 100)));
            return (
              <span
                key={idx}
                style={{
                  height: `${heightPct}%`,
                  animationDelay: `${idx * 95}ms`,
                }}
                className={`w-[2.5px] rounded-full transition-all duration-150 ${
                  isVadListening || isSpeaking
                    ? 'vsmart-eq-bar-active eq-bar-active'
                    : 'vsmart-eq-bar-idle'
                }`}
              />
            );
          })}
        </div>

        {/* Professional Mic Controls Dropdown (Mute/Unmute · Allow · Block) */}
        {(onToggleMute || onAllowMicPermission || onBlockMicPermission) && (
          <div ref={micDropdownRef} className="relative shrink-0">
            <button
              type="button"
              data-testid="topbar-mic-dropdown"
              aria-haspopup="menu"
              aria-expanded={micMenuOpen}
              aria-label={privacyMuted ? 'Unmute microphone' : 'Mute microphone'}
              title="Microphone controls (Mute / Allow / Block)"
              onClick={() => {
                setHoloMenuOpen(false);
                setThemeMenuOpen(false);
                setMicMenuOpen((open) => !open);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                privacyMuted || micPermissionState === 'denied'
                  ? 'holo-gloss-btn bg-gradient-to-r from-rose-500/55 to-red-500/45 border-rose-300/70 text-white shadow-[0_0_18px_-4px_rgba(244,63,94,0.6)]'
                  : micMenuOpen
                    ? 'holo-gloss-btn vsmart-chip-active text-white'
                    : 'vsmart-btn-soft'
              }`}
            >
              {privacyMuted ? (
                <>
                  <MicOff className="w-3.5 h-3.5 text-rose-100" aria-hidden="true" />
                  <span className="hidden sm:inline">Unmute</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Mute</span>
                </>
              )}
              <ChevronDown
                className={`w-3 h-3 opacity-80 shrink-0 transition-transform duration-150 ${
                  micMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {micMenuOpen && (
              <div
                role="menu"
                aria-label="Microphone controls"
                className="vsmart-popover absolute right-0 top-[calc(100%+10px)] w-64 max-w-[calc(100vw-1rem)] rounded-2xl overflow-hidden z-50"
              >
                {/* Mic Controls Header */}
                <div className="px-3 py-2 border-b border-[var(--vsmart-line)] bg-white/[0.025]">
                  <div className="text-[11px] font-bold text-white leading-tight truncate">
                    Microphone Control
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight truncate mt-0.5">
                    Mute, Allow, or Block mic input
                  </div>
                </div>

                {/* Action Options */}
                <div className="p-2 space-y-1">
                  {onToggleMute && (
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={privacyMuted}
                      aria-label={privacyMuted ? 'Unmute microphone' : 'Mute microphone'}
                      onClick={() => {
                        onToggleMute();
                        setMicMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                        privacyMuted
                          ? 'bg-rose-500/18 border-rose-400/45 text-white'
                          : 'border-transparent hover:bg-white/[0.08] text-slate-200 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                            privacyMuted
                              ? 'bg-rose-500/25 border-rose-300/40 text-rose-100'
                              : 'bg-white/[0.05] border-white/10 text-[var(--vsmart-accent)]'
                          }`}
                        >
                          {privacyMuted ? (
                            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold leading-tight">
                            {privacyMuted ? 'Unmute Mic' : 'Mute Mic'}
                          </div>
                          <div className="text-[10px] text-slate-400 leading-tight truncate">
                            {privacyMuted ? 'Resume voice input' : 'Pause listening instantly'}
                          </div>
                        </div>
                      </div>
                    </button>
                  )}

                  {onAllowMicPermission && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onAllowMicPermission();
                        setMicMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                        micPermissionState === 'granted' && !privacyMuted
                          ? 'bg-emerald-500/16 border-emerald-400/45 text-white'
                          : 'border-transparent hover:bg-emerald-500/12 text-slate-200 hover:text-emerald-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold leading-tight">Allow Mic</div>
                          <div className="text-[10px] text-slate-400 leading-tight truncate">
                            Grant browser microphone access
                          </div>
                        </div>
                      </div>
                      {micPermissionState === 'granted' && !privacyMuted && (
                        <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  )}

                  {onBlockMicPermission && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onBlockMicPermission();
                        setMicMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                        privacyMuted || micPermissionState === 'denied'
                          ? 'bg-rose-500/18 border-rose-400/45 text-white'
                          : 'border-transparent hover:bg-rose-500/12 text-slate-200 hover:text-rose-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-rose-500/15 border border-rose-400/35 text-rose-300">
                          <ShieldBan className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold leading-tight">Block Mic</div>
                          <div className="text-[10px] text-slate-400 leading-tight truncate">
                            Disable mic for full privacy
                          </div>
                        </div>
                      </div>
                      {(privacyMuted || micPermissionState === 'denied') && (
                        <Check className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Primary Voice CTA */}
        <button
          type="button"
          onClick={onToggleVoice}
          disabled={privacyMuted}
          aria-pressed={voiceActive}
          data-vad-listening={isVadListening ? 'true' : 'false'}
          className={`holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-2 px-4 py-1.5 text-xs sm:text-[13px] font-semibold rounded-full text-white transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75 disabled:opacity-50 disabled:cursor-not-allowed ${
            isVadListening ? 'vad-listening-pulse' : ''
          }`}
        >
          {privacyMuted ? (
            <>
              <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mic Muted</span>
            </>
          ) : voiceActive ? (
            <>
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{status === 'wake_armed' ? 'Wake Armed' : 'Stop Listening'}</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start Listening</span>
              <Play className="w-3 h-3 fill-current opacity-90" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </header>
  );
}
