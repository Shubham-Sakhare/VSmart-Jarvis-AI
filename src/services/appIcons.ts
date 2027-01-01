import {
  AppWindow,
  Bot,
  Calculator,
  Camera,
  Code2,
  Cpu,
  FileText,
  Film,
  FolderKanban,
  Gamepad2,
  Globe,
  Mail,
  MessageSquare,
  Music,
  Palette,
  Settings,
  Shield,
  Sparkles,
  Terminal,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { SystemAppCategory } from '../components/SystemAppsModal.tsx';

export type CustomAppIconEntry =
  | { type: 'image'; dataUrl: string }
  | { type: 'preset'; presetId: string; gradientId: string };

export const CUSTOM_APP_ICONS_STORAGE_KEY = 'vsmart_custom_app_icons';

export interface IconPresetOption {
  id: string;
  label: string;
  Icon: LucideIcon;
}

export interface IconGradientOption {
  id: string;
  label: string;
  className: string;
  swatchClass: string;
}

export const ICON_PRESET_OPTIONS: IconPresetOption[] = [
  { id: 'globe', label: 'Browser', Icon: Globe },
  { id: 'code', label: 'Code', Icon: Code2 },
  { id: 'terminal', label: 'Terminal', Icon: Terminal },
  { id: 'file-text', label: 'Notes', Icon: FileText },
  { id: 'calculator', label: 'Calc', Icon: Calculator },
  { id: 'folder', label: 'Files', Icon: FolderKanban },
  { id: 'music', label: 'Music', Icon: Music },
  { id: 'video', label: 'Video', Icon: Film },
  { id: 'message', label: 'Chat', Icon: MessageSquare },
  { id: 'mail', label: 'Mail', Icon: Mail },
  { id: 'camera', label: 'Camera', Icon: Camera },
  { id: 'gamepad', label: 'Game', Icon: Gamepad2 },
  { id: 'palette', label: 'Design', Icon: Palette },
  { id: 'settings', label: 'Settings', Icon: Settings },
  { id: 'cpu', label: 'System', Icon: Cpu },
  { id: 'shield', label: 'Security', Icon: Shield },
  { id: 'bot', label: 'AI', Icon: Bot },
  { id: 'sparkles', label: 'Spark', Icon: Sparkles },
  { id: 'zap', label: 'Fast', Icon: Zap },
  { id: 'app', label: 'App', Icon: AppWindow },
];

export const ICON_GRADIENT_OPTIONS: IconGradientOption[] = [
  {
    id: 'electric-cyan',
    label: 'Electric Cyan',
    className: 'bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-600 border-cyan-200/70',
    swatchClass: 'bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-600',
  },
  {
    id: 'indigo-iris',
    label: 'Indigo Iris',
    className: 'bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-600 border-indigo-200/70',
    swatchClass: 'bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-600',
  },
  {
    id: 'aurora-teal',
    label: 'Aurora Teal',
    className: 'bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-600 border-teal-200/70',
    swatchClass: 'bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-600',
  },
  {
    id: 'violet-orchid',
    label: 'Violet Orchid',
    className: 'bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-600 border-violet-200/70',
    swatchClass: 'bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-600',
  },
  {
    id: 'emerald-mint',
    label: 'Emerald Mint',
    className: 'bg-gradient-to-br from-lime-400 via-emerald-500 to-teal-600 border-emerald-200/70',
    swatchClass: 'bg-gradient-to-br from-lime-400 via-emerald-500 to-teal-600',
  },
  {
    id: 'crimson-coral',
    label: 'Crimson Coral',
    className: 'bg-gradient-to-br from-rose-400 via-red-500 to-orange-500 border-rose-200/70',
    swatchClass: 'bg-gradient-to-br from-rose-400 via-red-500 to-orange-500',
  },
  {
    id: 'amber-gold',
    label: 'Amber Gold',
    className: 'bg-gradient-to-br from-amber-300 via-orange-400 to-rose-500 border-amber-200/70',
    swatchClass: 'bg-gradient-to-br from-amber-300 via-orange-400 to-rose-500',
  },
  {
    id: 'slate-chrome',
    label: 'Obsidian Chrome',
    className: 'bg-gradient-to-br from-slate-400 via-slate-600 to-slate-800 border-slate-200/60',
    swatchClass: 'bg-gradient-to-br from-slate-400 via-slate-600 to-slate-800',
  },
];

const PRESET_MAP = new Map(ICON_PRESET_OPTIONS.map((p) => [p.id, p.Icon]));
const GRADIENT_MAP = new Map(ICON_GRADIENT_OPTIONS.map((g) => [g.id, g.className]));

export function getPresetIconComponent(presetId: string): LucideIcon {
  return PRESET_MAP.get(presetId) ?? AppWindow;
}

export function getGradientTileClass(gradientId: string): string {
  return GRADIENT_MAP.get(gradientId) ?? ICON_GRADIENT_OPTIONS[0].className;
}

export function getSmartBrandStyle(
  appName: string,
  category: SystemAppCategory
): { presetId: string; gradientId: string } {
  const n = appName.toLowerCase();

  if (n.includes('chrome')) return { presetId: 'globe', gradientId: 'electric-cyan' };
  if (n.includes('edge')) return { presetId: 'globe', gradientId: 'aurora-teal' };
  if (n.includes('brave')) return { presetId: 'shield', gradientId: 'crimson-coral' };
  if (n.includes('firefox')) return { presetId: 'globe', gradientId: 'amber-gold' };
  if (n.includes('safari') || n.includes('opera')) return { presetId: 'globe', gradientId: 'indigo-iris' };

  if (n.includes('visual studio code') || n.includes('vs code') || n === 'code') {
    return { presetId: 'code', gradientId: 'electric-cyan' };
  }
  if (n.includes('cursor') || n.includes('windsurf') || n.includes('copilot')) {
    return { presetId: 'bot', gradientId: 'indigo-iris' };
  }
  if (
    n.includes('terminal') ||
    n.includes('powershell') ||
    n.includes('cmd') ||
    n.includes('command prompt') ||
    n.includes('bash') ||
    n.includes('warp') ||
    n.includes('git')
  ) {
    return { presetId: 'terminal', gradientId: 'slate-chrome' };
  }

  if (n.includes('notepad') || n.includes('wordpad') || n.includes('textedit') || n.includes('notion')) {
    return { presetId: 'file-text', gradientId: 'electric-cyan' };
  }
  if (n.includes('calculator') || n === 'calc') {
    return { presetId: 'calculator', gradientId: 'slate-chrome' };
  }
  if (n.includes('explorer') || n.includes('finder') || n.includes('files')) {
    return { presetId: 'folder', gradientId: 'amber-gold' };
  }

  if (n.includes('spotify')) return { presetId: 'music', gradientId: 'emerald-mint' };
  if (n.includes('youtube') || n.includes('netflix')) {
    return { presetId: 'video', gradientId: 'crimson-coral' };
  }
  if (n.includes('vlc') || n.includes('media')) {
    return { presetId: 'video', gradientId: 'amber-gold' };
  }
  if (n.includes('obs') || n.includes('camera') || n.includes('zoom')) {
    return { presetId: 'camera', gradientId: 'indigo-iris' };
  }

  if (n.includes('whatsapp')) return { presetId: 'message', gradientId: 'emerald-mint' };
  if (n.includes('discord') || n.includes('teams') || n.includes('slack')) {
    return { presetId: 'message', gradientId: 'indigo-iris' };
  }
  if (n.includes('telegram')) return { presetId: 'message', gradientId: 'electric-cyan' };
  if (n.includes('gmail') || n.includes('outlook') || n.includes('mail')) {
    return { presetId: 'mail', gradientId: 'crimson-coral' };
  }

  if (n.includes('photoshop') || n.includes('figma') || n.includes('canva') || n.includes('paint') || n.includes('blender')) {
    return { presetId: 'palette', gradientId: 'violet-orchid' };
  }
  if (n.includes('steam') || n.includes('epic') || n.includes('game') || n.includes('xbox')) {
    return { presetId: 'gamepad', gradientId: 'indigo-iris' };
  }
  if (n.includes('setting') || n.includes('control panel') || n.includes('preferences')) {
    return { presetId: 'settings', gradientId: 'slate-chrome' };
  }
  if (n.includes('defender') || n.includes('security') || n.includes('firewall')) {
    return { presetId: 'shield', gradientId: 'aurora-teal' };
  }
  if (n.includes('task manager') || n.includes('monitor')) {
    return { presetId: 'cpu', gradientId: 'aurora-teal' };
  }

  switch (category) {
    case 'Browsers':
      return { presetId: 'globe', gradientId: 'electric-cyan' };
    case 'Dev & Tools':
      return { presetId: 'code', gradientId: 'indigo-iris' };
    case 'Productivity':
      return { presetId: 'folder', gradientId: 'aurora-teal' };
    case 'Media':
      return { presetId: 'video', gradientId: 'violet-orchid' };
    case 'System':
      return { presetId: 'cpu', gradientId: 'slate-chrome' };
    default:
      return { presetId: 'app', gradientId: 'electric-cyan' };
  }
}

export function loadCustomAppIcons(): Record<string, CustomAppIconEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CUSTOM_APP_ICONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const valid: Record<string, CustomAppIconEntry> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as Record<string, unknown>;
      if (
        entry.type === 'image' &&
        typeof entry.dataUrl === 'string' &&
        entry.dataUrl.startsWith('data:image/')
      ) {
        valid[key] = { type: 'image', dataUrl: entry.dataUrl };
      } else if (
        entry.type === 'preset' &&
        typeof entry.presetId === 'string' &&
        typeof entry.gradientId === 'string'
      ) {
        valid[key] = {
          type: 'preset',
          presetId: entry.presetId,
          gradientId: entry.gradientId,
        };
      }
    }
    return valid;
  } catch {
    return {};
  }
}

