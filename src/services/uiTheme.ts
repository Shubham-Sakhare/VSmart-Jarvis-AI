export type VsmartUiTheme =
  | 'cyber_cyan'
  | 'neon_blue'
  | 'emerald_matrix'
  | 'crimson_pulse'
  | 'amber_gold'
  | 'royal_purple'
  | 'aurora_borealis'
  | 'sunset_cyber'
  | 'synthwave_neon'
  | 'plasma_ocean'
  | 'magma_core'
  | 'arctic_iris'
  | 'cosmic_rose'
  | 'toxic_lime'
  | 'titanium_ice';

export type UiThemeCategory = 'single' | 'gradient';

export interface UiThemeOption {
  id: VsmartUiTheme;
  label: string;
  subtitle: string;
  category: UiThemeCategory;
  swatchClass: string;
  dotClass: string;
}

export const UI_THEME_STORAGE_KEY = 'vsmart_ui_theme';

export const UI_THEME_HEX: Record<
  VsmartUiTheme,
  {
    primary: number;
    secondary: number;
    accent: number;
    spark: number;
    primaryCss: string;
    secondaryCss: string;
    glowClass: string;
  }
> = {
  // ── Single Neon Themes (6) ──
  cyber_cyan: {
    primary: 0x00f2ff,
    secondary: 0x38bdf8,
    accent: 0x818cf8,
    spark: 0x28ffda,
    primaryCss: '#00f2ff',
    secondaryCss: '#818cf8',
    glowClass: 'bg-cyan-400/20',
  },
  neon_blue: {
    primary: 0x3b82f6,
    secondary: 0x60a5fa,
    accent: 0x2563eb,
    spark: 0x93c5fd,
    primaryCss: '#3b82f6',
    secondaryCss: '#60a5fa',
    glowClass: 'bg-blue-500/22',
  },
  emerald_matrix: {
    primary: 0x10f5a0,
    secondary: 0x2dd4bf,
    accent: 0x22d3ee,
    spark: 0x5eead4,
    primaryCss: '#10f5a0',
    secondaryCss: '#22d3ee',
    glowClass: 'bg-emerald-400/20',
  },
  crimson_pulse: {
    primary: 0xf43f5e,
    secondary: 0xfb7185,
    accent: 0xe11d48,
    spark: 0xfda4af,
    primaryCss: '#f43f5e',
    secondaryCss: '#fb7185',
    glowClass: 'bg-rose-500/22',
  },
  amber_gold: {
    primary: 0xfbbf24,
    secondary: 0xf59e0b,
    accent: 0xfde047,
    spark: 0xfef08a,
    primaryCss: '#fbbf24',
    secondaryCss: '#f59e0b',
    glowClass: 'bg-amber-400/20',
  },
  royal_purple: {
    primary: 0xc084fc,
    secondary: 0xf472b6,
    accent: 0xa855f7,
    spark: 0xe879f9,
    primaryCss: '#c084fc',
    secondaryCss: '#f472b6',
    glowClass: 'bg-violet-500/22',
  },

  // ── Dual Gradient Themes (9) ──
  aurora_borealis: {
    primary: 0x34d399,
    secondary: 0x22d3ee,
    accent: 0x818cf8,
    spark: 0x6ee7b7,
    primaryCss: '#34d399',
    secondaryCss: '#818cf8',
    glowClass: 'bg-teal-400/20',
  },
  sunset_cyber: {
    primary: 0xfb923c,
    secondary: 0xf43f5e,
    accent: 0xec4899,
    spark: 0xfcd34d,
    primaryCss: '#fb923c',
    secondaryCss: '#ec4899',
    glowClass: 'bg-orange-400/20',
  },
  synthwave_neon: {
    primary: 0xf43f9e,
    secondary: 0xa855f7,
    accent: 0x00f2ff,
    spark: 0xf9a8d4,
    primaryCss: '#f43f9e',
    secondaryCss: '#00f2ff',
    glowClass: 'bg-fuchsia-500/22',
  },
  plasma_ocean: {
    primary: 0x2dd4bf,
    secondary: 0x3b82f6,
    accent: 0x8b5cf6,
    spark: 0x67e8f9,
    primaryCss: '#2dd4bf',
    secondaryCss: '#8b5cf6',
    glowClass: 'bg-sky-500/22',
  },
  magma_core: {
    primary: 0xf97316,
    secondary: 0xef4444,
    accent: 0xe11d48,
    spark: 0xfdba74,
    primaryCss: '#f97316',
    secondaryCss: '#e11d48',
    glowClass: 'bg-red-500/22',
  },
  arctic_iris: {
    primary: 0x7dd3fc,
    secondary: 0xa5b4fc,
    accent: 0xd8b4fe,
    spark: 0xe0f2fe,
    primaryCss: '#7dd3fc',
    secondaryCss: '#d8b4fe',
    glowClass: 'bg-indigo-300/20',
  },
  cosmic_rose: {
    primary: 0xfb7185,
    secondary: 0xe879f9,
    accent: 0x8b5cf6,
    spark: 0xfecdd3,
    primaryCss: '#fb7185',
    secondaryCss: '#8b5cf6',
    glowClass: 'bg-pink-400/20',
  },
  toxic_lime: {
    primary: 0xa3e635,
    secondary: 0x22c55e,
    accent: 0x14b8a6,
    spark: 0xd9f99d,
    primaryCss: '#a3e635',
    secondaryCss: '#14b8a6',
    glowClass: 'bg-lime-400/20',
  },
  titanium_ice: {
    primary: 0xcbd5e1,
    secondary: 0x38bdf8,
    accent: 0x64748b,
    spark: 0xf1f5f9,
    primaryCss: '#cbd5e1',
    secondaryCss: '#38bdf8',
    glowClass: 'bg-slate-300/20',
  },
};

