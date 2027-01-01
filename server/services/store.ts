import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  ChatSession,
  MemoryItem,
  NoteItem,
  PendingConfirmation,
  ReminderItem,
  RoutineItem,
  TaskItem,
} from '../../shared/types.ts';

export interface StoreSchema {
  settings: AppSettings;
  memories: MemoryItem[];
  reminders: ReminderItem[];
  notes: NoteItem[];
  tasks: TaskItem[];
  routines: RoutineItem[];
  sessions: ChatSession[];
  pendingConfirmations: Record<string, PendingConfirmation>;
}

const BASE_WRITABLE_DIR = process.env.VSMART_USER_DATA_DIR?.trim()
  ? path.resolve(process.env.VSMART_USER_DATA_DIR.trim())
  : process.cwd();
const DATA_DIR = path.resolve(BASE_WRITABLE_DIR, 'server', 'data');
const STORE_PATH = path.join(DATA_DIR, 'vsmart_store.json');
export const WORKSPACE_ROOT = path.resolve(BASE_WRITABLE_DIR, 'vsmart_workspace');

export const DEFAULT_SETTINGS: AppSettings = {
  ai: {
    provider: 'gemini',
    geminiModel: 'gemini-4-hydrogen',
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.1:8b',
    whisperUrl: 'http://127.0.0.1:9000/asr',
    thinkingDepth: 'low',
  },
  voice: {
    voicePreset: 'standard',
    language: 'hi-IN',
    vadSensitivity: 0.03,
    silenceTimeoutMs: 750,
    highPassCutoffHz: 95,
    noiseSuppression: true,
    bargeInEnabled: true,
    highAccuracyStt: true,
    wakeWordEnabled: false,
    wakeWordPhrase: 'hey vsmart',
    privacyMuted: false,
  },
  tts: {
    enabled: true,
    engine: 'gemini',
    voiceName: 'Kore',
    speechRate: 1.0,
    autoSpeak: true,
  },
  desktop: {
    minimizeToTray: false,
  },
  assistant: {
    name: 'JARVIS',
    persona: 'executive_assistant',
    tone: 'friendly',
  },
};