export function saveCustomAppIcons(icons: Record<string, CustomAppIconEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_APP_ICONS_STORAGE_KEY, JSON.stringify(icons));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export async function readAndResizeIconFile(file: File): Promise<string> {
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(file.name);
  if (!isImage) {
    throw new Error('कृपया PNG, JPG, WebP, SVG या ICO इमेज चुनें।');
  }
  if (file.size > 3 * 1024 * 1024) {
    throw new Error('इमेज साइज 3 MB से कम होना चाहिए।');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('इमेज फ़ाइल पढ़ने में समस्या आई।'));
    reader.readAsDataURL(file);
  });

  if (!rawDataUrl.startsWith('data:image/')) {
    throw new Error('अमान्य इमेज फ़ाइल।');
  }

  // Rasterize to a sharp 96x96 PNG so icons stay lightweight in localStorage and safe to render
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        const scale = Math.min(size / (img.naturalWidth || size), size / (img.naturalHeight || size));
        const w = Math.max(1, Math.round((img.naturalWidth || size) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || size) * scale));
        const x = Math.round((size - w) / 2);
        const y = Math.round((size - h) / 2);
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, x, y, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        reject(new Error('इमेज को प्रोसेस करने में समस्या आई।'));
      }
    };
    img.onerror = () => reject(new Error('यह इमेज फ़ॉर्मैट लोड नहीं हो सका।'));
    img.src = rawDataUrl;
  });
}