export const UI_THEME_OPTIONS: UiThemeOption[] = [
  // Single Neon (6)
  {
    id: 'cyber_cyan',
    label: 'Cyber Cyan',
    subtitle: 'Pure electric cyan glow',
    category: 'single',
    swatchClass: 'bg-cyan-400',
    dotClass: 'bg-cyan-400',
  },
  {
    id: 'neon_blue',
    label: 'Sapphire Blue',
    subtitle: 'Deep cobalt azure neon',
    category: 'single',
    swatchClass: 'bg-blue-500',
    dotClass: 'bg-blue-500',
  },
  {
    id: 'emerald_matrix',
    label: 'Emerald Matrix',
    subtitle: 'Crisp terminal emerald',
    category: 'single',
    swatchClass: 'bg-emerald-400',
    dotClass: 'bg-emerald-400',
  },
  {
    id: 'crimson_pulse',
    label: 'Crimson Pulse',
    subtitle: 'Laser red Stark accent',
    category: 'single',
    swatchClass: 'bg-rose-500',
    dotClass: 'bg-rose-500',
  },
  {
    id: 'amber_gold',
    label: 'Solar Gold',
    subtitle: 'Arc-reactor warm gold',
    category: 'single',
    swatchClass: 'bg-amber-400',
    dotClass: 'bg-amber-400',
  },
  {
    id: 'royal_purple',
    label: 'Royal Purple',
    subtitle: 'Rich violet amethyst',
    category: 'single',
    swatchClass: 'bg-violet-400',
    dotClass: 'bg-violet-400',
  },

  // Dual Gradients (9)
  {
    id: 'aurora_borealis',
    label: 'Aurora Borealis',
    subtitle: 'Emerald · Cyan · Indigo',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-emerald-400 via-cyan-400 to-indigo-500',
    dotClass: 'bg-gradient-to-r from-emerald-400 to-indigo-400',
  },
  {
    id: 'sunset_cyber',
    label: 'Sunset Cyber',
    subtitle: 'Amber · Coral · Pink',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-amber-400 via-orange-500 to-pink-500',
    dotClass: 'bg-gradient-to-r from-orange-400 to-pink-500',
  },
  {
    id: 'synthwave_neon',
    label: 'Synthwave Neon',
    subtitle: 'Magenta · Violet · Cyan',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-pink-500 via-purple-500 to-cyan-400',
    dotClass: 'bg-gradient-to-r from-pink-500 to-cyan-400',
  },
  {
    id: 'plasma_ocean',
    label: 'Plasma Ocean',
    subtitle: 'Aqua · Cobalt · Violet',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-teal-300 via-blue-500 to-violet-500',
    dotClass: 'bg-gradient-to-r from-teal-300 to-violet-500',
  },
  {
    id: 'magma_core',
    label: 'Magma Core',
    subtitle: 'Orange · Crimson · Rose',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-orange-400 via-red-500 to-rose-600',
    dotClass: 'bg-gradient-to-r from-orange-400 to-rose-600',
  },
  {
    id: 'arctic_iris',
    label: 'Arctic Iris',
    subtitle: 'Ice Blue · Periwinkle · Lilac',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-sky-300 via-indigo-300 to-purple-300',
    dotClass: 'bg-gradient-to-r from-sky-300 to-purple-300',
  },
  {
    id: 'cosmic_rose',
    label: 'Cosmic Rose',
    subtitle: 'Rose Gold · Fuchsia · Purple',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-rose-300 via-fuchsia-400 to-violet-500',
    dotClass: 'bg-gradient-to-r from-rose-300 to-violet-500',
  },
  {
    id: 'toxic_lime',
    label: 'Volt Lime',
    subtitle: 'Electric Lime · Green · Teal',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-lime-300 via-green-400 to-teal-400',
    dotClass: 'bg-gradient-to-r from-lime-300 to-teal-400',
  },
  {
    id: 'titanium_ice',
    label: 'Titanium Ice',
    subtitle: 'Platinum · Frost · Steel Blue',
    category: 'gradient',
    swatchClass: 'bg-gradient-to-br from-slate-200 via-sky-300 to-slate-500',
    dotClass: 'bg-gradient-to-r from-slate-200 to-sky-400',
  },
];

const UI_THEME_ID_SET = new Set<string>(UI_THEME_OPTIONS.map((t) => t.id));

export function isValidUiTheme(value: unknown): value is VsmartUiTheme {
  return typeof value === 'string' && UI_THEME_ID_SET.has(value);
}

export function getUiThemeOption(id: VsmartUiTheme): UiThemeOption {
  return UI_THEME_OPTIONS.find((t) => t.id === id) ?? UI_THEME_OPTIONS[0];
}

export function loadUiTheme(): VsmartUiTheme {
  if (typeof window === 'undefined') return 'cyber_cyan';
  try {
    const raw = window.localStorage.getItem(UI_THEME_STORAGE_KEY);
    return isValidUiTheme(raw) ? raw : 'cyber_cyan';
  } catch {
    return 'cyber_cyan';
  }
}

export function applyUiTheme(theme: VsmartUiTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-vsmart-theme', theme);
}

export function saveUiTheme(theme: VsmartUiTheme): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