function createInitialStore(): StoreSchema {
  const now = new Date().toISOString();
  return {
    settings: structuredClone(DEFAULT_SETTINGS),
    memories: [
      {
        id: 'mem_lang_pref',
        category: 'preference',
        key: 'Primary Language Style',
        value: 'Natural Indian English, Hindi, Marathi, and Hinglish depending on how the user speaks',
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem_active_proj',
        category: 'project',
        key: 'Active Workspace Project',
        value: 'Projects/vsmart-demo-api (TypeScript + Node API module)',
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    reminders: [
      {
        id: 'rem_1',
        title: 'Review Q4 sprint deployment checklist',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        completed: false,
        createdAt: now,
      },
    ],
    notes: [
      {
        id: 'note_1',
        title: 'VSmart Architecture Priorities',
        content: '1. Keep voice first-token latency low\n2. Verify every tool output before reporting\n3. Gate destructive file actions behind user confirmation',
        tags: ['architecture', 'voice'],
        createdAt: now,
        updatedAt: now,
      },
    ],
    tasks: [
      {
        id: 'task_1',
        title: 'Audit Projects/vsmart-demo-api for TypeScript and logic bugs',
        status: 'todo',
        priority: 'high',
        createdAt: now,
      },
    ],
    routines: [
      {
        id: 'routine_morning_briefing',
        name: 'Morning Briefing',
        description: 'Checks live system health, pending reminders, high-priority tasks, and delivers a spoken summary.',
        triggerPhrases: ['morning briefing', 'daily briefing', 'aaj ka briefing', 'subah ka briefing', 'brief me'],
        steps: [
          { label: 'Check live host telemetry', toolName: 'get_system_status', args: {} },
          { label: 'Compile daily agenda briefing', toolName: 'get_daily_briefing', args: {} },
        ],
        builtIn: true,
        createdAt: now,
      },
      {
        id: 'routine_codebase_audit',
        name: 'Codebase Health Audit',
        description: 'Scans Projects/vsmart-demo-api for TypeScript, syntax, and runtime logic bugs.',
        triggerPhrases: ['codebase audit', 'codebase health audit', 'audit my project', 'project check karo'],
        steps: [
          { label: 'List project source files', toolName: 'list_files', args: { directory: 'Projects/vsmart-demo-api' } },
          { label: 'Run static & logic inspection', toolName: 'inspect_project_errors', args: { projectPath: 'Projects/vsmart-demo-api' } },
        ],
        builtIn: true,
        createdAt: now,
      },
      {
        id: 'routine_workspace_overview',
        name: 'Workspace Overview',
        description: 'Reviews files in Downloads and Documents along with active tasks.',
        triggerPhrases: ['workspace overview', 'workspace check', 'files overview'],
        steps: [
          { label: 'Check Downloads directory', toolName: 'list_files', args: { directory: 'Downloads' } },
          { label: 'Check Documents directory', toolName: 'list_files', args: { directory: 'Documents' } },
          { label: 'List active tasks', toolName: 'manage_task', args: { action: 'list' } },
        ],
        builtIn: true,
        createdAt: now,
      },
      {
        id: 'routine_dev_focus',
        name: 'Dev Focus Prep',
        description: 'Checks system memory headroom, lists pending tasks, and opens GitHub.',
        triggerPhrases: ['dev focus', 'focus mode', 'work mode', 'coding mode'],
        steps: [
          { label: 'Verify system RAM and CPU load', toolName: 'get_system_status', args: {} },
          { label: 'Fetch active task queue', toolName: 'manage_task', args: { action: 'list' } },
          { label: 'Launch GitHub workspace', toolName: 'desktop_action', args: { action: 'open_app', target: 'GitHub' } },
        ],
        builtIn: true,
        createdAt: now,
      },
    ],
    sessions: [],
    pendingConfirmations: {},
  };
}

function seedWorkspace(): void {
  const dirs = [
    WORKSPACE_ROOT,
    path.join(WORKSPACE_ROOT, 'Downloads'),
    path.join(WORKSPACE_ROOT, 'Documents'),
    path.join(WORKSPACE_ROOT, 'Projects', 'vsmart-demo-api'),
  ];

  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const seededFiles: Array<{ relPath: string; content: string }> = [
    {
      relPath: 'Downloads/quarterly_engineering_report.md',
      content: `# Q3–Q4 Engineering & Voice AI Benchmark Report

## Executive Summary
- Average speech-to-text end-of-utterance detection latency improved from 1,450ms to 320ms after tuning RMS Voice Activity Detection hangover timers.
- Streaming response pipeline reduced time-to-first-spoken-sentence from 3.4s to 1.15s.
- Tool execution reliability reached 99.2% after introducing Zod schema validation and confirmation gates on destructive actions.

## Key Recommendations
1. Keep small local intent commands (time, reminders, file listing) on fast-path routing.
2. Require explicit confirmation before file deletion or code modification.
3. Cache active memory items rather than injecting entire raw chat logs.
`,
    },
    {
      relPath: 'Downloads/monthly_expenses_2026.csv',
      content: `Date,Category,Vendor,Amount_INR,Status
2026-11-01,Cloud Infrastructure,GCP Compute,4250,Paid
2026-11-04,Hardware,Rode Mic Arm,3100,Paid
2026-11-08,Software,JetBrains All Products,1850,Paid
2026-11-12,Internet,ACT Fibernet 1Gbps,1999,Pending
`,
    },
    {
      relPath: 'Documents/meeting_notes_hindi_english.txt',
      content: `Meeting Notes — VSmart Voice Upgrade
- Client requirement: Hindi, Marathi, aur Hinglish commands smoothly samajhna chahiye.
- Action item 1: Wake word "Hey VSmart" ko standby mode me low CPU par chalana hai.
- Action item 2: Agar user beech me bole, toh TTS turant ruk jaana chahiye (barge-in).
`,
    },
    {
      relPath: 'Projects/vsmart-demo-api/invoiceCalculator.ts',
      content: `export interface LineItem {
  name: string;
  unitPrice: number;
  quantity: number;
}

export function calculateInvoiceTotal(items: LineItem[], taxRatePercent: number): number {
  let subtotal = 0;
  for (let i = 0; i <= items.length; i++) {
    // BUG 1: Off-by-one <= causes items[items.length] to be undefined at runtime
    subtotal += items[i].unitPrice * items[i].quantity;
  }
  // BUG 2: Tax rate is added as raw number instead of percentage (taxRatePercent / 100)
  const tax = subtotal * taxRatePercent;
  return Math.round((subtotal + tax) * 100) / 100;
}
`,
    },
    {
      relPath: 'Projects/vsmart-demo-api/package.json',
      content: JSON.stringify(
        {
          name: 'vsmart-demo-api',
          version: '1.0.0',
          type: 'module',
          scripts: {
            test: 'node --check invoiceCalculator.ts',
          },
        },
        null,
        2
      ),
    },
  ];

  for (const file of seededFiles) {
    const abs = path.join(WORKSPACE_ROOT, file.relPath);
    if (!fs.existsSync(abs)) {
      fs.writeFileSync(abs, file.content, 'utf8');
    }
  }
}

export function ensureInitialized(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  seedWorkspace();
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(createInitialStore(), null, 2), 'utf8');
  }
}

let storeCache: { mtimeMs: number; size: number; data: StoreSchema } | null = null;

export function readStore(): StoreSchema {
  ensureInitialized();
  try {
    const stat = fs.statSync(STORE_PATH);
    if (storeCache && storeCache.mtimeMs === stat.mtimeMs && storeCache.size === stat.size) {
      const cloned = structuredClone(storeCache.data);
      cloned.pendingConfirmations = pruneExpiredPendingConfirmations(cloned.pendingConfirmations);
      return cloned;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    const defaults = createInitialStore();
    const hydrated: StoreSchema = {
      settings: {
        ai: { ...defaults.settings.ai, ...parsed.settings?.ai },
        voice: { ...defaults.settings.voice, ...parsed.settings?.voice },
        tts: { ...defaults.settings.tts, ...parsed.settings?.tts },
        desktop: { ...defaults.settings.desktop, ...parsed.settings?.desktop },
        assistant: { ...defaults.settings.assistant, ...parsed.settings?.assistant },
      },
      memories: Array.isArray(parsed.memories) ? parsed.memories : defaults.memories,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : defaults.reminders,
      notes: Array.isArray(parsed.notes) ? parsed.notes : defaults.notes,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
      routines:
        Array.isArray(parsed.routines) && parsed.routines.length > 0
          ? parsed.routines
          : defaults.routines,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      pendingConfirmations: pruneExpiredPendingConfirmations(parsed.pendingConfirmations ?? {}),
    };
    storeCache = { mtimeMs: stat.mtimeMs, size: stat.size, data: structuredClone(hydrated) };
    return hydrated;
  } catch {
    const fallback = createInitialStore();
    writeStore(fallback);
    return fallback;
  }
}

export const PENDING_CONFIRMATION_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_PENDING_CONFIRMATIONS = 50;

/**
 * Drops expired confirmation entries and caps total retained confirmations so the store never bloats.
 */
export function pruneExpiredPendingConfirmations(
  map: Record<string, PendingConfirmation>,
  nowMs: number = Date.now(),
  ttlMs: number = PENDING_CONFIRMATION_TTL_MS,
  maxEntries: number = MAX_PENDING_CONFIRMATIONS
): Record<string, PendingConfirmation> {
  const fresh: Array<[string, PendingConfirmation, number]> = [];
  for (const [id, entry] of Object.entries(map)) {
    if (!entry || typeof entry !== 'object') continue;
    const createdMs = Date.parse(entry.createdAt);
    if (!Number.isFinite(createdMs)) continue;
    if (nowMs - createdMs > ttlMs) continue;
    fresh.push([id, entry, createdMs]);
  }
  if (fresh.length > maxEntries) {
    fresh.sort((a, b) => b[2] - a[2]);
    fresh.length = maxEntries;
  }
  const result: Record<string, PendingConfirmation> = {};
  for (const [id, entry] of fresh) {
    result[id] = entry;
  }
  return result;
}

export function writeStore(next: StoreSchema): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  next.pendingConfirmations = pruneExpiredPendingConfirmations(next.pendingConfirmations ?? {});
  const tempPath = `${STORE_PATH}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tempPath, STORE_PATH);
    const stat = fs.statSync(STORE_PATH);
    storeCache = { mtimeMs: stat.mtimeMs, size: stat.size, data: structuredClone(next) };
  } catch (err) {
    storeCache = null;
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}

function resolveRealpathOfDeepestExistingAncestor(targetPath: string): string {
  const missingSegments: string[] = [];
  let cursor = targetPath;
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    missingSegments.unshift(path.basename(cursor));
    cursor = parent;
  }
  const realBase = fs.existsSync(cursor) ? fs.realpathSync(cursor) : cursor;
  return missingSegments.length > 0 ? path.join(realBase, ...missingSegments) : realBase;
}

/**
 * Strictly confines all file tool operations inside WORKSPACE_ROOT.
 * Rejects path traversal (..), absolute escapes, null bytes, and symlink escapes.
 */
export function resolveSandboxPath(relativePath: string): { ok: true; absPath: string; relPath: string } | { ok: false; error: string } {
  ensureInitialized();
  if (relativePath.includes('\0')) {
    return { ok: false, error: 'Invalid null byte in path.' };
  }
  const cleaned = relativePath.replace(/^[/\\]+/, '').trim();
  const candidate = path.resolve(WORKSPACE_ROOT, cleaned || '.');
  const relFromRoot = path.relative(WORKSPACE_ROOT, candidate);

  if (relFromRoot.startsWith('..') || path.isAbsolute(relFromRoot)) {
    return {
      ok: false,
      error: `Security policy blocked path "${relativePath}": access is restricted to the approved VSmart workspace.`,
    };
  }

  // Symlink escape guard: resolve realpath of the deepest existing ancestor and verify containment
  try {
    const realRoot = fs.realpathSync(WORKSPACE_ROOT);
    const realCandidate = resolveRealpathOfDeepestExistingAncestor(candidate);
    const realRel = path.relative(realRoot, realCandidate);
    if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
      return {
        ok: false,
        error: `Security policy blocked symlink escape for "${relativePath}": target lies outside the approved VSmart workspace.`,
      };
    }
  } catch {
    return {
      ok: false,
      error: `Security policy could not verify real path for "${relativePath}".`,
    };
  }

  return {
    ok: true,
    absPath: candidate,
    relPath: relFromRoot === '' ? '.' : relFromRoot.replace(/\\/g, '/'),
  };
}
