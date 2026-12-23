var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// server.ts
var server_exports = {};
__export(server_exports, {
  startServer: () => startServer
});
module.exports = __toCommonJS(server_exports);
var import_config = require("dotenv/config");
var import_node_crypto8 = require("node:crypto");
var import_node_fs17 = __toESM(require("node:fs"), 1);
var import_node_path16 = __toESM(require("node:path"), 1);
var import_express = __toESM(require("express"), 1);
var import_genai5 = require("@google/genai");
var import_zod2 = require("zod");

// server/services/aiOrchestrator.ts
var import_node_crypto5 = require("node:crypto");
var import_genai3 = require("@google/genai");

// server/services/contextManager.ts
var import_node_fs3 = __toESM(require("node:fs"), 1);
var import_node_path3 = __toESM(require("node:path"), 1);

// server/services/projectStudioService.ts
var import_node_child_process = require("node:child_process");
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
var import_node_util = require("node:util");
var import_node_zlib = require("node:zlib");
var import_esbuild = require("esbuild");

// server/services/store.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var BASE_WRITABLE_DIR = process.env.VSMART_USER_DATA_DIR?.trim() ? import_node_path.default.resolve(process.env.VSMART_USER_DATA_DIR.trim()) : process.cwd();
var DATA_DIR = import_node_path.default.resolve(BASE_WRITABLE_DIR, "server", "data");
var STORE_PATH = import_node_path.default.join(DATA_DIR, "vsmart_store.json");
var WORKSPACE_ROOT = import_node_path.default.resolve(BASE_WRITABLE_DIR, "vsmart_workspace");
var DEFAULT_SETTINGS = {
  ai: {
    provider: "gemini",
    geminiModel: "gemini-4-hydrogen",
    ollamaUrl: "http://127.0.0.1:11434",
    ollamaModel: "llama3.1:8b",
    whisperUrl: "http://127.0.0.1:9000/asr",
    thinkingDepth: "low"
  },
  voice: {
    voicePreset: "standard",
    language: "hi-IN",
    vadSensitivity: 0.03,
    silenceTimeoutMs: 750,
    highPassCutoffHz: 95,
    noiseSuppression: true,
    bargeInEnabled: true,
    highAccuracyStt: true,
    wakeWordEnabled: false,
    wakeWordPhrase: "hey vsmart",
    privacyMuted: false
  },
  tts: {
    enabled: true,
    engine: "gemini",
    voiceName: "Kore",
    speechRate: 1,
    autoSpeak: true
  },
  desktop: {
    minimizeToTray: false
  },
  assistant: {
    name: "JARVIS",
    persona: "executive_assistant",
    tone: "friendly"
  }
};
function createInitialStore() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  return {
    settings: structuredClone(DEFAULT_SETTINGS),
    memories: [
      {
        id: "mem_lang_pref",
        category: "preference",
        key: "Primary Language Style",
        value: "Natural Indian English, Hindi, Marathi, and Hinglish depending on how the user speaks",
        approved: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: "mem_active_proj",
        category: "project",
        key: "Active Workspace Project",
        value: "Projects/vsmart-demo-api (TypeScript + Node API module)",
        approved: true,
        createdAt: now,
        updatedAt: now
      }
    ],
    reminders: [
      {
        id: "rem_1",
        title: "Review Q4 sprint deployment checklist",
        dueAt: new Date(Date.now() + 864e5).toISOString(),
        completed: false,
        createdAt: now
      }
    ],
    notes: [
      {
        id: "note_1",
        title: "VSmart Architecture Priorities",
        content: "1. Keep voice first-token latency low\n2. Verify every tool output before reporting\n3. Gate destructive file actions behind user confirmation",
        tags: ["architecture", "voice"],
        createdAt: now,
        updatedAt: now
      }
    ],
    tasks: [
      {
        id: "task_1",
        title: "Audit Projects/vsmart-demo-api for TypeScript and logic bugs",
        status: "todo",
        priority: "high",
        createdAt: now
      }
    ],
    routines: [
      {
        id: "routine_morning_briefing",
        name: "Morning Briefing",
        description: "Checks live system health, pending reminders, high-priority tasks, and delivers a spoken summary.",
        triggerPhrases: ["morning briefing", "daily briefing", "aaj ka briefing", "subah ka briefing", "brief me"],
        steps: [
          { label: "Check live host telemetry", toolName: "get_system_status", args: {} },
          { label: "Compile daily agenda briefing", toolName: "get_daily_briefing", args: {} }
        ],
        builtIn: true,
        createdAt: now
      },
      {
        id: "routine_codebase_audit",
        name: "Codebase Health Audit",
        description: "Scans Projects/vsmart-demo-api for TypeScript, syntax, and runtime logic bugs.",
        triggerPhrases: ["codebase audit", "codebase health audit", "audit my project", "project check karo"],
        steps: [
          { label: "List project source files", toolName: "list_files", args: { directory: "Projects/vsmart-demo-api" } },
          { label: "Run static & logic inspection", toolName: "inspect_project_errors", args: { projectPath: "Projects/vsmart-demo-api" } }
        ],
        builtIn: true,
        createdAt: now
      },
      {
        id: "routine_workspace_overview",
        name: "Workspace Overview",
        description: "Reviews files in Downloads and Documents along with active tasks.",
        triggerPhrases: ["workspace overview", "workspace check", "files overview"],
        steps: [
          { label: "Check Downloads directory", toolName: "list_files", args: { directory: "Downloads" } },
          { label: "Check Documents directory", toolName: "list_files", args: { directory: "Documents" } },
          { label: "List active tasks", toolName: "manage_task", args: { action: "list" } }
        ],
        builtIn: true,
        createdAt: now
      },
      {
        id: "routine_dev_focus",
        name: "Dev Focus Prep",
        description: "Checks system memory headroom, lists pending tasks, and opens GitHub.",
        triggerPhrases: ["dev focus", "focus mode", "work mode", "coding mode"],
        steps: [
          { label: "Verify system RAM and CPU load", toolName: "get_system_status", args: {} },
          { label: "Fetch active task queue", toolName: "manage_task", args: { action: "list" } },
          { label: "Launch GitHub workspace", toolName: "desktop_action", args: { action: "open_app", target: "GitHub" } }
        ],
        builtIn: true,
        createdAt: now
      }
    ],
    sessions: [],
    pendingConfirmations: {}
  };
}
function seedWorkspace() {
  const dirs = [
    WORKSPACE_ROOT,
    import_node_path.default.join(WORKSPACE_ROOT, "Downloads"),
    import_node_path.default.join(WORKSPACE_ROOT, "Documents"),
    import_node_path.default.join(WORKSPACE_ROOT, "Projects", "vsmart-demo-api")
  ];
  for (const dir of dirs) {
    import_node_fs.default.mkdirSync(dir, { recursive: true });
  }
  const seededFiles = [
    {
      relPath: "Downloads/quarterly_engineering_report.md",
      content: `# Q3\u2013Q4 Engineering & Voice AI Benchmark Report

## Executive Summary
- Average speech-to-text end-of-utterance detection latency improved from 1,450ms to 320ms after tuning RMS Voice Activity Detection hangover timers.
- Streaming response pipeline reduced time-to-first-spoken-sentence from 3.4s to 1.15s.
- Tool execution reliability reached 99.2% after introducing Zod schema validation and confirmation gates on destructive actions.

## Key Recommendations
1. Keep small local intent commands (time, reminders, file listing) on fast-path routing.
2. Require explicit confirmation before file deletion or code modification.
3. Cache active memory items rather than injecting entire raw chat logs.
`
    },
    {
      relPath: "Downloads/monthly_expenses_2026.csv",
      content: `Date,Category,Vendor,Amount_INR,Status
2026-11-01,Cloud Infrastructure,GCP Compute,4250,Paid
2026-11-04,Hardware,Rode Mic Arm,3100,Paid
2026-11-08,Software,JetBrains All Products,1850,Paid
2026-11-12,Internet,ACT Fibernet 1Gbps,1999,Pending
`
    },
    {
      relPath: "Documents/meeting_notes_hindi_english.txt",
      content: `Meeting Notes \u2014 VSmart Voice Upgrade
- Client requirement: Hindi, Marathi, aur Hinglish commands smoothly samajhna chahiye.
- Action item 1: Wake word "Hey VSmart" ko standby mode me low CPU par chalana hai.
- Action item 2: Agar user beech me bole, toh TTS turant ruk jaana chahiye (barge-in).
`
    },
    {
      relPath: "Projects/vsmart-demo-api/invoiceCalculator.ts",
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
`
    },
    {
      relPath: "Projects/vsmart-demo-api/package.json",
      content: JSON.stringify(
        {
          name: "vsmart-demo-api",
          version: "1.0.0",
          type: "module",
          scripts: {
            test: "node --check invoiceCalculator.ts"
          }
        },
        null,
        2
      )
    }
  ];
  for (const file of seededFiles) {
    const abs = import_node_path.default.join(WORKSPACE_ROOT, file.relPath);
    if (!import_node_fs.default.existsSync(abs)) {
      import_node_fs.default.writeFileSync(abs, file.content, "utf8");
    }
  }
}
function ensureInitialized() {
  import_node_fs.default.mkdirSync(DATA_DIR, { recursive: true });
  seedWorkspace();
  if (!import_node_fs.default.existsSync(STORE_PATH)) {
    import_node_fs.default.writeFileSync(STORE_PATH, JSON.stringify(createInitialStore(), null, 2), "utf8");
  }
}
function readStore() {
  ensureInitialized();
  try {
    const raw = import_node_fs.default.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    const defaults = createInitialStore();
    return {
      settings: {
        ai: { ...defaults.settings.ai, ...parsed.settings?.ai },
        voice: { ...defaults.settings.voice, ...parsed.settings?.voice },
        tts: { ...defaults.settings.tts, ...parsed.settings?.tts },
        desktop: { ...defaults.settings.desktop, ...parsed.settings?.desktop },
        assistant: { ...defaults.settings.assistant, ...parsed.settings?.assistant }
      },
      memories: Array.isArray(parsed.memories) ? parsed.memories : defaults.memories,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : defaults.reminders,
      notes: Array.isArray(parsed.notes) ? parsed.notes : defaults.notes,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
      routines: Array.isArray(parsed.routines) && parsed.routines.length > 0 ? parsed.routines : defaults.routines,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      pendingConfirmations: parsed.pendingConfirmations ?? {}
    };
  } catch {
    const fallback = createInitialStore();
    writeStore(fallback);
    return fallback;
  }
}
function writeStore(next) {
  import_node_fs.default.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  import_node_fs.default.writeFileSync(tempPath, JSON.stringify(next, null, 2), "utf8");
  import_node_fs.default.renameSync(tempPath, STORE_PATH);
}
function resolveSandboxPath(relativePath) {
  ensureInitialized();
  if (relativePath.includes("\0")) {
    return { ok: false, error: "Invalid null byte in path." };
  }
  const cleaned = relativePath.replace(/^[/\\]+/, "").trim();
  const candidate = import_node_path.default.resolve(WORKSPACE_ROOT, cleaned || ".");
  const relFromRoot = import_node_path.default.relative(WORKSPACE_ROOT, candidate);
  if (relFromRoot.startsWith("..") || import_node_path.default.isAbsolute(relFromRoot)) {
    return {
      ok: false,
      error: `Security policy blocked path "${relativePath}": access is restricted to the approved VSmart workspace.`
    };
  }
  return {
    ok: true,
    absPath: candidate,
    relPath: relFromRoot === "" ? "." : relFromRoot.replace(/\\/g, "/")
  };
}

// server/services/projectStudioService.ts
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
var PROJECTS_DIR = import_node_path2.default.resolve(WORKSPACE_ROOT, "Projects");
var MAX_FILE_BYTES = 512 * 1024;
var MAX_SCAFFOLD_FILES = 25;
var RUN_TIMEOUT_MS = 8e3;
var TEST_TIMEOUT_MS = 1e4;
var RUN_MAX_BUFFER = 128 * 1024;
var VALID_PROJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
function ensureProjectsRoot() {
  import_node_fs2.default.mkdirSync(PROJECTS_DIR, { recursive: true });
  return PROJECTS_DIR;
}
function sanitizeProjectName(raw) {
  const slug = raw.trim().replace(/^Projects[\\/]+/i, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  return slug;
}
function resolveProjectDir(projectName) {
  ensureProjectsRoot();
  const clean = projectName.trim().replace(/^Projects[\\/]+/i, "");
  if (!clean || !VALID_PROJECT_NAME_RE.test(clean) || clean.includes("..")) {
    return {
      ok: false,
      error: "Invalid project name. Use letters, numbers, dashes, dots, or underscores only."
    };
  }
  const absDir = import_node_path2.default.resolve(PROJECTS_DIR, clean);
  if (!absDir.startsWith(PROJECTS_DIR + import_node_path2.default.sep)) {
    return { ok: false, error: "Project path escapes Projects sandbox." };
  }
  return { ok: true, projectName: clean, absDir, relDir: `Projects/${clean}` };
}
function resolveProjectFilePath(projectName, relativeFilePath) {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  const trimmed = relativeFilePath.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!trimmed || trimmed.includes("\0") || trimmed.split("/").some((seg) => seg === ".." || seg === ".env")) {
    return { ok: false, error: "Invalid or restricted relative file path." };
  }
  const absPath = import_node_path2.default.resolve(proj.absDir, trimmed);
  if (!absPath.startsWith(proj.absDir + import_node_path2.default.sep)) {
    return { ok: false, error: "Path traversal outside project directory is blocked." };
  }
  const relInProject = import_node_path2.default.relative(proj.absDir, absPath).split(import_node_path2.default.sep).join("/");
  return {
    ok: true,
    projectName: proj.projectName,
    absPath,
    relInProject,
    workspacePath: `Projects/${proj.projectName}/${relInProject}`
  };
}
function collectFilesRecursive(baseDir, currentDir, projectName, out) {
  if (!import_node_fs2.default.existsSync(currentDir)) return;
  const entries = import_node_fs2.default.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name.startsWith(".env")) {
      continue;
    }
    const abs = import_node_path2.default.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursive(baseDir, abs, projectName, out);
    } else if (entry.isFile()) {
      const stat = import_node_fs2.default.statSync(abs);
      const relInProject = import_node_path2.default.relative(baseDir, abs).split(import_node_path2.default.sep).join("/");
      out.push({
        name: entry.name,
        path: relInProject,
        workspacePath: `Projects/${projectName}/${relInProject}`,
        sizeBytes: stat.size,
        extension: import_node_path2.default.extname(entry.name).toLowerCase(),
        modifiedAt: stat.mtime.toISOString()
      });
    }
  }
}
function isTestFilePath(filePath) {
  return /\.(test|spec)\.(ts|js|mjs|cjs)$/i.test(filePath);
}
function detectEntryScript(files) {
  const preferred = [
    "index.ts",
    "index.js",
    "index.mjs",
    "main.ts",
    "main.js",
    "app.ts",
    "app.js",
    "src/index.ts",
    "src/index.js",
    "server.ts",
    "server.js"
  ];
  for (const candidate of preferred) {
    if (files.some((f) => f.path === candidate)) return candidate;
  }
  const anyScript = files.find((f) => /\.(ts|js|mjs)$/i.test(f.path) && !isTestFilePath(f.path));
  return anyScript ? anyScript.path : null;
}
function listProjects() {
  ensureProjectsRoot();
  const entries = import_node_fs2.default.readdirSync(PROJECTS_DIR, { withFileTypes: true });
  const projects = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const absDir = import_node_path2.default.join(PROJECTS_DIR, entry.name);
    const stat = import_node_fs2.default.statSync(absDir);
    const files = [];
    collectFilesRecursive(absDir, absDir, entry.name, files);
    const latestMtime = files.reduce(
      (max, f) => f.modifiedAt > max ? f.modifiedAt : max,
      stat.mtime.toISOString()
    );
    projects.push({
      name: entry.name,
      relPath: `Projects/${entry.name}`,
      fileCount: files.length,
      hasHtmlPreview: files.some((f) => f.path === "index.html"),
      hasTests: files.some((f) => isTestFilePath(f.path)),
      entryScript: detectEntryScript(files),
      modifiedAt: latestMtime
    });
  }
  projects.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return projects;
}
function deleteProjectSafely(projectName) {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  if (!import_node_fs2.default.existsSync(proj.absDir)) {
    return { ok: false, error: `Project "${proj.projectName}" does not exist.` };
  }
  const stat = import_node_fs2.default.statSync(proj.absDir);
  if (!stat.isDirectory()) {
    return { ok: false, error: `"${proj.projectName}" is not a project directory.` };
  }
  import_node_fs2.default.rmSync(proj.absDir, { recursive: true, force: false });
  return { ok: true, projectName: proj.projectName, relDir: proj.relDir };
}
function listProjectFiles(projectName) {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  if (!import_node_fs2.default.existsSync(proj.absDir)) {
    return { ok: false, error: `Project "${proj.projectName}" does not exist.` };
  }
  const files = [];
  collectFilesRecursive(proj.absDir, proj.absDir, proj.projectName, files);
  files.sort((a, b) => a.path.localeCompare(b.path));
  const stat = import_node_fs2.default.statSync(proj.absDir);
  return {
    ok: true,
    project: {
      name: proj.projectName,
      relPath: proj.relDir,
      fileCount: files.length,
      hasHtmlPreview: files.some((f) => f.path === "index.html"),
      hasTests: files.some((f) => isTestFilePath(f.path)),
      entryScript: detectEntryScript(files),
      modifiedAt: stat.mtime.toISOString()
    },
    files
  };
}
function readProjectFile(projectName, relativePath) {
  const resolved = resolveProjectFilePath(projectName, relativePath);
  if (!resolved.ok) return resolved;
  if (!import_node_fs2.default.existsSync(resolved.absPath) || !import_node_fs2.default.statSync(resolved.absPath).isFile()) {
    return { ok: false, error: `File "${resolved.relInProject}" not found.` };
  }
  const stat = import_node_fs2.default.statSync(resolved.absPath);
  if (stat.size > MAX_FILE_BYTES) {
    return { ok: false, error: `File exceeds ${MAX_FILE_BYTES / 1024}KB read limit.` };
  }
  const content = import_node_fs2.default.readFileSync(resolved.absPath, "utf8");
  return { ok: true, path: resolved.relInProject, content, sizeBytes: stat.size };
}
function writeProjectFile(projectName, relativePath, content) {
  if (Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) {
    return { ok: false, error: `File content exceeds ${MAX_FILE_BYTES / 1024}KB limit.` };
  }
  const resolved = resolveProjectFilePath(projectName, relativePath);
  if (!resolved.ok) return resolved;
  import_node_fs2.default.mkdirSync(import_node_path2.default.dirname(resolved.absPath), { recursive: true });
  import_node_fs2.default.writeFileSync(resolved.absPath, content, "utf8");
  const sizeBytes = Buffer.byteLength(content, "utf8");
  return {
    ok: true,
    path: resolved.relInProject,
    workspacePath: resolved.workspacePath,
    sizeBytes
  };
}
function deleteProjectFile(projectName, relativePath) {
  const resolved = resolveProjectFilePath(projectName, relativePath);
  if (!resolved.ok) return resolved;
  if (!import_node_fs2.default.existsSync(resolved.absPath) || !import_node_fs2.default.statSync(resolved.absPath).isFile()) {
    return { ok: false, error: `File "${resolved.relInProject}" not found.` };
  }
  import_node_fs2.default.unlinkSync(resolved.absPath);
  return { ok: true, path: resolved.relInProject };
}
function patchProjectFile(params) {
  const { projectName, filePath, targetText, replacementText, replaceAll = false } = params;
  if (!targetText) {
    return { ok: false, error: "targetText must not be empty." };
  }
  const readRes = readProjectFile(projectName, filePath);
  if (!readRes.ok) return readRes;
  const occurrences = readRes.content.split(targetText).length - 1;
  if (occurrences === 0) {
    return {
      ok: false,
      error: `targetText was not found in "${readRes.path}". Read the file first to copy exact lines.`
    };
  }
  if (occurrences > 1 && !replaceAll) {
    return {
      ok: false,
      error: `targetText matched ${occurrences} locations in "${readRes.path}". Provide more surrounding context or set replaceAll=true.`
    };
  }
  const firstIdx = readRes.content.indexOf(targetText);
  const startLine = readRes.content.slice(0, firstIdx).split("\n").length;
  const nextContent = replaceAll ? readRes.content.split(targetText).join(replacementText) : readRes.content.slice(0, firstIdx) + replacementText + readRes.content.slice(firstIdx + targetText.length);
  const writeRes = writeProjectFile(projectName, readRes.path, nextContent);
  if (!writeRes.ok) return writeRes;
  return {
    ok: true,
    projectName: sanitizeProjectName(projectName),
    path: writeRes.path,
    replacements: replaceAll ? occurrences : 1,
    startLine,
    sizeBytes: writeRes.sizeBytes
  };
}
function searchCodebase(params) {
  const query = params.query.trim();
  if (!query) {
    return { ok: false, error: "Search query is required." };
  }
  const listed = listProjectFiles(params.projectName);
  if (!listed.ok) return listed;
  const proj = resolveProjectDir(params.projectName);
  if (!proj.ok) return proj;
  const maxResults = Math.min(100, Math.max(1, params.maxResults ?? 40));
  const needle = params.caseSensitive ? query : query.toLowerCase();
  const matches = [];
  for (const f of listed.files) {
    if (f.sizeBytes > MAX_FILE_BYTES) continue;
    if (/\.(png|jpg|jpeg|gif|webp|ico|woff|woff2|pdf|zip)$/i.test(f.path)) continue;
    const abs = import_node_path2.default.join(proj.absDir, f.path);
    let content = "";
    try {
      content = import_node_fs2.default.readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      const hay = params.caseSensitive ? lineText : lineText.toLowerCase();
      if (hay.includes(needle)) {
        matches.push({
          file: f.path,
          line: i + 1,
          snippet: lineText.trim().slice(0, 180)
        });
        if (matches.length >= maxResults) {
          return {
            ok: true,
            projectName: proj.projectName,
            query,
            totalMatches: matches.length,
            matches
          };
        }
      }
    }
  }
  return {
    ok: true,
    projectName: proj.projectName,
    query,
    totalMatches: matches.length,
    matches
  };
}
async function deepAuditProject(projectName) {
  const startedAt = Date.now();
  const listed = listProjectFiles(projectName);
  if (!listed.ok) return listed;
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  const findings = [];
  const languages = {};
  let totalLines = 0;
  for (const f of listed.files) {
    const ext = f.extension || "other";
    languages[ext] = (languages[ext] ?? 0) + 1;
    if (f.sizeBytes > MAX_FILE_BYTES) continue;
    if (/\.(png|jpg|jpeg|gif|webp|ico|pdf|zip)$/i.test(f.path)) continue;
    const abs = import_node_path2.default.join(proj.absDir, f.path);
    const code = import_node_fs2.default.readFileSync(abs, "utf8");
    const lines = code.split("\n");
    totalLines += lines.length;
    if (ext === ".json") {
      try {
        JSON.parse(code);
      } catch (err) {
        findings.push({
          file: f.path,
          line: 1,
          severity: "error",
          category: "syntax",
          message: err instanceof Error ? err.message : "Invalid JSON syntax"
        });
      }
      continue;
    }
    if (ext === ".html" || ext === ".htm") {
      const assetRefRe = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
      let m;
      while ((m = assetRefRe.exec(code)) !== null) {
        const ref = m[1].trim();
        if (!ref || ref.startsWith("http://") || ref.startsWith("https://") || ref.startsWith("#") || ref.startsWith("mailto:") || ref.startsWith("data:")) {
          continue;
        }
        if (/^javascript:/i.test(ref)) {
          const line = code.slice(0, m.index).split("\n").length;
          findings.push({
            file: f.path,
            line,
            severity: "error",
            category: "security",
            message: `Blocked unsafe javascript: URI in attribute ("${ref.slice(0, 40)}").`
          });
          continue;
        }
        const cleanRef = ref.split("?")[0].split("#")[0];
        const baseRel = import_node_path2.default.posix.dirname(f.path);
        const joined = baseRel === "." ? cleanRef : import_node_path2.default.posix.join(baseRel, cleanRef);
        const resolvedAsset = resolveProjectFilePath(proj.projectName, joined);
        if (!resolvedAsset.ok || !import_node_fs2.default.existsSync(resolvedAsset.absPath)) {
          const line = code.slice(0, m.index).split("\n").length;
          findings.push({
            file: f.path,
            line,
            severity: "error",
            category: "asset",
            message: `Referenced local asset "${ref}" does not exist in this project.`
          });
        }
      }
      continue;
    }
    if ([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"].includes(ext)) {
      const loader = ext === ".mjs" || ext === ".cjs" ? "js" : ext.slice(1);
      try {
        await (0, import_esbuild.transform)(code, { loader, sourcefile: f.path });
      } catch (err) {
        const e = err;
        if (Array.isArray(e.errors) && e.errors.length > 0) {
          for (const item of e.errors) {
            findings.push({
              file: f.path,
              line: item.location?.line ?? 1,
              severity: "error",
              category: "syntax",
              message: item.text ?? "Syntax error"
            });
          }
        } else {
          findings.push({
            file: f.path,
            line: 1,
            severity: "error",
            category: "syntax",
            message: e.message ?? "Parse error"
          });
        }
      }
      lines.forEach((lineText, idx) => {
        const lineNum = idx + 1;
        if (/<=\s*[a-zA-Z0-9_$.]+\.length\b/.test(lineText)) {
          findings.push({
            file: f.path,
            line: lineNum,
            severity: "error",
            category: "logic",
            message: "Potential off-by-one loop boundary (`<= .length`). Use `< .length`."
          });
        }
        if (/\beval\s*\(|new\s+Function\s*\(/.test(lineText)) {
          findings.push({
            file: f.path,
            line: lineNum,
            severity: "warning",
            category: "security",
            message: "Avoid dynamic code evaluation (`eval` / `new Function`)."
          });
        }
        if (/AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}/.test(lineText)) {
          findings.push({
            file: f.path,
            line: lineNum,
            severity: "error",
            category: "security",
            message: "Possible hardcoded API secret detected in source file."
          });
        }
        if (/\.innerHTML\s*=/.test(lineText)) {
          findings.push({
            file: f.path,
            line: lineNum,
            severity: "warning",
            category: "security",
            message: "Direct `.innerHTML` assignment \u2014 prefer `.textContent` or safe DOM creation for dynamic values."
          });
        }
      });
    }
  }
  const errorCount = findings.filter((f) => f.severity === "error").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;
  return {
    ok: true,
    report: {
      projectName: proj.projectName,
      ok: errorCount === 0,
      totalFiles: listed.files.length,
      totalLines,
      errorCount,
      warningCount,
      languages,
      findings: findings.slice(0, 80),
      durationMs: Date.now() - startedAt
    }
  };
}
function scaffoldProjectFiles(params) {
  const sanitized = sanitizeProjectName(params.projectName);
  const proj = resolveProjectDir(sanitized);
  if (!proj.ok) return proj;
  if (!Array.isArray(params.files) || params.files.length === 0) {
    return { ok: false, error: "At least one file is required to scaffold a project." };
  }
  if (params.files.length > MAX_SCAFFOLD_FILES) {
    return { ok: false, error: `Maximum ${MAX_SCAFFOLD_FILES} files per scaffold call.` };
  }
  const validated = [];
  for (const file of params.files) {
    if (typeof file.path !== "string" || typeof file.content !== "string") {
      return { ok: false, error: "Every file entry must have string path and content." };
    }
    if (Buffer.byteLength(file.content, "utf8") > MAX_FILE_BYTES) {
      return { ok: false, error: `File "${file.path}" exceeds 512KB size limit.` };
    }
    const resolved = resolveProjectFilePath(proj.projectName, file.path);
    if (!resolved.ok) return resolved;
    validated.push({
      absPath: resolved.absPath,
      relInProject: resolved.relInProject,
      content: file.content
    });
  }
  import_node_fs2.default.mkdirSync(proj.absDir, { recursive: true });
  const writtenFiles = [];
  for (const item of validated) {
    import_node_fs2.default.mkdirSync(import_node_path2.default.dirname(item.absPath), { recursive: true });
    import_node_fs2.default.writeFileSync(item.absPath, item.content, "utf8");
    writtenFiles.push(item.relInProject);
  }
  const hasHtmlPreview = import_node_fs2.default.existsSync(import_node_path2.default.join(proj.absDir, "index.html"));
  return {
    ok: true,
    projectName: proj.projectName,
    relDir: proj.relDir,
    writtenFiles,
    hasHtmlPreview,
    previewUrl: hasHtmlPreview ? `/api/projects/${encodeURIComponent(proj.projectName)}/preview/index.html` : null
  };
}
function getLocalTsxCliPath() {
  const candidate = import_node_path2.default.resolve(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
  if (import_node_fs2.default.existsSync(candidate)) return candidate;
  return null;
}
function buildScrubbedEnv(projectAbsDir) {
  return {
    PATH: process.env.PATH ?? "",
    NODE_ENV: "development",
    HOME: projectAbsDir,
    LANG: "en_US.UTF-8"
  };
}
async function runProjectTestsSafely(projectName) {
  const startedAt = Date.now();
  const listed = listProjectFiles(projectName);
  if (!listed.ok) {
    return {
      ok: false,
      mode: "tests",
      exitCode: 1,
      stdout: "",
      stderr: listed.error,
      durationMs: Date.now() - startedAt
    };
  }
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) {
    return {
      ok: false,
      mode: "tests",
      exitCode: 1,
      stdout: "",
      stderr: proj.error,
      durationMs: Date.now() - startedAt
    };
  }
  const testFiles = listed.files.filter((f) => isTestFilePath(f.path)).map((f) => f.path);
  if (testFiles.length === 0) {
    return {
      ok: false,
      mode: "tests",
      exitCode: 1,
      stdout: "",
      stderr: "No *.test.ts / *.test.js test files found in this project. Ask VSmart AI to add unit tests!",
      durationMs: Date.now() - startedAt,
      testFiles: []
    };
  }
  const absTestPaths = testFiles.map((rel) => import_node_path2.default.join(proj.absDir, rel));
  const hasTsTests = testFiles.some((f) => f.endsWith(".ts"));
  const tsxCli = hasTsTests ? getLocalTsxCliPath() : null;
  if (hasTsTests && !tsxCli) {
    return {
      ok: false,
      mode: "tests",
      exitCode: 1,
      stdout: "",
      stderr: "TypeScript test runner (tsx) is unavailable on host.",
      durationMs: Date.now() - startedAt,
      testFiles
    };
  }
  const args = hasTsTests && tsxCli ? [tsxCli, "--test", ...absTestPaths] : ["--test", ...absTestPaths];
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, args, {
      cwd: proj.absDir,
      timeout: TEST_TIMEOUT_MS,
      maxBuffer: RUN_MAX_BUFFER,
      env: buildScrubbedEnv(proj.absDir),
      windowsHide: true
    });
    return {
      ok: true,
      mode: "tests",
      exitCode: 0,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      durationMs: Date.now() - startedAt,
      testFiles
    };
  } catch (err) {
    const execErr = err;
    return {
      ok: false,
      mode: "tests",
      exitCode: typeof execErr.code === "number" ? execErr.code : 1,
      stdout: execErr.stdout?.trim() ?? "",
      stderr: execErr.killed ? `Tests timed out after ${TEST_TIMEOUT_MS / 1e3}s.` : execErr.stderr?.trim() || execErr.message || "Test run failed.",
      durationMs: Date.now() - startedAt,
      testFiles
    };
  }
}
async function runProjectSafely(params) {
  if (params.mode === "tests") {
    return runProjectTestsSafely(params.projectName);
  }
  const startedAt = Date.now();
  const listed = listProjectFiles(params.projectName);
  if (!listed.ok) {
    return {
      ok: false,
      mode: "syntax_check",
      exitCode: 1,
      stdout: "",
      stderr: listed.error,
      durationMs: Date.now() - startedAt
    };
  }
  const proj = resolveProjectDir(params.projectName);
  if (!proj.ok) {
    return {
      ok: false,
      mode: "syntax_check",
      exitCode: 1,
      stdout: "",
      stderr: proj.error,
      durationMs: Date.now() - startedAt
    };
  }
  if (params.mode === "syntax_check") {
    const checks = [];
    for (const f of listed.files) {
      if (!/\.(ts|tsx|js|jsx|mjs|json)$/i.test(f.path)) continue;
      const abs = import_node_path2.default.join(proj.absDir, f.path);
      const code = import_node_fs2.default.readFileSync(abs, "utf8");
      if (f.extension === ".json") {
        try {
          JSON.parse(code);
          checks.push({ file: f.path, ok: true });
        } catch (err) {
          checks.push({
            file: f.path,
            ok: false,
            error: err instanceof Error ? err.message : "Invalid JSON"
          });
        }
        continue;
      }
      const loader = f.extension === ".mjs" ? "js" : f.extension.slice(1);
      try {
        await (0, import_esbuild.transform)(code, { loader, sourcefile: f.path });
        checks.push({ file: f.path, ok: true });
      } catch (err) {
        checks.push({
          file: f.path,
          ok: false,
          error: err instanceof Error ? err.message : "Syntax error"
        });
      }
    }
    const allOk = checks.every((c) => c.ok);
    const stdout = checks.length === 0 ? "No JS/TS/JSON files to syntax-check (static HTML/CSS project)." : checks.map((c) => c.ok ? `\u2713 ${c.file}` : `\u2717 ${c.file}: ${c.error}`).join("\n");
    return {
      ok: allOk,
      mode: "syntax_check",
      exitCode: allOk ? 0 : 1,
      stdout,
      stderr: allOk ? "" : "One or more files contain syntax errors.",
      durationMs: Date.now() - startedAt,
      checks
    };
  }
  const targetEntry = params.entryFile?.trim() || listed.project.entryScript;
  if (!targetEntry) {
    return {
      ok: false,
      mode: "node",
      exitCode: 1,
      stdout: "",
      stderr: listed.project.hasHtmlPreview ? "This is a browser web project (index.html). Open Live Preview to run it interactively." : "No runnable .js, .mjs, or .ts entry file found in this project.",
      durationMs: Date.now() - startedAt
    };
  }
  const resolvedEntry = resolveProjectFilePath(proj.projectName, targetEntry);
  if (!resolvedEntry.ok) {
    return {
      ok: false,
      mode: "node",
      exitCode: 1,
      stdout: "",
      stderr: resolvedEntry.error,
      durationMs: Date.now() - startedAt
    };
  }
  if (!import_node_fs2.default.existsSync(resolvedEntry.absPath)) {
    return {
      ok: false,
      mode: "node",
      entryFile: resolvedEntry.relInProject,
      exitCode: 1,
      stdout: "",
      stderr: `Entry file "${resolvedEntry.relInProject}" not found.`,
      durationMs: Date.now() - startedAt
    };
  }
  const ext = import_node_path2.default.extname(resolvedEntry.absPath).toLowerCase();
  if (![".js", ".mjs", ".cjs", ".ts"].includes(ext)) {
    return {
      ok: false,
      mode: "node",
      entryFile: resolvedEntry.relInProject,
      exitCode: 1,
      stdout: "",
      stderr: `Cannot execute "${ext}" files directly. Supported runnable types: .js, .mjs, .cjs, .ts (use Live Preview for .html).`,
      durationMs: Date.now() - startedAt
    };
  }
  const execBin = process.execPath;
  let execArgs = [resolvedEntry.absPath];
  let runMode = "node";
  if (ext === ".ts") {
    const tsxCli = getLocalTsxCliPath();
    if (tsxCli) {
      execArgs = [tsxCli, resolvedEntry.absPath];
      runMode = "tsx";
    } else {
      return {
        ok: false,
        mode: "tsx",
        entryFile: resolvedEntry.relInProject,
        exitCode: 1,
        stdout: "",
        stderr: "TypeScript runner (tsx) not available on host.",
        durationMs: Date.now() - startedAt
      };
    }
  }
  try {
    const { stdout, stderr } = await execFileAsync(execBin, execArgs, {
      cwd: proj.absDir,
      timeout: RUN_TIMEOUT_MS,
      maxBuffer: RUN_MAX_BUFFER,
      env: buildScrubbedEnv(proj.absDir),
      windowsHide: true
    });
    return {
      ok: true,
      mode: runMode,
      entryFile: resolvedEntry.relInProject,
      exitCode: 0,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      durationMs: Date.now() - startedAt
    };
  } catch (err) {
    const execErr = err;
    const stderrText = execErr.killed ? `Execution timed out after ${RUN_TIMEOUT_MS / 1e3}s.` : execErr.stderr?.trim() || execErr.message || "Execution failed.";
    return {
      ok: false,
      mode: runMode,
      entryFile: resolvedEntry.relInProject,
      exitCode: typeof execErr.code === "number" ? execErr.code : 1,
      stdout: execErr.stdout?.trim() ?? "",
      stderr: stderrText,
      durationMs: Date.now() - startedAt
    };
  }
}
function exportProjectBundle(projectName, format = "json") {
  const listed = listProjectFiles(projectName);
  if (!listed.ok) return listed;
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  if (format === "html" && listed.project.hasHtmlPreview) {
    const indexRead = readProjectFile(proj.projectName, "index.html");
    if (indexRead.ok) {
      let bundled = indexRead.content;
      bundled = bundled.replace(
        /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
        (fullTag, href) => {
          if (/^(https?:|\/\/)/i.test(href)) return fullTag;
          const css = readProjectFile(proj.projectName, href.split("?")[0]);
          if (!css.ok) return fullTag;
          return `<style>
${css.content}
</style>`;
        }
      );
      bundled = bundled.replace(
        /<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
        (fullTag, src) => {
          if (/^(https?:|\/\/)/i.test(src)) return fullTag;
          const js = readProjectFile(proj.projectName, src.split("?")[0]);
          if (!js.ok) return fullTag;
          const safeJs = js.content.replace(/<\/script>/gi, "<\\/script>");
          return `<script>
${safeJs}
</script>`;
        }
      );
      return {
        ok: true,
        filename: `${proj.projectName}.html`,
        mimeType: "text/html; charset=utf-8",
        content: bundled
      };
    }
  }
  const filesPayload = [];
  for (const f of listed.files) {
    const res = readProjectFile(proj.projectName, f.path);
    if (res.ok) {
      filesPayload.push({ path: res.path, content: res.content });
    }
  }
  return {
    ok: true,
    filename: `${proj.projectName}-bundle.json`,
    mimeType: "application/json; charset=utf-8",
    content: JSON.stringify(
      {
        projectName: proj.projectName,
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        files: filesPayload
      },
      null,
      2
    )
  };
}
var CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let crc = 4294967295;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 255] ^ crc >>> 8;
  }
  return (crc ^ 4294967295) >>> 0;
}
function toDosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  return {
    dosTime: (hours & 31) << 11 | (minutes & 63) << 5 | seconds & 31,
    dosDate: (year - 1980 & 127) << 9 | (month & 15) << 5 | day & 31
  };
}
function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    const cleanName = entry.path.replace(/^\/+/, "").replace(/\\/g, "/");
    const nameBuf = Buffer.from(cleanName, "utf8");
    const raw = entry.data;
    const checksum = crc32(raw);
    const deflated = (0, import_node_zlib.deflateRawSync)(raw);
    const useDeflate = deflated.length < raw.length;
    const compressed = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const { dosTime, dosDate } = toDosDateTime(entry.mtime ?? /* @__PURE__ */ new Date());
    const flags = 2048;
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(67324752, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(flags, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuf, compressed);
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(33639248, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(flags, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }
  const centralDirSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(101010256, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, ...centralParts, eocd]);
}
function exportProjectZip(projectName) {
  const listed = listProjectFiles(projectName);
  if (!listed.ok) return listed;
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  const entries = [];
  for (const f of listed.files) {
    const resolved = resolveProjectFilePath(proj.projectName, f.path);
    if (!resolved.ok || !import_node_fs2.default.existsSync(resolved.absPath)) continue;
    const stat = import_node_fs2.default.statSync(resolved.absPath);
    if (!stat.isFile()) continue;
    entries.push({
      path: `${proj.projectName}/${f.path}`,
      data: import_node_fs2.default.readFileSync(resolved.absPath),
      mtime: stat.mtime
    });
  }
  return {
    ok: true,
    filename: `${proj.projectName}.zip`,
    mimeType: "application/zip",
    buffer: buildZipBuffer(entries),
    fileCount: entries.length
  };
}
var PREVIEW_MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};
function getPreviewMimeType(filePath) {
  const ext = import_node_path2.default.extname(filePath).toLowerCase();
  return PREVIEW_MIME_TYPES[ext] ?? "application/octet-stream";
}

// server/services/contextManager.ts
var BASE_WRITABLE_DIR2 = process.env.VSMART_USER_DATA_DIR?.trim() ? import_node_path3.default.resolve(process.env.VSMART_USER_DATA_DIR.trim()) : process.cwd();
var DATA_DIR2 = import_node_path3.default.resolve(BASE_WRITABLE_DIR2, "server", "data");
var CONTEXT_STORE_PATH = import_node_path3.default.join(DATA_DIR2, "vsmart_context.json");
var MAX_SESSIONS = 60;
var MAX_PROJECTS = 60;
var MAX_COMPLETED_OPS = 20;
var MAX_KEY_FILES = 30;
function emptyStore() {
  return { sessions: {}, projects: {} };
}
function readContextStore() {
  try {
    if (!import_node_fs3.default.existsSync(CONTEXT_STORE_PATH)) {
      return emptyStore();
    }
    const raw = import_node_fs3.default.readFileSync(CONTEXT_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return {
      sessions: parsed && typeof parsed.sessions === "object" && parsed.sessions ? parsed.sessions : {},
      projects: parsed && typeof parsed.projects === "object" && parsed.projects ? parsed.projects : {}
    };
  } catch {
    return emptyStore();
  }
}
function writeContextStore(store) {
  import_node_fs3.default.mkdirSync(DATA_DIR2, { recursive: true });
  const sessionEntries = Object.entries(store.sessions).sort(
    (a, b) => (b[1].updatedAt || "").localeCompare(a[1].updatedAt || "")
  );
  const projectEntries = Object.entries(store.projects).sort(
    (a, b) => (b[1].updatedAt || "").localeCompare(a[1].updatedAt || "")
  );
  const bounded = {
    sessions: Object.fromEntries(sessionEntries.slice(0, MAX_SESSIONS)),
    projects: Object.fromEntries(projectEntries.slice(0, MAX_PROJECTS))
  };
  const tmpPath = `${CONTEXT_STORE_PATH}.tmp`;
  import_node_fs3.default.writeFileSync(tmpPath, JSON.stringify(bounded, null, 2), "utf8");
  import_node_fs3.default.renameSync(tmpPath, CONTEXT_STORE_PATH);
}
function sanitizeSessionId(raw) {
  const cleaned = String(raw ?? "default").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return cleaned || "default";
}
function getSessionContext(sessionId) {
  const sid = sanitizeSessionId(sessionId);
  const store = readContextStore();
  return store.sessions[sid] ?? {
    sessionId: sid,
    completedOperations: [],
    answeredPreferences: {},
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function getProjectContext(projectName) {
  if (!projectName?.trim()) return null;
  const slug = sanitizeProjectName(projectName);
  if (!slug) return null;
  const store = readContextStore();
  return store.projects[slug] ?? null;
}
function listProjectContexts() {
  const store = readContextStore();
  return Object.values(store.projects).sort(
    (a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
}
function clearSessionContext(sessionId) {
  const sid = sanitizeSessionId(sessionId);
  const store = readContextStore();
  if (!store.sessions[sid]) return false;
  delete store.sessions[sid];
  writeContextStore(store);
  return true;
}
var EDITOR_PATTERNS = [
  { regex: /\b(android\s*studio)\b/i, id: "android_studio", name: "Android Studio" },
  { regex: /\b(visual\s*studio\s*code|vs\s*code|vscode)\b/i, id: "vscode", name: "VS Code" },
  { regex: /\b(cursor\s*(?:ide|editor)?)\b/i, id: "cursor", name: "Cursor" },
  { regex: /\b(windsurf)\b/i, id: "windsurf", name: "Windsurf" },
  { regex: /\b(sublime\s*text|sublime)\b/i, id: "sublime", name: "Sublime Text" },
  { regex: /\b(webstorm)\b/i, id: "webstorm", name: "WebStorm" },
  { regex: /\b(pycharm)\b/i, id: "pycharm", name: "PyCharm" },
  { regex: /\b(intellij)\b/i, id: "intellij", name: "IntelliJ IDEA" },
  { regex: /\b(code\s*studio|vsmart\s*studio|built[-\s]?in\s*editor|in[-\s]?app\s*editor)\b/i, id: "vsmart_code_studio", name: "VSmart Code Studio" },
  { regex: /\b(notepad\+\+|notepadpp)\b/i, id: "notepadpp", name: "Notepad++" }
];
var FRAMEWORK_PATTERNS = [
  { regex: /\b(android|kotlin|jetpack\s*compose|apk|gradle)\b/i, label: "Android / Kotlin", type: "android" },
  { regex: /\b(flutter|dart)\b/i, label: "Flutter / Dart", type: "flutter" },
  { regex: /\b(react\s*native|expo)\b/i, label: "React Native", type: "android" },
  { regex: /\b(next\.?js)\b/i, label: "Next.js", type: "web" },
  { regex: /\b(react|vite)\b/i, label: "React / Vite", type: "web" },
  { regex: /\b(vue|nuxt)\b/i, label: "Vue", type: "web" },
  { regex: /\b(django|fastapi|flask|python)\b/i, label: "Python", type: "python" },
  { regex: /\b(express|node\.?js|typescript)\b/i, label: "Node.js / TypeScript", type: "node" },
  { regex: /\b(electron)\b/i, label: "Electron", type: "desktop" },
  { regex: /\b(html|css|javascript|website|web\s*app|portfolio|landing\s*page|dashboard|calculator|game)\b/i, label: "HTML / CSS / JS", type: "web" }
];
function detectEditorInText(text) {
  for (const pat of EDITOR_PATTERNS) {
    if (pat.regex.test(text)) {
      return { id: pat.id, name: pat.name };
    }
  }
  return null;
}
function detectFrameworkInText(text) {
  for (const pat of FRAMEWORK_PATTERNS) {
    if (pat.regex.test(text)) {
      return { label: pat.label, type: pat.type };
    }
  }
  return null;
}
function extractExplicitProjectName(text) {
  const patterns = [
    /(?:project(?:\s+name)?|app(?:\s+name)?|folder(?:\s+name)?|website(?:\s+name)?)\s*(?:is|called|named|ka\s+naam|name\s*[:=]|[:=])\s*["'`]?([a-zA-Z0-9][a-zA-Z0-9_-]{1,40})["'`]?/i,
    /(?:naam|name)\s+["'`]([a-zA-Z0-9][a-zA-Z0-9_-]{1,40})["'`]/i,
    /["'`]([a-zA-Z0-9][a-zA-Z0-9_-]{2,36})["'`]\s+(?:project|app|folder|website)\b/i,
    /\b(?:in|for|update|fix|open|audit|test)\s+project\s+["'`]?([a-zA-Z0-9][a-zA-Z0-9_-]{1,40})["'`]?/i
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (match?.[1]) {
      const candidate = match[1].trim();
      if (!/^(the|this|that|new|my|ek|ye|mera|code|web|app|android|react|html|css|js|file)$/i.test(candidate)) {
        const sanitized = sanitizeProjectName(candidate);
        if (sanitized) return sanitized;
      }
    }
  }
  return null;
}
function resolvePreferredEditorFromContext(sessionId, userMessage, activeProjectName) {
  const inline = detectEditorInText(userMessage);
  if (inline) {
    return { editorId: inline.id, editorName: inline.name, source: "message" };
  }
  const projCtx = getProjectContext(activeProjectName);
  if (projCtx?.preferredEditorId && projCtx.preferredEditorName) {
    return {
      editorId: projCtx.preferredEditorId,
      editorName: projCtx.preferredEditorName,
      source: "project_context"
    };
  }
  const sessCtx = getSessionContext(sessionId);
  if (sessCtx.preferredEditorId && sessCtx.preferredEditorName) {
    return {
      editorId: sessCtx.preferredEditorId,
      editorName: sessCtx.preferredEditorName,
      source: "session_context"
    };
  }
  return null;
}
function resolvePreferredApp(sessionId, category, activeProjectName) {
  const normCat = category.trim().toLowerCase();
  if (normCat === "code_editor" || normCat === "editor") {
    const editorMatch = resolvePreferredEditorFromContext(sessionId, "", activeProjectName);
    if (editorMatch && editorMatch.source !== "message") {
      return {
        appId: editorMatch.editorId,
        appName: editorMatch.editorName,
        source: editorMatch.source
      };
    }
  }
  const sessCtx = getSessionContext(sessionId);
  if (normCat === "browser" && sessCtx.preferredBrowserId && sessCtx.preferredBrowserName) {
    return {
      appId: sessCtx.preferredBrowserId,
      appName: sessCtx.preferredBrowserName,
      source: "session_context"
    };
  }
  const saved = sessCtx.preferredApps?.[normCat];
  if (saved?.appId && saved?.appName) {
    return {
      appId: saved.appId,
      appName: saved.appName,
      source: "session_context"
    };
  }
  return null;
}
function setPreferredApp(sessionId, category, appId, appName, activeProjectName) {
  const normCat = category.trim().toLowerCase();
  const patch = {
    activeProjectName,
    preferredAppCategory: normCat,
    preferredAppId: appId,
    preferredAppName: appName
  };
  if (normCat === "code_editor" || normCat === "editor") {
    patch.preferredEditorId = appId;
    patch.preferredEditorName = appName;
  } else if (normCat === "browser") {
    patch.preferredBrowserId = appId;
    patch.preferredBrowserName = appName;
  }
  return updateSessionContext(sessionId, patch).session;
}
function updateSessionContext(sessionId, patch) {
  const sid = sanitizeSessionId(sessionId);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const store = readContextStore();
  const session = store.sessions[sid] ?? {
    sessionId: sid,
    completedOperations: [],
    answeredPreferences: {},
    updatedAt: now
  };
  if (patch.activeProjectName?.trim()) {
    const slug = sanitizeProjectName(patch.activeProjectName);
    if (slug) {
      session.activeProjectSlug = slug;
      session.activeProjectName = slug;
    }
  }
  if (patch.preferredEditorId) {
    session.preferredEditorId = patch.preferredEditorId.trim();
    session.answeredPreferences.editor = patch.preferredEditorName || patch.preferredEditorId;
  }
  if (patch.preferredEditorName) {
    session.preferredEditorName = patch.preferredEditorName.trim();
    session.answeredPreferences.editor = patch.preferredEditorName.trim();
  }
  if (patch.preferredBrowserId) {
    session.preferredBrowserId = patch.preferredBrowserId.trim();
    session.answeredPreferences.browser = patch.preferredBrowserName || patch.preferredBrowserId;
  }
  if (patch.preferredBrowserName) {
    session.preferredBrowserName = patch.preferredBrowserName.trim();
    session.answeredPreferences.browser = patch.preferredBrowserName.trim();
  }
  if (patch.preferredAppCategory && patch.preferredAppId && patch.preferredAppName) {
    const normCat = patch.preferredAppCategory.trim().toLowerCase().slice(0, 40);
    session.preferredApps = {
      ...session.preferredApps ?? {},
      [normCat]: {
        appId: patch.preferredAppId.trim(),
        appName: patch.preferredAppName.trim(),
        updatedAt: now
      }
    };
    session.answeredPreferences[`app_${normCat}`] = patch.preferredAppName.trim();
  }
  if (typeof patch.preferredBrowserMode === "boolean") {
    session.preferredBrowserMode = patch.preferredBrowserMode;
    session.answeredPreferences.open_in_browser = patch.preferredBrowserMode ? "yes" : "no";
  }
  if (patch.lastFramework) {
    session.lastFramework = patch.lastFramework.trim();
    session.answeredPreferences.framework = patch.lastFramework.trim();
  }
  if (patch.lastIntent) {
    session.lastIntent = patch.lastIntent.trim().slice(0, 240);
  }
  if (patch.lastError === null) {
    delete session.lastError;
  } else if (patch.lastError) {
    session.lastError = patch.lastError.trim().slice(0, 300);
  }
  if (patch.completedOperation?.trim()) {
    const op = patch.completedOperation.trim().slice(0, 140);
    session.completedOperations = [
      ...session.completedOperations.filter((item) => item !== op),
      op
    ].slice(-MAX_COMPLETED_OPS);
  }
  if (patch.preferenceKey && patch.preferenceValue) {
    session.answeredPreferences[patch.preferenceKey.trim().slice(0, 48)] = patch.preferenceValue.trim().slice(0, 160);
  }
  session.updatedAt = now;
  store.sessions[sid] = session;
  let project = null;
  const projectSlug = session.activeProjectSlug;
  if (projectSlug) {
    project = store.projects[projectSlug] ?? {
      slug: projectSlug,
      name: projectSlug,
      keyFiles: [],
      notes: {},
      updatedAt: now
    };
    if (patch.lastFramework) project.framework = patch.lastFramework.trim();
    if (patch.projectType) project.projectType = patch.projectType;
    if (patch.preferredEditorId) project.preferredEditorId = patch.preferredEditorId.trim();
    if (patch.preferredEditorName) project.preferredEditorName = patch.preferredEditorName.trim();
    if (typeof patch.preferredBrowserMode === "boolean") {
      project.openInBrowser = patch.preferredBrowserMode;
    }
    if (patch.keyFiles && patch.keyFiles.length > 0) {
      const merged = /* @__PURE__ */ new Set([...project.keyFiles, ...patch.keyFiles.map((f) => f.trim()).filter(Boolean)]);
      project.keyFiles = Array.from(merged).slice(-MAX_KEY_FILES);
    }
    if (patch.projectStatus) {
      project.lastStatus = patch.projectStatus;
      if (patch.projectStatus === "verified") {
        project.lastVerifiedAt = now;
        delete project.lastError;
      }
    }
    if (patch.lastError === null) {
      delete project.lastError;
    } else if (patch.lastError) {
      project.lastError = patch.lastError.trim().slice(0, 300);
    }
    if (patch.projectNoteKey && patch.projectNoteValue) {
      project.notes[patch.projectNoteKey.trim().slice(0, 48)] = patch.projectNoteValue.trim().slice(0, 200);
    }
    project.updatedAt = now;
    store.projects[projectSlug] = project;
  }
  writeContextStore(store);
  return { session, project };
}
function extractAndPersistContextFromUserMessage(sessionId, userMessage, activeProjectHint) {
  const explicitProject = extractExplicitProjectName(userMessage);
  const editor = detectEditorInText(userMessage);
  const framework = detectFrameworkInText(userMessage);
  const wantsBrowser = /\b(browser\s*(?:me|mein|m|in)?\s*(?:open|khol|dikhao|chala|run)|open\s+in\s+browser|live\s+preview)\b/i.test(
    userMessage
  ) ? true : /\b(no\s+browser|without\s+browser|browser\s+nahi)\b/i.test(userMessage) ? false : void 0;
  return updateSessionContext(sessionId, {
    activeProjectName: explicitProject ?? activeProjectHint,
    preferredEditorId: editor?.id,
    preferredEditorName: editor?.name,
    preferredBrowserMode: wantsBrowser,
    lastFramework: framework?.label,
    projectType: framework?.type,
    lastIntent: userMessage.slice(0, 180)
  });
}
function recordToolOutcomeInContext(sessionId, toolName, args, ok, summary, data) {
  const projRaw = (typeof data?.projectName === "string" ? data.projectName : void 0) ?? (typeof args.projectName === "string" ? args.projectName : void 0);
  const filesFromData = [];
  if (Array.isArray(data?.files)) {
    for (const f of data.files) {
      if (typeof f === "string") filesFromData.push(f);
      else if (f && typeof f === "object" && "path" in f && typeof f.path === "string") {
        filesFromData.push(f.path);
      }
    }
  }
  if (typeof args.filePath === "string") filesFromData.push(args.filePath);
  if (typeof data?.filePath === "string") filesFromData.push(data.filePath);
  const editorId = typeof data?.editorId === "string" ? data.editorId : void 0;
  const editorName = typeof data?.editorName === "string" ? data.editorName : void 0;
  let projectStatus;
  if (toolName === "verify_project" || toolName === "run_project_tests") {
    projectStatus = ok ? "verified" : "needs_fixes";
  } else if (toolName === "audit_codebase") {
    const errCount = typeof data?.errorCount === "number" ? data.errorCount : 0;
    projectStatus = ok && errCount === 0 ? "verified" : "needs_fixes";
  } else if (toolName === "scaffold_project") {
    projectStatus = ok ? "created" : "failed";
  } else if (toolName === "patch_project_file" && ok) {
    projectStatus = "active";
  }
  updateSessionContext(sessionId, {
    activeProjectName: projRaw,
    preferredEditorId: editorId,
    preferredEditorName: editorName,
    keyFiles: filesFromData,
    projectStatus,
    completedOperation: ok ? `${toolName}${projRaw ? `(${projRaw})` : ""}` : void 0,
    lastError: ok ? null : `${toolName}: ${summary}`
  });
}
function buildContextPromptBlock(sessionId, activeProjectHint) {
  const session = getSessionContext(sessionId);
  const targetProject = activeProjectHint?.trim() || session.activeProjectName;
  const project = getProjectContext(targetProject);
  const lines = [];
  if (session.activeProjectName) {
    lines.push(`- Active project: ${session.activeProjectName}`);
  }
  if (project?.framework || session.lastFramework) {
    lines.push(`- Known stack/framework: ${project?.framework ?? session.lastFramework}`);
  }
  if (project?.preferredEditorName || session.preferredEditorName) {
    lines.push(
      `- Preferred editor: ${project?.preferredEditorName ?? session.preferredEditorName} (id: ${project?.preferredEditorId ?? session.preferredEditorId})`
    );
  }
  if (typeof (project?.openInBrowser ?? session.preferredBrowserMode) === "boolean") {
    lines.push(
      `- Open in browser preference: ${project?.openInBrowser ?? session.preferredBrowserMode ? "yes" : "no"}`
    );
  }
  if (project?.keyFiles && project.keyFiles.length > 0) {
    lines.push(`- Known project files (${project.keyFiles.length}): ${project.keyFiles.slice(-12).join(", ")}`);
  }
  if (project?.lastStatus) {
    lines.push(`- Project last status: ${project.lastStatus}${project.lastVerifiedAt ? ` (verified ${project.lastVerifiedAt})` : ""}`);
  }
  if (project?.notes && Object.keys(project.notes).length > 0) {
    const noteSummary = Object.entries(project.notes).slice(-8).map(([k, v]) => `${k}=${v}`).join("; ");
    lines.push(`- Saved project facts: ${noteSummary}`);
  }
  if (session.completedOperations.length > 0) {
    lines.push(`- Recent completed actions: ${session.completedOperations.slice(-8).join(" -> ")}`);
  }
  if (project?.lastError || session.lastError) {
    lines.push(`- Last unresolved error: ${project?.lastError ?? session.lastError}`);
  }
  if (lines.length === 0) return "";
  return [
    "ACTIVE TASK & PROJECT CONTEXT (reuse this automatically; NEVER ask the user again for information already present here, and keep separate projects isolated):",
    ...lines
  ].join("\n");
}

// server/services/environmentAnalyzer.ts
var import_node_child_process4 = require("node:child_process");
var import_node_fs6 = __toESM(require("node:fs"), 1);
var import_node_os3 = __toESM(require("node:os"), 1);
var import_node_path6 = __toESM(require("node:path"), 1);
var import_node_util3 = require("node:util");

// server/services/codeEditorService.ts
var import_node_child_process3 = require("node:child_process");
var import_node_fs5 = __toESM(require("node:fs"), 1);
var import_node_os2 = __toESM(require("node:os"), 1);
var import_node_path5 = __toESM(require("node:path"), 1);

// server/services/systemAppsService.ts
var import_node_child_process2 = require("node:child_process");
var import_node_fs4 = __toESM(require("node:fs"), 1);
var import_node_os = __toESM(require("node:os"), 1);
var import_node_path4 = __toESM(require("node:path"), 1);
var import_node_util2 = require("node:util");
var execFileAsync2 = (0, import_node_util2.promisify)(import_node_child_process2.execFile);
var CACHE_TTL_MS = 10 * 6e4;
var cachedApps = [];
var cacheExpiresAt = 0;
var cachedWindowsStartApps = [];
var windowsStartAppsLastFetchedAt = 0;
var pendingWindowsStartAppsPromise = null;
function makeAppId(prefix, name, target) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
  let hash = 0;
  for (let i = 0; i < target.length; i++) {
    hash = hash * 31 + target.charCodeAt(i) >>> 0;
  }
  return `${prefix}_${slug || "app"}_${hash.toString(36)}`;
}
function classifyAppCategory(name, hint = "") {
  const text = `${name} ${hint}`.toLowerCase();
  if (/(chrome|edge|firefox|brave|opera|safari|browser|chromium)/i.test(text)) return "Browsers";
  if (/(code|studio|git|terminal|powershell|cmd|bash|node|python|docker|postman|intellij|pycharm|android|cursor|sublime|vim)/i.test(text)) {
    return "Dev & Tools";
  }
  if (/(word|excel|powerpoint|outlook|notion|obsidian|slack|teams|zoom|whatsapp|telegram|discord|notepad|calc|calendar|mail|office|libreoffice)/i.test(text)) {
    return "Productivity";
  }
  if (/(spotify|vlc|music|video|media|paint|photoshop|gimp|blender|obs|camera|photos|audacity|steam)/i.test(text)) {
    return "Media";
  }
  if (/(settings|explorer|finder|task manager|control panel|snipping|system|monitor|utility|files)/i.test(text)) {
    return "System";
  }
  return "Apps";
}
function walkShortcuts(dir, depth, results) {
  if (depth < 0 || results.length >= 400) return;
  let entries;
  try {
    entries = import_node_fs4.default.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (results.length >= 400) break;
    const fullPath = import_node_path4.default.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkShortcuts(fullPath, depth - 1, results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".lnk")) {
      const base = entry.name.replace(/\.lnk$/i, "").trim();
      if (base && !/(uninstall|remove|readme|help|manual|website|documentation|release notes|license|update\s*check)/i.test(base)) {
        results.push({ name: base, fullPath });
      }
    }
  }
}
function walkWindowsUserPrograms(dir, depth, results) {
  if (depth < 0 || results.length >= 120) return;
  let entries;
  try {
    entries = import_node_fs4.default.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (results.length >= 120) break;
    const fullPath = import_node_path4.default.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (/^(locales|resources|swiftshader|bin|lib|swift|__pycache__|\.)/i.test(entry.name)) continue;
      walkWindowsUserPrograms(fullPath, depth - 1, results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".exe")) {
      const base = entry.name.replace(/\.exe$/i, "").trim();
      if (base && !/(unins|setup|install|update|crashpad|reporter|helper|elevat|squirrel|vcredist|pythonw|pip|node|esbuild)/i.test(
        base
      )) {
        results.push({ name: base, fullPath });
      }
    }
  }
}
function refreshWindowsStartAppsInBackground(force = false) {
  if (process.platform !== "win32") return;
  if (pendingWindowsStartAppsPromise) return;
  if (!force && cachedWindowsStartApps.length > 0 && Date.now() - windowsStartAppsLastFetchedAt < CACHE_TTL_MS) {
    return;
  }
  pendingWindowsStartAppsPromise = (async () => {
    try {
      const { stdout } = await execFileAsync2(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-ExecutionPolicy",
          "Bypass",
          "-Command",
          "Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress"
        ],
        {
          encoding: "utf8",
          timeout: 5e3,
          windowsHide: true,
          maxBuffer: 2 * 1024 * 1024
        }
      );
      if (!stdout?.trim()) return;
      const parsed = JSON.parse(stdout.trim());
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const results = [];
      for (const item of list) {
        const name = typeof item?.Name === "string" ? item.Name.trim() : "";
        const appId = typeof item?.AppID === "string" ? item.AppID.trim() : "";
        if (!name || !appId) continue;
        if (/(uninstall|readme|release notes|documentation|website|manual|help)/i.test(name)) continue;
        results.push({ name, appId });
      }
      if (results.length > 0) {
        cachedWindowsStartApps = results;
        windowsStartAppsLastFetchedAt = Date.now();
        cachedApps = discoverWindowsApps();
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
      }
    } catch {
    } finally {
      pendingWindowsStartAppsPromise = null;
    }
  })();
}
function discoverWindowsStartAppsViaPowerShell() {
  refreshWindowsStartAppsInBackground(false);
  return cachedWindowsStartApps;
}
function discoverWindowsApps() {
  const found = [];
  const seenNames = /* @__PURE__ */ new Set();
  const addApp = (app) => {
    const key = app.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    found.push({
      ...app,
      id: makeAppId("win", app.name, app.launchTarget)
    });
  };
  const startMenuDirs = [
    import_node_path4.default.join(process.env.PROGRAMDATA || "C:\\ProgramData", "Microsoft", "Windows", "Start Menu", "Programs"),
    process.env.APPDATA ? import_node_path4.default.join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs") : ""
  ].filter(Boolean);
  const shortcuts = [];
  for (const dir of startMenuDirs) {
    if (import_node_fs4.default.existsSync(dir)) {
      walkShortcuts(dir, 4, shortcuts);
    }
  }
  for (const sc of shortcuts) {
    addApp({
      name: sc.name,
      category: classifyAppCategory(sc.name),
      platform: "win32",
      source: "Start Menu",
      launchTarget: sc.fullPath,
      launchKind: "windows_shortcut"
    });
  }
  const desktopDirs = [
    import_node_path4.default.join(import_node_os.default.homedir(), "Desktop"),
    process.env.OneDrive ? import_node_path4.default.join(process.env.OneDrive, "Desktop") : "",
    process.env.PUBLIC ? import_node_path4.default.join(process.env.PUBLIC, "Desktop") : ""
  ].filter(Boolean);
  const desktopShortcuts = [];
  for (const dir of desktopDirs) {
    if (import_node_fs4.default.existsSync(dir)) {
      walkShortcuts(dir, 0, desktopShortcuts);
    }
  }
  for (const sc of desktopShortcuts) {
    addApp({
      name: sc.name,
      category: classifyAppCategory(sc.name),
      platform: "win32",
      source: "Desktop",
      launchTarget: sc.fullPath,
      launchKind: "windows_shortcut"
    });
  }
  const startApps = discoverWindowsStartAppsViaPowerShell();
  for (const item of startApps) {
    addApp({
      name: item.name,
      category: classifyAppCategory(item.name),
      platform: "win32",
      source: "Installed App",
      launchTarget: item.appId,
      launchKind: "windows_uwp"
    });
  }
  const localPrograms = process.env.LOCALAPPDATA ? import_node_path4.default.join(process.env.LOCALAPPDATA, "Programs") : "";
  if (localPrograms && import_node_fs4.default.existsSync(localPrograms)) {
    const userExes = [];
    walkWindowsUserPrograms(localPrograms, 2, userExes);
    for (const exe of userExes) {
      addApp({
        name: exe.name,
        category: classifyAppCategory(exe.name),
        platform: "win32",
        source: "Local Programs",
        launchTarget: exe.fullPath,
        launchKind: "windows_exe"
      });
    }
  }
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  const builtInWindows = [
    { name: "File Explorer", target: import_node_path4.default.join(systemRoot, "explorer.exe"), kind: "windows_exe" },
    { name: "Notepad", target: import_node_path4.default.join(systemRoot, "System32", "notepad.exe"), kind: "windows_exe" },
    { name: "Calculator", target: import_node_path4.default.join(systemRoot, "System32", "calc.exe"), kind: "windows_exe" },
    { name: "Paint", target: import_node_path4.default.join(systemRoot, "System32", "mspaint.exe"), kind: "windows_exe" },
    { name: "Task Manager", target: import_node_path4.default.join(systemRoot, "System32", "Taskmgr.exe"), kind: "windows_exe" },
    { name: "Windows Settings", target: "ms-settings:", kind: "windows_uri" },
    { name: "Snipping Tool", target: "ms-screenclip:", kind: "windows_uri" },
    { name: "Command Prompt", target: import_node_path4.default.join(systemRoot, "System32", "cmd.exe"), kind: "windows_exe" },
    {
      name: "PowerShell",
      target: import_node_path4.default.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
      kind: "windows_exe"
    }
  ];
  for (const item of builtInWindows) {
    if (item.kind === "windows_uri" || import_node_fs4.default.existsSync(item.target)) {
      addApp({
        name: item.name,
        category: classifyAppCategory(item.name),
        platform: "win32",
        source: "Windows System",
        launchTarget: item.target,
        launchKind: item.kind
      });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
function discoverMacApps() {
  const found = [];
  const seenNames = /* @__PURE__ */ new Set();
  const appDirs = ["/Applications", "/System/Applications", import_node_path4.default.join(import_node_os.default.homedir(), "Applications")];
  for (const dir of appDirs) {
    let entries;
    try {
      entries = import_node_fs4.default.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.name.endsWith(".app")) continue;
      const name = entry.name.replace(/\.app$/i, "").trim();
      if (!name || seenNames.has(name.toLowerCase())) continue;
      seenNames.add(name.toLowerCase());
      const fullPath = import_node_path4.default.join(dir, entry.name);
      found.push({
        id: makeAppId("mac", name, fullPath),
        name,
        category: classifyAppCategory(name),
        platform: "darwin",
        source: dir === "/System/Applications" ? "macOS System" : "Applications",
        launchTarget: fullPath,
        launchKind: "macos_app"
      });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
function parseDesktopFile(filePath) {
  try {
    const content = import_node_fs4.default.readFileSync(filePath, "utf8");
    if (/^\s*NoDisplay\s*=\s*true/im.test(content)) return null;
    if (/^\s*Hidden\s*=\s*true/im.test(content)) return null;
    const nameMatch = content.match(/^\s*Name\s*=\s*(.+)$/m);
    const execMatch = content.match(/^\s*Exec\s*=\s*(.+)$/m);
    const catMatch = content.match(/^\s*Categories\s*=\s*(.+)$/m);
    if (!nameMatch?.[1] || !execMatch?.[1]) return null;
    const cleanExec = execMatch[1].replace(/%[a-zA-Z]/g, "").trim().split(/\s+/)[0]?.replace(/^["']|["']$/g, "");
    if (!cleanExec) return null;
    return {
      name: nameMatch[1].trim(),
      execBin: cleanExec,
      categories: catMatch?.[1]?.trim() ?? ""
    };
  } catch {
    return null;
  }
}
function findExecutableInPath(binName) {
  if (import_node_path4.default.isAbsolute(binName)) {
    return import_node_fs4.default.existsSync(binName) ? binName : null;
  }
  const pathEnv = process.env.PATH || "";
  for (const dir of pathEnv.split(import_node_path4.default.delimiter)) {
    if (!dir) continue;
    const candidate = import_node_path4.default.join(dir, binName);
    try {
      import_node_fs4.default.accessSync(candidate, import_node_fs4.default.constants.X_OK);
      return candidate;
    } catch {
    }
  }
  return null;
}
function discoverLinuxApps() {
  const found = [];
  const seenNames = /* @__PURE__ */ new Set();
  const addApp = (app) => {
    const key = app.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    found.push({
      ...app,
      id: makeAppId("lin", app.name, app.launchTarget)
    });
  };
  const desktopDirs = [
    "/usr/share/applications",
    "/usr/local/share/applications",
    import_node_path4.default.join(import_node_os.default.homedir(), ".local", "share", "applications")
  ];
  for (const dir of desktopDirs) {
    let files;
    try {
      files = import_node_fs4.default.readdirSync(dir).filter((f) => f.endsWith(".desktop"));
    } catch {
      continue;
    }
    for (const file of files.slice(0, 140)) {
      const parsed = parseDesktopFile(import_node_path4.default.join(dir, file));
      if (!parsed) continue;
      const resolvedBin = findExecutableInPath(parsed.execBin);
      if (!resolvedBin) continue;
      addApp({
        name: parsed.name,
        category: classifyAppCategory(parsed.name, parsed.categories),
        platform: "linux",
        source: "Installed Apps",
        launchTarget: resolvedBin,
        launchKind: "linux_bin"
      });
    }
  }
  const probeBins = [
    { name: "Google Chrome", bin: "google-chrome", category: "Browsers" },
    { name: "Chromium Browser", bin: "chromium", category: "Browsers" },
    { name: "Firefox", bin: "firefox", category: "Browsers" },
    { name: "VS Code", bin: "code", category: "Dev & Tools" },
    { name: "File Manager", bin: "nautilus", category: "System" },
    { name: "Terminal", bin: "gnome-terminal", category: "Dev & Tools" },
    { name: "Calculator", bin: "gnome-calculator", category: "Productivity" },
    { name: "Text Editor", bin: "gedit", category: "Productivity" },
    { name: "VLC Media Player", bin: "vlc", category: "Media" },
    { name: "Node.js Runtime", bin: "node", category: "Dev & Tools" },
    { name: "Python", bin: "python3", category: "Dev & Tools" },
    { name: "Git CLI", bin: "git", category: "Dev & Tools" },
    { name: "Bash Shell", bin: "bash", category: "System" }
  ];
  for (const probe of probeBins) {
    const resolved = findExecutableInPath(probe.bin);
    if (resolved) {
      addApp({
        name: probe.name,
        category: probe.category,
        platform: "linux",
        source: "System Installed",
        launchTarget: resolved,
        launchKind: "linux_bin"
      });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
function discoverInstalledSystemApps(forceRefresh = false) {
  if (forceRefresh || cachedApps.length === 0 || Date.now() > cacheExpiresAt) {
    const platform = import_node_os.default.platform();
    if (platform === "win32") {
      cachedApps = discoverWindowsApps();
    } else if (platform === "darwin") {
      cachedApps = discoverMacApps();
    } else {
      cachedApps = discoverLinuxApps();
    }
    cacheExpiresAt = Date.now() + CACHE_TTL_MS;
  }
  return {
    platform: import_node_os.default.platform(),
    hostname: import_node_os.default.hostname(),
    apps: cachedApps.map(({ id, name, category, platform, source }) => ({
      id,
      name,
      category,
      platform,
      source
    }))
  };
}
function findDiscoveredAppById(appId) {
  if (cachedApps.length === 0) {
    discoverInstalledSystemApps(true);
  }
  return cachedApps.find((a) => a.id === appId) ?? null;
}
function spawnAndVerify(command, args, opts = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok, error) => {
      if (settled) return;
      settled = true;
      resolve({ ok, error });
    };
    try {
      const child = (0, import_node_child_process2.spawn)(command, args, {
        detached: true,
        stdio: "ignore",
        windowsHide: opts.windowsHide ?? false
      });
      child.once("error", (err) => finish(false, err.message));
      child.once("exit", (code) => {
        if (typeof code === "number" && code !== 0) {
          finish(false, `Process exited with code ${code}`);
        } else {
          finish(true);
        }
      });
      child.unref();
      setTimeout(() => finish(true), opts.waitMs ?? 180);
    } catch (err) {
      finish(false, err instanceof Error ? err.message : "Spawn failed");
    }
  });
}
async function launchDiscoveredSystemApp(appId) {
  const app = findDiscoveredAppById(appId);
  if (!app) {
    return {
      ok: false,
      message: "Selected app was not found in this system\u2019s installed apps list."
    };
  }
  try {
    if (app.launchKind === "windows_uwp") {
      const res2 = await spawnAndVerify("explorer.exe", [`shell:AppsFolder\\${app.launchTarget}`], {
        windowsHide: true,
        waitMs: 220
      });
      return res2.ok ? { ok: true, appName: app.name, message: `Launched ${app.name}.` } : { ok: false, appName: app.name, message: `Could not launch ${app.name}: ${res2.error}` };
    }
    if (app.launchKind === "windows_shortcut" || app.launchKind === "windows_uri") {
      if (app.launchKind === "windows_shortcut" && !import_node_fs4.default.existsSync(app.launchTarget)) {
        return {
          ok: false,
          appName: app.name,
          message: `Shortcut for ${app.name} was not found on this PC.`
        };
      }
      const res2 = await spawnAndVerify("cmd.exe", ["/c", "start", "", app.launchTarget], {
        windowsHide: true,
        waitMs: 240
      });
      return res2.ok ? { ok: true, appName: app.name, message: `Launched ${app.name}.` } : { ok: false, appName: app.name, message: `Could not launch ${app.name}: ${res2.error}` };
    }
    if (app.launchKind === "windows_exe") {
      if (!import_node_fs4.default.existsSync(app.launchTarget)) {
        return {
          ok: false,
          appName: app.name,
          message: `Executable for ${app.name} was not found on this PC.`
        };
      }
      const res2 = await spawnAndVerify(app.launchTarget, app.launchArgs ?? [], {
        waitMs: 200
      });
      return res2.ok ? { ok: true, appName: app.name, message: `Launched ${app.name}.` } : { ok: false, appName: app.name, message: `Could not launch ${app.name}: ${res2.error}` };
    }
    if (app.launchKind === "macos_app") {
      await execFileAsync2("open", ["-a", app.launchTarget], { timeout: 5e3 });
      return { ok: true, appName: app.name, message: `Launched ${app.name}.` };
    }
    const hasDisplay = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
    if (!hasDisplay) {
      return {
        ok: false,
        appName: app.name,
        message: `${app.name} \u0907\u0938 \u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0930 \u0907\u0902\u0938\u094D\u091F\u0949\u0932 \u0939\u0948, \u0932\u0947\u0915\u093F\u0928 GUI \u0910\u092A \u0932\u0949\u0928\u094D\u091A \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F VSmart \u0915\u094B \u092F\u0942\u091C\u093C\u0930 \u0915\u0947 Windows/macOS/Linux \u0921\u0947\u0938\u094D\u0915\u091F\u0949\u092A \u092A\u0930 \u091A\u0932\u093E\u0928\u093E \u0939\u094B\u0917\u093E\u0964`
      };
    }
    const res = await spawnAndVerify(app.launchTarget, app.launchArgs ?? [], { waitMs: 180 });
    return res.ok ? { ok: true, appName: app.name, message: `Launched ${app.name}.` } : { ok: false, appName: app.name, message: `Could not launch ${app.name}: ${res.error}` };
  } catch (err) {
    return {
      ok: false,
      appName: app.name,
      message: err instanceof Error ? `Could not launch ${app.name}: ${err.message}` : `Could not launch ${app.name}.`
    };
  }
}

// server/services/codeEditorService.ts
var CACHE_TTL_MS2 = 10 * 6e4;
var cachedReport = null;
var cachedAt = 0;
var internalEditorsById = /* @__PURE__ */ new Map();
var BUILTIN_STUDIO_EDITOR = {
  id: "vsmart_code_studio",
  name: "VSmart AI Code Studio",
  shortName: "Code Studio",
  category: "builtin",
  badge: "Built-in + Live Preview",
  description: "Instant file tree, AI edits, deep audit, and live browser preview inside VSmart.",
  source: "builtin",
  recommended: true,
  launchKind: "builtin",
  executablePath: ""
};
function expandWindowsEnvVars(rawPath) {
  return rawPath.replace(/%([^%]+)%/g, (_m, varName) => process.env[varName] ?? "");
}
function buildEditorCatalog() {
  return [
    {
      id: "vscode",
      name: "Visual Studio Code",
      shortName: "VS Code",
      category: "code_editor",
      badge: "Installed on PC",
      description: "Open project folder directly in Microsoft VS Code with full extensions.",
      cliCommands: ["code", "code-insiders"],
      winPaths: [
        "%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe",
        "%ProgramFiles%\\Microsoft VS Code\\Code.exe",
        "%ProgramFiles(x86)%\\Microsoft VS Code\\Code.exe",
        "%LOCALAPPDATA%\\Programs\\Microsoft VS Code Insiders\\Code - Insiders.exe"
      ],
      macApps: ["/Applications/Visual Studio Code.app", "~/Applications/Visual Studio Code.app"],
      linuxPaths: ["/usr/bin/code", "/usr/share/code/bin/code", "/snap/bin/code"],
      appNameMatchers: [/^visual studio code/i, /^vs code/i]
    },
    {
      id: "cursor",
      name: "Cursor AI Editor",
      shortName: "Cursor",
      category: "ai_ide",
      badge: "AI Code Editor",
      description: "Open project folder directly in Cursor AI IDE on this PC.",
      cliCommands: ["cursor"],
      winPaths: [
        "%LOCALAPPDATA%\\Programs\\cursor\\Cursor.exe",
        "%LOCALAPPDATA%\\Cursor\\Cursor.exe",
        "%ProgramFiles%\\Cursor\\Cursor.exe"
      ],
      macApps: ["/Applications/Cursor.app", "~/Applications/Cursor.app"],
      linuxPaths: ["/usr/bin/cursor", "/usr/local/bin/cursor", "/opt/Cursor/cursor"],
      appNameMatchers: [/^cursor\b/i]
    },
    {
      id: "windsurf",
      name: "Windsurf AI IDE",
      shortName: "Windsurf",
      category: "ai_ide",
      badge: "AI Code Editor",
      description: "Open project folder in Windsurf AI code editor.",
      cliCommands: ["windsurf"],
      winPaths: [
        "%LOCALAPPDATA%\\Programs\\Windsurf\\Windsurf.exe",
        "%ProgramFiles%\\Windsurf\\Windsurf.exe"
      ],
      macApps: ["/Applications/Windsurf.app", "~/Applications/Windsurf.app"],
      linuxPaths: ["/usr/bin/windsurf", "/usr/local/bin/windsurf"],
      appNameMatchers: [/^windsurf\b/i]
    },
    {
      id: "antigravity",
      name: "Antigravity IDE",
      shortName: "Antigravity",
      category: "ai_ide",
      badge: "AI Code Editor",
      description: "Open project folder in Antigravity IDE installed on this PC.",
      cliCommands: ["antigravity", "agy"],
      winPaths: [
        "%LOCALAPPDATA%\\Programs\\Antigravity\\Antigravity.exe",
        "%ProgramFiles%\\Antigravity\\Antigravity.exe"
      ],
      macApps: ["/Applications/Antigravity.app", "~/Applications/Antigravity.app"],
      linuxPaths: ["/usr/bin/antigravity", "/usr/local/bin/antigravity"],
      appNameMatchers: [/^antigravity\b/i]
    },
    {
      id: "trae",
      name: "Trae AI IDE",
      shortName: "Trae",
      category: "ai_ide",
      badge: "AI Code Editor",
      description: "Open project folder in Trae AI code editor.",
      cliCommands: ["trae"],
      winPaths: ["%LOCALAPPDATA%\\Programs\\Trae\\Trae.exe", "%ProgramFiles%\\Trae\\Trae.exe"],
      macApps: ["/Applications/Trae.app", "~/Applications/Trae.app"],
      linuxPaths: ["/usr/bin/trae", "/usr/local/bin/trae"],
      appNameMatchers: [/^trae\b/i]
    },
    {
      id: "webstorm",
      name: "JetBrains WebStorm",
      shortName: "WebStorm",
      category: "full_ide",
      badge: "JetBrains IDE",
      description: "Open web project directly in JetBrains WebStorm.",
      cliCommands: ["webstorm", "wstorm"],
      winPaths: ["%ProgramFiles%\\JetBrains\\WebStorm\\bin\\webstorm64.exe"],
      macApps: ["/Applications/WebStorm.app", "~/Applications/WebStorm.app"],
      linuxPaths: ["/usr/bin/webstorm", "/snap/bin/webstorm"],
      appNameMatchers: [/webstorm/i]
    },
    {
      id: "intellij",
      name: "IntelliJ IDEA",
      shortName: "IntelliJ",
      category: "full_ide",
      badge: "JetBrains IDE",
      description: "Open project directly in IntelliJ IDEA.",
      cliCommands: ["idea", "intellij-idea-community", "intellij-idea-ultimate"],
      winPaths: [
        "%ProgramFiles%\\JetBrains\\IntelliJ IDEA Community Edition\\bin\\idea64.exe",
        "%ProgramFiles%\\JetBrains\\IntelliJ IDEA\\bin\\idea64.exe"
      ],
      macApps: ["/Applications/IntelliJ IDEA.app", "/Applications/IntelliJ IDEA CE.app"],
      linuxPaths: ["/usr/bin/idea", "/snap/bin/intellij-idea-community", "/snap/bin/intellij-idea-ultimate"],
      appNameMatchers: [/intellij idea/i]
    },
    {
      id: "pycharm",
      name: "JetBrains PyCharm",
      shortName: "PyCharm",
      category: "full_ide",
      badge: "JetBrains IDE",
      description: "Open Python or web project in PyCharm.",
      cliCommands: ["pycharm", "charm"],
      winPaths: [
        "%ProgramFiles%\\JetBrains\\PyCharm Community Edition\\bin\\pycharm64.exe",
        "%ProgramFiles%\\JetBrains\\PyCharm\\bin\\pycharm64.exe"
      ],
      macApps: ["/Applications/PyCharm.app", "/Applications/PyCharm CE.app"],
      linuxPaths: ["/usr/bin/pycharm", "/snap/bin/pycharm-community", "/snap/bin/pycharm-professional"],
      appNameMatchers: [/pycharm/i]
    },
    {
      id: "android_studio",
      name: "Android Studio",
      shortName: "Android Studio",
      category: "full_ide",
      badge: "Mobile IDE",
      description: "Open project in Android Studio.",
      cliCommands: ["studio"],
      winPaths: ["%ProgramFiles%\\Android\\Android Studio\\bin\\studio64.exe"],
      macApps: ["/Applications/Android Studio.app"],
      linuxPaths: ["/usr/bin/android-studio", "/snap/bin/android-studio", "/opt/android-studio/bin/studio.sh"],
      appNameMatchers: [/android studio/i]
    },
    {
      id: "sublime",
      name: "Sublime Text",
      shortName: "Sublime",
      category: "code_editor",
      badge: "Fast Editor",
      description: "Open project folder in Sublime Text.",
      cliCommands: ["subl", "sublime_text"],
      winPaths: [
        "%ProgramFiles%\\Sublime Text\\subl.exe",
        "%ProgramFiles%\\Sublime Text\\sublime_text.exe",
        "%ProgramFiles%\\Sublime Text 3\\subl.exe"
      ],
      macApps: ["/Applications/Sublime Text.app"],
      linuxPaths: ["/usr/bin/subl", "/opt/sublime_text/sublime_text"],
      appNameMatchers: [/sublime text/i]
    },
    {
      id: "notepadpp",
      name: "Notepad++",
      shortName: "Notepad++",
      category: "code_editor",
      badge: "Lightweight",
      description: "Open project files in Notepad++.",
      cliCommands: ["notepad++"],
      winPaths: ["%ProgramFiles%\\Notepad++\\notepad++.exe", "%ProgramFiles(x86)%\\Notepad++\\notepad++.exe"],
      macApps: [],
      linuxPaths: [],
      appNameMatchers: [/notepad\+\+/i]
    },
    {
      id: "zed",
      name: "Zed Editor",
      shortName: "Zed",
      category: "code_editor",
      badge: "Ultra-Fast",
      description: "Open project folder in Zed code editor.",
      cliCommands: ["zed"],
      winPaths: ["%LOCALAPPDATA%\\Programs\\Zed\\Zed.exe"],
      macApps: ["/Applications/Zed.app", "~/Applications/Zed.app"],
      linuxPaths: ["/usr/bin/zed", "/usr/local/bin/zed"],
      appNameMatchers: [/^zed\b/i]
    },
    {
      id: "neovim",
      name: "Neovim",
      shortName: "Neovim",
      category: "terminal_editor",
      badge: "Terminal Editor",
      description: "Open project in Neovim.",
      cliCommands: ["nvim"],
      winPaths: [],
      macApps: [],
      linuxPaths: ["/usr/bin/nvim", "/usr/local/bin/nvim"],
      appNameMatchers: [/^neovim\b/i]
    }
  ];
}
function findExecutableOnPath(cmd) {
  const pathEnv = process.env.PATH || "";
  const dirs = pathEnv.split(import_node_path5.default.delimiter).filter(Boolean);
  const exts = process.platform === "win32" ? (process.env.PATHEXT || ".EXE;.CMD;.BAT").split(";").filter(Boolean) : [""];
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = import_node_path5.default.join(dir, process.platform === "win32" ? `${cmd}${ext}` : cmd);
      try {
        if (import_node_fs5.default.existsSync(candidate) && import_node_fs5.default.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch {
      }
    }
  }
  return null;
}
function expandHome(raw) {
  if (raw.startsWith("~/")) {
    return import_node_path5.default.join(import_node_os2.default.homedir(), raw.slice(2));
  }
  return raw;
}
function probeRuntimeVersion(cmd, args, label) {
  const bin = findExecutableOnPath(cmd);
  if (!bin) return null;
  try {
    const out = (0, import_node_child_process3.execFileSync)(bin, args, {
      encoding: "utf8",
      timeout: 1500,
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    const firstLine = out.split(/\r?\n/)[0]?.trim() || "Installed";
    return { name: label, version: firstLine.slice(0, 48) };
  } catch {
    return { name: label, version: "Installed" };
  }
}
function detectInstalledBrowsers(installedAppNames) {
  const found = /* @__PURE__ */ new Set();
  const checks = [
    {
      name: "Google Chrome",
      cmds: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"],
      winPaths: [
        "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe",
        "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe",
        "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe"
      ],
      macApps: ["/Applications/Google Chrome.app"],
      pattern: /google chrome|chromium/i
    },
    {
      name: "Microsoft Edge",
      cmds: ["microsoft-edge", "microsoft-edge-stable"],
      winPaths: [
        "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe",
        "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"
      ],
      macApps: ["/Applications/Microsoft Edge.app"],
      pattern: /microsoft edge/i
    },
    {
      name: "Brave Browser",
      cmds: ["brave-browser", "brave"],
      winPaths: [
        "%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
        "%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"
      ],
      macApps: ["/Applications/Brave Browser.app"],
      pattern: /\bbrave\b/i
    },
    {
      name: "Mozilla Firefox",
      cmds: ["firefox"],
      winPaths: [
        "%ProgramFiles%\\Mozilla Firefox\\firefox.exe",
        "%ProgramFiles(x86)%\\Mozilla Firefox\\firefox.exe"
      ],
      macApps: ["/Applications/Firefox.app"],
      pattern: /firefox/i
    },
    {
      name: "Safari",
      cmds: [],
      winPaths: [],
      macApps: ["/Applications/Safari.app"],
      pattern: /\bsafari\b/i
    }
  ];
  for (const b of checks) {
    if (installedAppNames.some((n) => b.pattern.test(n))) {
      found.add(b.name);
      continue;
    }
    if (process.platform === "win32") {
      if (b.winPaths.some((p) => import_node_fs5.default.existsSync(expandWindowsEnvVars(p)))) {
        found.add(b.name);
        continue;
      }
    } else if (process.platform === "darwin") {
      if (b.macApps.some((p) => import_node_fs5.default.existsSync(expandHome(p)))) {
        found.add(b.name);
        continue;
      }
    }
    if (b.cmds.some((c) => Boolean(findExecutableOnPath(c)))) {
      found.add(b.name);
    }
  }
  return Array.from(found);
}
function getOsLabel() {
  if (process.platform === "win32") return "Windows";
  if (process.platform === "darwin") return "macOS";
  if (process.platform === "linux") return "Linux";
  return process.platform;
}
function toPublicEditor(editor) {
  return {
    id: editor.id,
    name: editor.name,
    shortName: editor.shortName,
    category: editor.category,
    badge: editor.badge,
    description: editor.description,
    source: editor.source,
    recommended: editor.recommended
  };
}
function analyzeDevEnvironment(forceRefresh = false) {
  if (!forceRefresh && cachedReport && Date.now() - cachedAt < CACHE_TTL_MS2) {
    return cachedReport;
  }
  const nextInternalMap = /* @__PURE__ */ new Map();
  nextInternalMap.set(BUILTIN_STUDIO_EDITOR.id, BUILTIN_STUDIO_EDITOR);
  const installedApps = discoverInstalledSystemApps(forceRefresh).apps;
  const installedAppNames = installedApps.map((a) => a.name);
  const catalog = buildEditorCatalog();
  for (const def of catalog) {
    let detected = null;
    if (process.platform === "win32") {
      for (const rawPath of def.winPaths) {
        const expanded = expandWindowsEnvVars(rawPath);
        if (expanded && !expanded.includes("%") && import_node_fs5.default.existsSync(expanded)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: "known_location",
            launchKind: "binary",
            executablePath: expanded,
            extraArgs: def.extraArgs
          };
          break;
        }
      }
    } else if (process.platform === "darwin") {
      for (const rawApp of def.macApps) {
        const expanded = expandHome(rawApp);
        if (import_node_fs5.default.existsSync(expanded)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: "known_location",
            launchKind: "macos_app",
            executablePath: expanded,
            extraArgs: def.extraArgs
          };
          break;
        }
      }
    } else {
      for (const p of def.linuxPaths) {
        if (import_node_fs5.default.existsSync(p)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: "known_location",
            launchKind: "binary",
            executablePath: p,
            extraArgs: def.extraArgs
          };
          break;
        }
      }
    }
    if (!detected) {
      for (const cli of def.cliCommands) {
        const bin = findExecutableOnPath(cli);
        if (bin) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: "path",
            launchKind: "binary",
            executablePath: bin,
            extraArgs: def.extraArgs
          };
          break;
        }
      }
    }
    if (!detected && def.appNameMatchers.length > 0) {
      const matchedApp = installedApps.find((a) => def.appNameMatchers.some((re) => re.test(a.name)));
      const internalApp = matchedApp ? findDiscoveredAppById(matchedApp.id) : void 0;
      if (internalApp) {
        detected = {
          id: def.id,
          name: def.name,
          shortName: def.shortName,
          category: def.category,
          badge: def.badge,
          description: def.description,
          source: "installed_app",
          launchKind: internalApp.launchKind === "macos_app" ? "macos_app" : internalApp.launchKind === "windows_shortcut" ? "windows_shortcut" : "binary",
          executablePath: internalApp.launchTarget,
          extraArgs: def.extraArgs
        };
      }
    }
    if (detected) {
      nextInternalMap.set(detected.id, detected);
    }
  }
  const runtimes = [
    { name: "Node.js", version: process.version }
  ];
  const gitRt = probeRuntimeVersion("git", ["--version"], "Git");
  if (gitRt) runtimes.push(gitRt);
  const pyRt = probeRuntimeVersion("python3", ["--version"], "Python") ?? probeRuntimeVersion("python", ["--version"], "Python");
  if (pyRt) runtimes.push(pyRt);
  const browsers = detectInstalledBrowsers(installedAppNames);
  const editors = Array.from(nextInternalMap.values()).map(toPublicEditor);
  internalEditorsById = nextInternalMap;
  cachedReport = {
    platform: process.platform,
    osLabel: getOsLabel(),
    hostname: import_node_os2.default.hostname(),
    arch: import_node_os2.default.arch(),
    totalRamGb: Math.round(import_node_os2.default.totalmem() / 1024 ** 3 * 10) / 10,
    cpuCores: import_node_os2.default.cpus().length,
    runtimes,
    browsers,
    editors,
    scannedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  cachedAt = Date.now();
  return cachedReport;
}
function getInternalEditorById(editorId) {
  if (internalEditorsById.size === 0) {
    analyzeDevEnvironment(false);
  }
  return internalEditorsById.get(editorId);
}
async function openProjectInDetectedEditor(projectName, editorId) {
  const cleanEditorId = editorId.trim();
  const resolvedProject = resolveProjectDir(projectName);
  if (!resolvedProject.ok) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      message: resolvedProject.error
    };
  }
  if (!import_node_fs5.default.existsSync(resolvedProject.absDir)) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      projectName: resolvedProject.projectName,
      message: `Project "${resolvedProject.projectName}" workspace \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u093E\u0964`
    };
  }
  if (cleanEditorId === BUILTIN_STUDIO_EDITOR.id) {
    return {
      ok: true,
      mode: "builtin",
      editorId: BUILTIN_STUDIO_EDITOR.id,
      editorName: BUILTIN_STUDIO_EDITOR.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `Project "${resolvedProject.projectName}" VSmart AI Code Studio \u092E\u0947\u0902 \u0916\u0941\u0932 \u0930\u0939\u093E \u0939\u0948\u0964`
    };
  }
  const editor = getInternalEditorById(cleanEditorId);
  if (!editor) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      projectName: resolvedProject.projectName,
      message: `Editor "${cleanEditorId}" \u0907\u0938 \u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0930 detected \u0928\u0939\u0940\u0902 \u0939\u0948\u0964`
    };
  }
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY && editor.category !== "terminal_editor") {
    return {
      ok: false,
      mode: "error",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `${editor.name} \u0915\u094B GUI desktop (Windows/macOS .exe app) \u091A\u093E\u0939\u093F\u090F\u0964 Web mode \u092E\u0947\u0902 VSmart AI Code Studio \u092F\u093E Browser Preview \u0907\u0938\u094D\u0924\u0947\u092E\u093E\u0932 \u0915\u0930\u0947\u0902\u0964`
    };
  }
  try {
    if (editor.launchKind === "macos_app") {
      const child = (0, import_node_child_process3.spawn)("open", ["-a", editor.executablePath, resolvedProject.absDir], {
        detached: true,
        stdio: "ignore"
      });
      child.unref();
    } else if (process.platform === "win32" && /\.(cmd|bat)$/i.test(editor.executablePath)) {
      const child = (0, import_node_child_process3.spawn)(
        "cmd.exe",
        ["/c", editor.executablePath, ...editor.extraArgs ?? [], resolvedProject.absDir],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true
        }
      );
      child.unref();
    } else {
      const child = (0, import_node_child_process3.spawn)(
        editor.executablePath,
        [...editor.extraArgs ?? [], resolvedProject.absDir],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: false
        }
      );
      child.unref();
    }
    return {
      ok: true,
      mode: "external",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `\u091C\u0940 \u092C\u0949\u0938, "${resolvedProject.projectName}" \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u094B ${editor.name} \u092E\u0947\u0902 \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`
    };
  } catch (err) {
    return {
      ok: false,
      mode: "error",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      message: `${editor.name} launch \u0928\u0939\u0940\u0902 \u0939\u094B \u0938\u0915\u093E: ${err instanceof Error ? err.message : "Unknown error"}`
    };
  }
}
async function openFileInDetectedEditor(projectName, relativeFilePath, editorId) {
  const cleanEditorId = editorId.trim() || BUILTIN_STUDIO_EDITOR.id;
  const resolved = resolveProjectFilePath(projectName, relativeFilePath);
  if (!resolved.ok) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      message: resolved.error
    };
  }
  if (!import_node_fs5.default.existsSync(resolved.absPath)) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `File "${resolved.relInProject}" project "${resolved.projectName}" \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u0940\u0964`
    };
  }
  let contentPreview;
  let lineCount;
  try {
    const stat = import_node_fs5.default.statSync(resolved.absPath);
    if (stat.isFile() && stat.size <= 15e4) {
      const raw = import_node_fs5.default.readFileSync(resolved.absPath, "utf8");
      contentPreview = raw.slice(0, 12e3);
      lineCount = raw.split(/\r?\n/).length;
    }
  } catch {
  }
  if (cleanEditorId === BUILTIN_STUDIO_EDITOR.id) {
    return {
      ok: true,
      mode: "builtin",
      editorId: BUILTIN_STUDIO_EDITOR.id,
      editorName: BUILTIN_STUDIO_EDITOR.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `File "${resolved.relInProject}" VSmart AI Code Studio \u092E\u0947\u0902 \u0916\u0941\u0932 \u0930\u0939\u0940 \u0939\u0948\u0964`
    };
  }
  const isHeadlessLinux2 = process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  const editor = getInternalEditorById(cleanEditorId);
  if (!editor) {
    if (isHeadlessLinux2 && /^(vscode|vscode_insiders|cursor|windsurf|antigravity|trae|vscodium|android_studio|sublime|pycharm|intellij|webstorm)$/i.test(cleanEditorId)) {
      return {
        ok: false,
        mode: "error",
        editorId: cleanEditorId,
        editorName: cleanEditorId === "vscode" ? "VS Code" : cleanEditorId,
        projectName: resolved.projectName,
        projectRelDir: `Projects/${resolved.projectName}`,
        filePath: resolved.relInProject,
        contentPreview,
        lineCount,
        message: `${cleanEditorId === "vscode" ? "VS Code" : cleanEditorId} \u0906\u092A\u0915\u0947 PC \u092A\u0930 desktop window \u092E\u0947\u0902 \u0915\u0947\u0935\u0932 VSmart Electron Desktop app \u0938\u0947 \u0916\u0941\u0932\u0947\u0917\u093E\u0964 Web mode \u092E\u0947\u0902 \u092E\u0948\u0902 \u0916\u0941\u0926 \u0915\u093E built-in editor \u091C\u092C\u0930\u0926\u0938\u094D\u0924\u0940 \u0928\u0939\u0940\u0902 \u0916\u094B\u0932\u0942\u0901\u0917\u093E\u0964`
      };
    }
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `Editor "${cleanEditorId}" \u0907\u0938 \u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0930 detected \u0928\u0939\u0940\u0902 \u0939\u0948\u0964`
    };
  }
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY && editor.category !== "terminal_editor") {
    return {
      ok: false,
      mode: "error",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `${editor.name} \u0906\u092A\u0915\u0947 PC \u092A\u0930 desktop window \u092E\u0947\u0902 \u0915\u0947\u0935\u0932 VSmart Electron Desktop app \u0938\u0947 \u0916\u0941\u0932\u0947\u0917\u093E\u0964 Web mode \u092E\u0947\u0902 \u092E\u0948\u0902 \u0916\u0941\u0926 \u0915\u093E built-in editor \u091C\u092C\u0930\u0926\u0938\u094D\u0924\u0940 \u0928\u0939\u0940\u0902 \u0916\u094B\u0932\u0942\u0901\u0917\u093E\u0964`
    };
  }
  const supportsGoto = /^(vscode|vscode_insiders|cursor|windsurf|antigravity|trae|vscodium)$/i.test(
    editor.id
  );
  const targetArgs = supportsGoto ? ["--goto", resolved.absPath] : [resolved.absPath];
  try {
    if (editor.launchKind === "macos_app") {
      const child = (0, import_node_child_process3.spawn)("open", ["-a", editor.executablePath, resolved.absPath], {
        detached: true,
        stdio: "ignore"
      });
      child.unref();
    } else if (process.platform === "win32" && /\.(cmd|bat)$/i.test(editor.executablePath)) {
      const child = (0, import_node_child_process3.spawn)(
        "cmd.exe",
        ["/c", editor.executablePath, ...editor.extraArgs ?? [], ...targetArgs],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true
        }
      );
      child.unref();
    } else {
      const child = (0, import_node_child_process3.spawn)(
        editor.executablePath,
        [...editor.extraArgs ?? [], ...targetArgs],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: false
        }
      );
      child.unref();
    }
    return {
      ok: true,
      mode: "external",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `"${resolved.relInProject}" \u0915\u094B ${editor.name} \u092E\u0947\u0902 \u0932\u093E\u0907\u0935 \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`
    };
  } catch (err) {
    return {
      ok: false,
      mode: "error",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `${editor.name} \u092E\u0947\u0902 file \u0916\u094B\u0932\u0928\u0947 \u092E\u0947\u0902 error: ${err instanceof Error ? err.message : "Unknown error"}`
    };
  }
}
var MAX_VISUAL_STREAM_CHARS = 2500;
function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
async function streamWriteFileVisibly(projectName, relativeFilePath, content, editorId) {
  const cleanEditorId = editorId.trim() || BUILTIN_STUDIO_EDITOR.id;
  const resolved = resolveProjectFilePath(projectName, relativeFilePath);
  if (!resolved.ok) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      message: resolved.error
    };
  }
  const normalizedContent = String(content ?? "");
  import_node_fs5.default.mkdirSync(import_node_path5.default.dirname(resolved.absPath), { recursive: true });
  const isHeadlessLinux2 = process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  const shouldAnimate = !isHeadlessLinux2 && cleanEditorId !== BUILTIN_STUDIO_EDITOR.id && normalizedContent.length > 0 && normalizedContent.length <= MAX_VISUAL_STREAM_CHARS;
  if (!shouldAnimate) {
    import_node_fs5.default.writeFileSync(resolved.absPath, normalizedContent, "utf8");
    return openFileInDetectedEditor(projectName, relativeFilePath, cleanEditorId);
  }
  import_node_fs5.default.writeFileSync(resolved.absPath, "", "utf8");
  const opened = await openFileInDetectedEditor(projectName, relativeFilePath, cleanEditorId);
  if (!opened.ok) {
    import_node_fs5.default.writeFileSync(resolved.absPath, normalizedContent, "utf8");
    return opened;
  }
  await sleepMs(260);
  const lines = normalizedContent.split("\n");
  const targetDurationMs = 1800;
  const totalLines = Math.max(1, lines.length);
  const linesPerChunk = totalLines > 40 ? Math.ceil(totalLines / 35) : 1;
  const chunkCount = Math.ceil(totalLines / linesPerChunk);
  const chunkDelayMs = Math.min(70, Math.max(24, Math.floor(targetDurationMs / chunkCount)));
  try {
    let written = "";
    for (let i = 0; i < totalLines; i += linesPerChunk) {
      const slice = lines.slice(i, i + linesPerChunk).join("\n");
      const isLast = i + linesPerChunk >= totalLines;
      written += isLast ? slice : `${slice}
`;
      import_node_fs5.default.writeFileSync(resolved.absPath, written, "utf8");
      if (!isLast) {
        await sleepMs(chunkDelayMs);
      }
    }
  } finally {
    import_node_fs5.default.writeFileSync(resolved.absPath, normalizedContent, "utf8");
  }
  return {
    ...opened,
    contentPreview: normalizedContent.slice(0, 12e3),
    lineCount: totalLines,
    message: `"${resolved.relInProject}" \u0915\u094B ${opened.editorName || cleanEditorId} \u092E\u0947\u0902 \u0932\u093E\u0907\u0935 \u0932\u093F\u0916 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`
  };
}

// server/services/environmentAnalyzer.ts
var execFileAsync3 = (0, import_node_util3.promisify)(import_node_child_process4.execFile);
var CACHE_TTL_MS3 = 10 * 6e4;
var cachedEnv = null;
var pendingEnvRefresh = null;
function probeCommandVersion(cmd, args, timeoutMs = 1100) {
  try {
    const out = (0, import_node_child_process4.execFileSync)(cmd, args, {
      timeout: timeoutMs,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });
    const firstLine = out.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    return firstLine ? firstLine.slice(0, 80) : "installed";
  } catch (err) {
    const stderr = err?.stderr;
    if (stderr) {
      const text = stderr.toString("utf8");
      const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      if (firstLine && /version|openjdk|java|python|rustc|go\s/i.test(firstLine)) {
        return firstLine.slice(0, 80);
      }
    }
    return null;
  }
}
function detectAndroidSdkPresent() {
  const envHome = process.env.ANDROID_HOME?.trim() || process.env.ANDROID_SDK_ROOT?.trim();
  if (envHome && import_node_fs6.default.existsSync(envHome)) {
    const hasPlatformTools = import_node_fs6.default.existsSync(import_node_path6.default.join(envHome, "platform-tools"));
    return {
      present: true,
      label: hasPlatformTools ? "SDK + platform-tools detected" : "SDK directory detected"
    };
  }
  const adbVer = probeCommandVersion("adb", ["version"]);
  if (adbVer) {
    return { present: true, label: adbVer };
  }
  return { present: false, label: "" };
}
function getFullEnvironmentReport(forceRefresh = false) {
  if (!forceRefresh && cachedEnv && Date.now() - cachedEnv.at < CACHE_TTL_MS3) {
    return cachedEnv.report;
  }
  const base = analyzeDevEnvironment(forceRefresh);
  const apps = discoverInstalledSystemApps(false);
  const projects = listProjects();
  const runtimeMap = /* @__PURE__ */ new Map();
  for (const rt of base.runtimes) {
    runtimeMap.set(rt.name.toLowerCase(), rt.version);
  }
  const extraRuntimeProbes = [
    { name: "npm", cmd: process.platform === "win32" ? "npm.cmd" : "npm", args: ["--version"] },
    { name: "TypeScript (tsc)", cmd: process.platform === "win32" ? "tsc.cmd" : "tsc", args: ["--version"] },
    { name: "Java / JDK", cmd: "java", args: ["-version"] },
    { name: "Gradle", cmd: process.platform === "win32" ? "gradle.bat" : "gradle", args: ["--version"] },
    { name: "Flutter", cmd: process.platform === "win32" ? "flutter.bat" : "flutter", args: ["--version"] },
    { name: "Dart", cmd: "dart", args: ["--version"] },
    { name: "Go", cmd: "go", args: ["version"] },
    { name: "Rust", cmd: "rustc", args: ["--version"] },
    { name: "Docker", cmd: "docker", args: ["--version"] },
    { name: "sqlite3", cmd: "sqlite3", args: ["--version"] }
  ];
  const mergedRuntimes = [...base.runtimes];
  const sdks = [];
  for (const probe of extraRuntimeProbes) {
    if (runtimeMap.has(probe.name.toLowerCase())) continue;
    const version = probeCommandVersion(probe.cmd, probe.args);
    if (version) {
      mergedRuntimes.push({ name: probe.name, version });
      runtimeMap.set(probe.name.toLowerCase(), version);
      if (/java|gradle|flutter|dart|docker|go|rust/i.test(probe.name)) {
        sdks.push({ name: probe.name, version, status: "ready" });
      }
    }
  }
  const android = detectAndroidSdkPresent();
  if (android.present) {
    sdks.push({
      name: "Android SDK",
      version: android.label,
      status: runtimeMap.has("java / jdk") ? "ready" : "partial"
    });
  }
  const hasJava = runtimeMap.has("java / jdk");
  const hasGradle = runtimeMap.has("gradle");
  const hasAndroidStudio = base.editors.some((e) => e.id === "android_studio");
  const hasFlutter = runtimeMap.has("flutter");
  const hasNode = [...runtimeMap.keys()].some((k) => k.includes("node"));
  const hasPython = [...runtimeMap.keys()].some((k) => k.includes("python"));
  const hasGit = [...runtimeMap.keys()].some((k) => k.includes("git"));
  const hasDocker = runtimeMap.has("docker");
  const hasExternalEditors = base.editors.some((e) => e.id !== "vsmart_code_studio");
  const capabilities = {
    canBuildWeb: true,
    canBuildNodeTs: hasNode,
    canBuildPython: hasPython,
    canBuildAndroid: android.present && hasJava || hasAndroidStudio && hasJava || hasGradle && hasJava,
    canBuildFlutter: hasFlutter,
    hasJava,
    hasGit,
    hasDocker,
    hasExternalEditors,
    hasBrowsers: base.browsers.length > 0,
    isDesktopElectronHint: Boolean(process.versions?.electron)
  };
  const report = {
    ...base,
    runtimes: mergedRuntimes,
    sdks,
    capabilities,
    installedAppsCount: apps.apps.length,
    workspaceProjectsCount: projects.length,
    scannedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  cachedEnv = { at: Date.now(), report };
  return report;
}
async function probeCommandVersionAsync(cmd, args, timeoutMs = 1100) {
  try {
    const { stdout } = await execFileAsync3(cmd, args, {
      timeout: timeoutMs,
      encoding: "utf8",
      windowsHide: true
    });
    const firstLine = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    return firstLine ? firstLine.slice(0, 80) : "installed";
  } catch (err) {
    const stderr = err?.stderr;
    if (stderr) {
      const text = stderr.toString("utf8");
      const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      if (firstLine && /version|openjdk|java|python|rustc|go\s/i.test(firstLine)) {
        return firstLine.slice(0, 80);
      }
    }
    return null;
  }
}
function getExtraRuntimeProbes() {
  return [
    { name: "npm", cmd: process.platform === "win32" ? "npm.cmd" : "npm", args: ["--version"] },
    { name: "TypeScript (tsc)", cmd: process.platform === "win32" ? "tsc.cmd" : "tsc", args: ["--version"] },
    { name: "Java / JDK", cmd: "java", args: ["-version"] },
    { name: "Gradle", cmd: process.platform === "win32" ? "gradle.bat" : "gradle", args: ["--version"] },
    { name: "Flutter", cmd: process.platform === "win32" ? "flutter.bat" : "flutter", args: ["--version"] },
    { name: "Dart", cmd: "dart", args: ["--version"] },
    { name: "Go", cmd: "go", args: ["version"] },
    { name: "Rust", cmd: "rustc", args: ["--version"] },
    { name: "Docker", cmd: "docker", args: ["--version"] },
    { name: "sqlite3", cmd: "sqlite3", args: ["--version"] }
  ];
}
function buildFinalEnvironmentReport(base, appsCount, projectsCount, probeResults, android) {
  const runtimeMap = /* @__PURE__ */ new Map();
  for (const rt of base.runtimes) {
    runtimeMap.set(rt.name.toLowerCase(), rt.version);
  }
  const mergedRuntimes = [...base.runtimes];
  const sdks = [];
  for (const item of probeResults) {
    if (!item.version || runtimeMap.has(item.name.toLowerCase())) continue;
    mergedRuntimes.push({ name: item.name, version: item.version });
    runtimeMap.set(item.name.toLowerCase(), item.version);
    if (/java|gradle|flutter|dart|docker|go|rust/i.test(item.name)) {
      sdks.push({ name: item.name, version: item.version, status: "ready" });
    }
  }
  if (android.present) {
    sdks.push({
      name: "Android SDK",
      version: android.label,
      status: runtimeMap.has("java / jdk") ? "ready" : "partial"
    });
  }
  const hasJava = runtimeMap.has("java / jdk");
  const hasGradle = runtimeMap.has("gradle");
  const hasAndroidStudio = base.editors.some((e) => e.id === "android_studio");
  const hasFlutter = runtimeMap.has("flutter");
  const hasNode = [...runtimeMap.keys()].some((k) => k.includes("node"));
  const hasPython = [...runtimeMap.keys()].some((k) => k.includes("python"));
  const hasGit = [...runtimeMap.keys()].some((k) => k.includes("git"));
  const hasDocker = runtimeMap.has("docker");
  const hasExternalEditors = base.editors.some((e) => e.id !== "vsmart_code_studio");
  const capabilities = {
    canBuildWeb: true,
    canBuildNodeTs: hasNode,
    canBuildPython: hasPython,
    canBuildAndroid: android.present && hasJava || hasAndroidStudio && hasJava || hasGradle && hasJava,
    canBuildFlutter: hasFlutter,
    hasJava,
    hasGit,
    hasDocker,
    hasExternalEditors,
    hasBrowsers: base.browsers.length > 0,
    isDesktopElectronHint: Boolean(process.versions?.electron)
  };
  const report = {
    ...base,
    runtimes: mergedRuntimes,
    sdks,
    capabilities,
    installedAppsCount: appsCount,
    workspaceProjectsCount: projectsCount,
    scannedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  cachedEnv = { at: Date.now(), report };
  return report;
}
function refreshFullEnvironmentReportInBackground(forceRefresh = false) {
  if (pendingEnvRefresh) return;
  if (!forceRefresh && cachedEnv && Date.now() - cachedEnv.at < CACHE_TTL_MS3) return;
  pendingEnvRefresh = (async () => {
    try {
      const base = analyzeDevEnvironment(forceRefresh);
      const apps = discoverInstalledSystemApps(false);
      const projects = listProjects();
      const existing = new Set(base.runtimes.map((r) => r.name.toLowerCase()));
      const probes = getExtraRuntimeProbes().filter((p) => !existing.has(p.name.toLowerCase()));
      const envHome = process.env.ANDROID_HOME?.trim() || process.env.ANDROID_SDK_ROOT?.trim();
      const androidPromise = envHome && import_node_fs6.default.existsSync(envHome) ? Promise.resolve({
        present: true,
        label: import_node_fs6.default.existsSync(import_node_path6.default.join(envHome, "platform-tools")) ? "SDK + platform-tools detected" : "SDK directory detected"
      }) : probeCommandVersionAsync("adb", ["version"]).then(
        (adbVer) => adbVer ? { present: true, label: adbVer } : { present: false, label: "" }
      );
      const [probeSettled, android] = await Promise.all([
        Promise.all(
          probes.map(async (p) => ({
            name: p.name,
            version: await probeCommandVersionAsync(p.cmd, p.args)
          }))
        ),
        androidPromise
      ]);
      return buildFinalEnvironmentReport(base, apps.apps.length, projects.length, probeSettled, android);
    } finally {
      pendingEnvRefresh = null;
    }
  })();
  pendingEnvRefresh.catch(() => {
  });
}
function formatReportSummary(report) {
  const runtimesStr = report.runtimes.length > 0 ? report.runtimes.map((r) => `${r.name} (${r.version})`).join(", ") : "None detected";
  const editorsStr = report.editors.length > 0 ? report.editors.map((e) => `${e.name} [id=${e.id}]`).join(", ") : "VSmart Code Studio only";
  const browsersStr = report.browsers.length > 0 ? report.browsers.join(", ") : "Default browser";
  const caps = report.capabilities;
  const capsSummary = caps ? [
    `Web=yes`,
    `Node/TS=${caps.canBuildNodeTs ? "yes" : "no"}`,
    `Python=${caps.canBuildPython ? "yes" : "no"}`,
    `AndroidBuild=${caps.canBuildAndroid ? "yes" : "scaffold-only (JDK/Android SDK missing)"}`,
    `FlutterBuild=${caps.canBuildFlutter ? "yes" : "no"}`,
    `Git=${caps.hasGit ? "yes" : "no"}`,
    `Docker=${caps.hasDocker ? "yes" : "no"}`
  ].join(", ") : "Web=yes";
  return [
    `Host OS: ${report.osLabel} (${report.arch}, ${report.cpuCores} cores, ${report.totalRamGb} GB RAM)`,
    `Available Editors: ${editorsStr}`,
    `Available Browsers: ${browsersStr}`,
    `Detected Runtimes & SDKs: ${runtimesStr}`,
    `Capabilities: ${capsSummary}`,
    `Workspace Projects: ${report.workspaceProjectsCount ?? 0} \xB7 Installed OS Apps discovered: ${report.installedAppsCount ?? 0}`
  ].join("\n");
}
function buildEnvironmentSummaryForPrompt(forceRefresh = false) {
  if (forceRefresh) {
    return formatReportSummary(getFullEnvironmentReport(true));
  }
  if (cachedEnv) {
    if (Date.now() - cachedEnv.at >= CACHE_TTL_MS3) {
      refreshFullEnvironmentReportInBackground(false);
    }
    return formatReportSummary(cachedEnv.report);
  }
  refreshFullEnvironmentReportInBackground(false);
  const apps = discoverInstalledSystemApps(false);
  const projects = listProjects();
  return [
    `Host OS: ${import_node_os3.default.platform()} (${import_node_os3.default.arch()}, ${import_node_os3.default.cpus().length} cores, ${Math.round(import_node_os3.default.totalmem() / 1024 ** 3 * 10) / 10} GB RAM)`,
    `Available Editors: Call inspect_environment for exact installed editors`,
    `Detected Runtimes & SDKs: Node.js (${process.version}) (full SDK scan warming in background)`,
    `Capabilities: Web=yes, Node/TS=yes`,
    `Workspace Projects: ${projects.length} \xB7 Installed OS Apps discovered: ${apps.apps.length}`
  ].join("\n");
}
function filterEnvironmentReport(category = "all", forceRefresh = false) {
  const report = getFullEnvironmentReport(forceRefresh);
  if (category === "editors") {
    return {
      osLabel: report.osLabel,
      editors: report.editors,
      browsers: report.browsers,
      capabilities: report.capabilities
    };
  }
  if (category === "runtimes") {
    return {
      osLabel: report.osLabel,
      runtimes: report.runtimes,
      sdks: report.sdks ?? [],
      capabilities: report.capabilities
    };
  }
  if (category === "apps") {
    const discovered = discoverInstalledSystemApps(forceRefresh);
    return {
      platform: discovered.platform,
      total: discovered.apps.length,
      apps: discovered.apps.slice(0, 60).map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        source: a.source
      }))
    };
  }
  if (category === "projects") {
    return {
      total: listProjects().length,
      projects: listProjects()
    };
  }
  return {
    osLabel: report.osLabel,
    arch: report.arch,
    cpuCores: report.cpuCores,
    totalRamGb: report.totalRamGb,
    editors: report.editors,
    browsers: report.browsers,
    runtimes: report.runtimes,
    sdks: report.sdks ?? [],
    capabilities: report.capabilities,
    installedAppsCount: report.installedAppsCount ?? 0,
    workspaceProjects: listProjects(),
    scannedAt: report.scannedAt
  };
}

// server/services/errorDiagnostics.ts
function lowerSafe(value) {
  return String(value ?? "").toLowerCase();
}
function diagnoseToolFailure(toolName, result) {
  const combined = `${result.summary} ${JSON.stringify(result.data ?? {})}`.toLowerCase();
  if (result.status === "desktop_bridge_required") {
    return {
      category: "bridge_required",
      recoverable: false,
      retryableWithSameArgs: false,
      rootCause: `Action "${toolName}" requires the local Electron desktop runtime.`,
      suggestedStrategy: "Explain honestly that native OS control requires the VSmart Desktop app. Offer a safe web/workspace alternative (e.g., opening a preview URL or saving files in the workspace)."
    };
  }
  if (/path escapes|blocked for security|ssrf|private\/local|permission denied|eacces|eperm|unauthorized|forbidden/.test(
    combined
  )) {
    return {
      category: "permission_or_security",
      recoverable: false,
      retryableWithSameArgs: false,
      rootCause: "Operation was blocked by workspace sandbox, security policy, or OS permissions.",
      suggestedStrategy: "Use a valid path strictly inside the allowed workspace/project directory or explain the security boundary clearly to the user."
    };
  }
  if (/timeout|timed out|etimedout|aborted/.test(combined)) {
    return {
      category: "timeout",
      recoverable: true,
      retryableWithSameArgs: true,
      rootCause: `Tool "${toolName}" exceeded its execution timeout.`,
      suggestedStrategy: "Try a narrower scope (e.g., fewer files or a single entry script), check for infinite loops, or retry once with simpler input."
    };
  }
  if (/syntaxerror|unexpected token|parse error|unterminated|ts\d{4}|typeerror|referenceerror|bracket mismatch/.test(
    combined
  )) {
    return {
      category: "syntax_error",
      recoverable: true,
      retryableWithSameArgs: false,
      rootCause: "Code syntax, typing, or runtime error detected.",
      suggestedStrategy: "Read the offending file lines, patch only the broken syntax/type/reference using patch_project_file, then re-verify with verify_project or run_project_tests."
    };
  }
  if (/test failed|assertionerror|tests? failing|failCount|\bfailed\b.*test/.test(combined)) {
    return {
      category: "test_failure",
      recoverable: true,
      retryableWithSameArgs: false,
      rootCause: "Automated test suite reported failing assertions.",
      suggestedStrategy: "Inspect the failing test output and corresponding implementation file, fix the logic bug with patch_project_file, and re-run run_project_tests."
    };
  }
  if (/cannot find module|module not found|enoent.*node_modules|not installed|command not found|missing sdk|android_home|gradle.*not found|flutter.*not found/.test(
    combined
  )) {
    const isSdk = /android_home|gradle|flutter|java|python|adb|sdk|compiler/.test(combined);
    return {
      category: isSdk ? "environment_missing" : "missing_dependency",
      recoverable: !isSdk,
      retryableWithSameArgs: false,
      rootCause: isSdk ? "Required local SDK, compiler, or CLI toolchain is not installed on this machine." : "Required module or dependency is missing in the project.",
      suggestedStrategy: isSdk ? "Call inspect_environment to verify available tools. Generate the complete source project scaffold honestly, and clearly tell the user which local SDK is needed to compile/run natively." : "Check imports and project files; either use zero-dependency standard APIs or explain which package needs to be installed."
    };
  }
  if (/not found|enoent|does not exist|no such file|unknown project|unknown routine/.test(combined)) {
    return {
      category: "not_found",
      recoverable: true,
      retryableWithSameArgs: false,
      rootCause: "Target file, project, app, or record does not exist at the requested path or name.",
      suggestedStrategy: "Inspect actual files/projects/apps first (list_project_files, list_files, or inspect_environment) and retry with the exact verified name or create the missing item."
    };
  }
  if (/invalid|required|expected|must be|validation|schema|missing /.test(combined)) {
    return {
      category: "invalid_args",
      recoverable: true,
      retryableWithSameArgs: false,
      rootCause: "Tool received invalid or incomplete arguments.",
      suggestedStrategy: "Review the required parameter schema and retry with properly formatted, non-empty arguments."
    };
  }
  if (/econnrefused|enotfound|fetch failed|network|502|503|504|offline/.test(combined)) {
    return {
      category: "network_error",
      recoverable: true,
      retryableWithSameArgs: true,
      rootCause: "External network or local service connection failed.",
      suggestedStrategy: "Retry once or switch to an offline/local alternative (e.g., workspace knowledge or web_search fallback). Report honestly if still unreachable."
    };
  }
  const category = "unknown";
  return {
    category,
    recoverable: true,
    retryableWithSameArgs: false,
    rootCause: result.summary || `Tool "${toolName}" failed without a specific diagnostic code.`,
    suggestedStrategy: "Inspect the current state/environment and try an alternative tool or approach rather than repeating the exact same failing call."
  };
}
function stableNormalize(value) {
  if (Array.isArray(value)) {
    return value.map(stableNormalize);
  }
  if (value && typeof value === "object") {
    const obj = value;
    const sorted = {};
    for (const key of Object.keys(obj).sort()) {
      sorted[key] = stableNormalize(obj[key]);
    }
    return sorted;
  }
  if (typeof value === "string") {
    return value.trim();
  }
  return value;
}
function buildToolCallFingerprint(toolName, args) {
  try {
    return `${toolName.toLowerCase()}::${JSON.stringify(stableNormalize(args))}`;
  } catch {
    return `${toolName.toLowerCase()}::${lowerSafe(Object.keys(args).join(","))}`;
  }
}
var ToolLoopGuard = class {
  constructor() {
    this.callCounts = /* @__PURE__ */ new Map();
    this.failedCounts = /* @__PURE__ */ new Map();
    this.readOnlyTools = /* @__PURE__ */ new Set([
      "list_files",
      "read_document",
      "search_memories",
      "list_reminders",
      "list_notes",
      "list_tasks",
      "list_routines",
      "list_project_files",
      "search_codebase",
      "inspect_environment",
      "get_task_context",
      "get_system_status",
      "get_morning_briefing",
      "web_search",
      "audit_codebase",
      "verify_project"
    ]);
    this.failedToolsSeen = /* @__PURE__ */ new Set();
    this.recoveredCount = 0;
  }
  check(toolName, args) {
    const fp = buildToolCallFingerprint(toolName, args);
    const totalPrev = this.callCounts.get(fp) ?? 0;
    const failedPrev = this.failedCounts.get(fp) ?? 0;
    if (failedPrev >= 2) {
      return {
        allowed: false,
        reason: `Blocked duplicate failing call to "${toolName}" (already failed ${failedPrev} times with identical arguments). Try a different strategy, inspect the environment/files, or report the blocker honestly.`,
        diagnosis: {
          category: "duplicate_call",
          recoverable: true,
          retryableWithSameArgs: false,
          rootCause: `Repeated identical failing invocation of "${toolName}".`,
          suggestedStrategy: "Change the tool arguments, fix the underlying file/error first, or use an alternative tool/approach."
        }
      };
    }
    const isReadOnly = this.readOnlyTools.has(toolName);
    const maxSameCall = isReadOnly ? 3 : 2;
    if (totalPrev >= maxSameCall) {
      return {
        allowed: false,
        reason: `Blocked redundant call to "${toolName}" (already called ${totalPrev} times with identical arguments in this task). Reuse the previous result instead of repeating it.`,
        diagnosis: {
          category: "duplicate_call",
          recoverable: true,
          retryableWithSameArgs: false,
          rootCause: `Redundant duplicate invocation of "${toolName}".`,
          suggestedStrategy: "Proceed to the next logical step using the already-obtained result."
        }
      };
    }
    return { allowed: true };
  }
  recordOutcome(toolName, args, ok) {
    const fp = buildToolCallFingerprint(toolName, args);
    this.callCounts.set(fp, (this.callCounts.get(fp) ?? 0) + 1);
    if (!ok) {
      this.failedCounts.set(fp, (this.failedCounts.get(fp) ?? 0) + 1);
      this.failedToolsSeen.add(toolName);
      return { recovered: false };
    }
    if (this.failedToolsSeen.has(toolName)) {
      this.failedToolsSeen.delete(toolName);
      this.recoveredCount += 1;
      return { recovered: true };
    }
    return { recovered: false };
  }
};

// server/services/geminiClient.ts
var import_genai = require("@google/genai");
var cachedClient = null;
var cachedTtsClient = null;
var cachedLiveClient = null;
var cachedKeyFingerprint = "";
function resolveActiveGeminiCredential() {
  const primary = process.env.GEMINI_API_KEY?.trim();
  if (primary) {
    return { apiKey: primary, source: "user_env" };
  }
  const adminFallback = process.env.ADMIN_FALLBACK_GEMINI_API_KEY?.trim();
  if (adminFallback) {
    return { apiKey: adminFallback, source: "admin_fallback" };
  }
  return { apiKey: void 0, source: "none" };
}
function ensureCacheMatchesActiveKey() {
  const { apiKey } = resolveActiveGeminiCredential();
  const fp = apiKey ?? "";
  if (fp !== cachedKeyFingerprint) {
    cachedKeyFingerprint = fp;
    cachedClient = null;
    cachedTtsClient = null;
    cachedLiveClient = null;
  }
  return apiKey;
}
function getGeminiClient() {
  const apiKey = ensureCacheMatchesActiveKey();
  if (!cachedClient) {
    cachedClient = new import_genai.GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return cachedClient;
}
function getGeminiTtsClient() {
  const apiKey = ensureCacheMatchesActiveKey();
  if (!cachedTtsClient) {
    cachedTtsClient = new import_genai.GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return cachedTtsClient;
}
function getGeminiLiveClient() {
  const apiKey = ensureCacheMatchesActiveKey();
  if (!cachedLiveClient) {
    cachedLiveClient = new import_genai.GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return cachedLiveClient;
}
function isGeminiConfigured() {
  return resolveActiveGeminiCredential().source !== "none";
}

// server/services/toolExecutor.ts
var import_node_child_process7 = require("node:child_process");
var import_node_crypto3 = require("node:crypto");
var import_node_fs11 = __toESM(require("node:fs"), 1);
var import_node_path11 = __toESM(require("node:path"), 1);
var import_node_util5 = require("node:util");
var cheerio2 = __toESM(require("cheerio"), 1);
var import_esbuild2 = require("esbuild");

// server/services/memoryManager.ts
var import_node_crypto = require("node:crypto");
function normalizeKey(input) {
  return input.trim().toLowerCase().replace(/\s+/g, " ");
}
function listMemories(category) {
  const store = readStore();
  if (!category) return store.memories;
  return store.memories.filter((m) => m.category === category);
}
function saveMemory(params) {
  const store = readStore();
  const normKey = normalizeKey(params.key);
  const normVal = params.value.trim().toLowerCase();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existingIndex = store.memories.findIndex(
    (m) => normalizeKey(m.key) === normKey || m.category === params.category && m.value.trim().toLowerCase() === normVal
  );
  if (existingIndex >= 0) {
    const updated = {
      ...store.memories[existingIndex],
      key: params.key.trim(),
      value: params.value.trim(),
      category: params.category,
      approved: params.approved ?? true,
      updatedAt: now
    };
    store.memories[existingIndex] = updated;
    writeStore(store);
    return { item: updated, deduplicated: true };
  }
  const created = {
    id: `mem_${(0, import_node_crypto.randomUUID)().slice(0, 8)}`,
    category: params.category,
    key: params.key.trim(),
    value: params.value.trim(),
    approved: params.approved ?? true,
    createdAt: now,
    updatedAt: now
  };
  store.memories.unshift(created);
  writeStore(store);
  return { item: created, deduplicated: false };
}
function updateMemory(id, patch) {
  const store = readStore();
  const idx = store.memories.findIndex((m) => m.id === id);
  if (idx < 0) return null;
  const updated = {
    ...store.memories[idx],
    ...patch,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  store.memories[idx] = updated;
  writeStore(store);
  return updated;
}
function deleteMemory(id) {
  const store = readStore();
  const before = store.memories.length;
  store.memories = store.memories.filter((m) => m.id !== id);
  if (store.memories.length === before) return false;
  writeStore(store);
  return true;
}
function buildMemoryContext(query) {
  const approved = listMemories().filter((m) => m.approved);
  if (approved.length === 0) return "No persistent user memories stored yet.";
  const queryTerms = (query ?? "").toLowerCase().split(/\s+/).filter((t) => t.length > 2);
  const scored = approved.map((m) => {
    let score = m.category === "profile" || m.category === "instruction" ? 2 : 0;
    const text = `${m.key} ${m.value}`.toLowerCase();
    for (const term of queryTerms) {
      if (text.includes(term)) score += 3;
    }
    return { m, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 12).map(({ m }) => `- [${m.category}] ${m.key}: ${m.value}`).join("\n");
}

// server/services/projectSnapshotService.ts
var import_node_crypto2 = require("node:crypto");
var import_node_fs7 = __toESM(require("node:fs"), 1);
var import_node_path7 = __toESM(require("node:path"), 1);
var SNAPSHOTS_ROOT = import_node_path7.default.resolve(process.cwd(), "server", "data", "project_snapshots");
var MAX_SNAPSHOTS_PER_PROJECT = 15;
var VALID_SNAP_ID_RE = /^snap_[a-zA-Z0-9_-]{4,48}$/;
function resolveSnapshotDir(projectName) {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  import_node_fs7.default.mkdirSync(SNAPSHOTS_ROOT, { recursive: true });
  const absDir = import_node_path7.default.resolve(SNAPSHOTS_ROOT, proj.projectName);
  if (!absDir.startsWith(SNAPSHOTS_ROOT + import_node_path7.default.sep)) {
    return { ok: false, error: "Snapshot path escapes snapshot root." };
  }
  return { ok: true, projectName: proj.projectName, absDir };
}
function resolveSnapshotFile(projectName, snapshotId) {
  if (!VALID_SNAP_ID_RE.test(snapshotId)) {
    return { ok: false, error: "Invalid snapshot ID." };
  }
  const dir = resolveSnapshotDir(projectName);
  if (!dir.ok) return dir;
  const absPath = import_node_path7.default.resolve(dir.absDir, `${snapshotId}.json`);
  if (!absPath.startsWith(dir.absDir + import_node_path7.default.sep)) {
    return { ok: false, error: "Snapshot file path escapes snapshot directory." };
  }
  return { ok: true, absPath, projectName: dir.projectName };
}
function createProjectSnapshot(projectName, label) {
  const listed = listProjectFiles(projectName);
  if (!listed.ok || listed.files.length === 0) return null;
  const snapDir = resolveSnapshotDir(listed.project.name);
  if (!snapDir.ok) return null;
  const capturedFiles = [];
  for (const f of listed.files) {
    const read = readProjectFile(listed.project.name, f.path);
    if (read.ok) {
      capturedFiles.push({ path: read.path, content: read.content });
    }
  }
  if (capturedFiles.length === 0) return null;
  import_node_fs7.default.mkdirSync(snapDir.absDir, { recursive: true });
  const id = `snap_${Date.now()}_${(0, import_node_crypto2.randomUUID)().slice(0, 6)}`;
  const record = {
    id,
    projectName: snapDir.projectName,
    label: label.trim().slice(0, 120) || "Auto Snapshot",
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    fileCount: capturedFiles.length,
    files: capturedFiles
  };
  const targetPath = import_node_path7.default.resolve(snapDir.absDir, `${id}.json`);
  if (!targetPath.startsWith(snapDir.absDir + import_node_path7.default.sep)) return null;
  import_node_fs7.default.writeFileSync(targetPath, JSON.stringify(record), "utf8");
  try {
    const existing = import_node_fs7.default.readdirSync(snapDir.absDir).filter((f) => f.endsWith(".json")).sort().reverse();
    for (const stale of existing.slice(MAX_SNAPSHOTS_PER_PROJECT)) {
      const staleAbs = import_node_path7.default.resolve(snapDir.absDir, stale);
      if (staleAbs.startsWith(snapDir.absDir + import_node_path7.default.sep)) {
        import_node_fs7.default.unlinkSync(staleAbs);
      }
    }
  } catch {
  }
  return {
    id: record.id,
    projectName: record.projectName,
    label: record.label,
    createdAt: record.createdAt,
    fileCount: record.fileCount
  };
}
function listProjectSnapshots(projectName) {
  const snapDir = resolveSnapshotDir(projectName);
  if (!snapDir.ok || !import_node_fs7.default.existsSync(snapDir.absDir)) return [];
  const files = import_node_fs7.default.readdirSync(snapDir.absDir).filter((f) => f.endsWith(".json")).sort().reverse();
  const list = [];
  for (const file of files) {
    try {
      const abs = import_node_path7.default.resolve(snapDir.absDir, file);
      if (!abs.startsWith(snapDir.absDir + import_node_path7.default.sep)) continue;
      const parsed = JSON.parse(import_node_fs7.default.readFileSync(abs, "utf8"));
      list.push({
        id: parsed.id,
        projectName: parsed.projectName,
        label: parsed.label,
        createdAt: parsed.createdAt,
        fileCount: parsed.fileCount
      });
    } catch {
    }
  }
  return list;
}
function buildCompactLineDiff(beforeText, afterText) {
  const before = beforeText ? beforeText.split("\n") : [];
  const after = afterText ? afterText.split("\n") : [];
  const diff = [];
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) {
    start++;
  }
  let endBefore = before.length - 1;
  let endAfter = after.length - 1;
  while (endBefore >= start && endAfter >= start && before[endBefore] === after[endAfter]) {
    endBefore--;
    endAfter--;
  }
  const ctxBeforeStart = Math.max(0, start - 2);
  for (let i = ctxBeforeStart; i < start; i++) {
    diff.push({ type: "ctx", text: before[i] });
  }
  for (let i = start; i <= endBefore; i++) {
    diff.push({ type: "del", text: before[i] });
  }
  for (let i = start; i <= endAfter; i++) {
    diff.push({ type: "add", text: after[i] });
  }
  const ctxAfterEnd = Math.min(after.length - 1, endAfter + 2);
  for (let i = endAfter + 1; i <= ctxAfterEnd; i++) {
    diff.push({ type: "ctx", text: after[i] });
  }
  return diff.slice(0, 120);
}
function diffSnapshotAgainstCurrent(projectName, snapshotId) {
  const resolved = resolveSnapshotFile(projectName, snapshotId);
  if (!resolved.ok) return resolved;
  if (!import_node_fs7.default.existsSync(resolved.absPath)) {
    return { ok: false, error: "Snapshot not found." };
  }
  const snap = JSON.parse(import_node_fs7.default.readFileSync(resolved.absPath, "utf8"));
  const currentListed = listProjectFiles(resolved.projectName);
  if (!currentListed.ok) return currentListed;
  const snapMap = new Map(snap.files.map((f) => [f.path, f.content]));
  const currMap = /* @__PURE__ */ new Map();
  for (const f of currentListed.files) {
    const r = readProjectFile(resolved.projectName, f.path);
    if (r.ok) currMap.set(r.path, r.content);
  }
  const allPaths = Array.from(/* @__PURE__ */ new Set([...snapMap.keys(), ...currMap.keys()])).sort();
  const diffs = [];
  for (const p of allPaths) {
    const before = snapMap.get(p);
    const after = currMap.get(p);
    if (before === void 0 && after !== void 0) {
      diffs.push({
        path: p,
        status: "added",
        beforeLines: 0,
        afterLines: after.split("\n").length,
        diffLines: after.split("\n").slice(0, 40).map((text) => ({ type: "add", text }))
      });
    } else if (before !== void 0 && after === void 0) {
      diffs.push({
        path: p,
        status: "removed",
        beforeLines: before.split("\n").length,
        afterLines: 0,
        diffLines: before.split("\n").slice(0, 40).map((text) => ({ type: "del", text }))
      });
    } else if (before !== void 0 && after !== void 0) {
      if (before === after) {
        diffs.push({
          path: p,
          status: "unchanged",
          beforeLines: before.split("\n").length,
          afterLines: after.split("\n").length,
          diffLines: []
        });
      } else {
        diffs.push({
          path: p,
          status: "modified",
          beforeLines: before.split("\n").length,
          afterLines: after.split("\n").length,
          diffLines: buildCompactLineDiff(before, after)
        });
      }
    }
  }
  return {
    ok: true,
    snapshot: {
      id: snap.id,
      projectName: snap.projectName,
      label: snap.label,
      createdAt: snap.createdAt,
      fileCount: snap.fileCount
    },
    diffs
  };
}
function restoreProjectSnapshot(projectName, snapshotId) {
  const resolved = resolveSnapshotFile(projectName, snapshotId);
  if (!resolved.ok) return resolved;
  if (!import_node_fs7.default.existsSync(resolved.absPath)) {
    return { ok: false, error: "Snapshot not found." };
  }
  const snap = JSON.parse(import_node_fs7.default.readFileSync(resolved.absPath, "utf8"));
  const proj = resolveProjectDir(resolved.projectName);
  if (!proj.ok) return proj;
  const backup = createProjectSnapshot(proj.projectName, `Before undo (${snap.label})`);
  const current = listProjectFiles(proj.projectName);
  const snapPathSet = new Set(snap.files.map((f) => f.path));
  if (current.ok) {
    for (const f of current.files) {
      if (!snapPathSet.has(f.path)) {
        const resPath = resolveProjectFilePath(proj.projectName, f.path);
        if (resPath.ok && import_node_fs7.default.existsSync(resPath.absPath)) {
          import_node_fs7.default.unlinkSync(resPath.absPath);
        }
      }
    }
  }
  let restoredFiles = 0;
  for (const file of snap.files) {
    const written = writeProjectFile(proj.projectName, file.path, file.content);
    if (written.ok) restoredFiles++;
  }
  return {
    ok: true,
    projectName: sanitizeProjectName(proj.projectName),
    restoredFiles,
    backupSnapshotId: backup?.id ?? null
  };
}

// server/services/systemFsService.ts
var import_node_child_process5 = require("node:child_process");
var import_node_fs8 = __toESM(require("node:fs"), 1);
var import_node_os4 = __toESM(require("node:os"), 1);
var import_node_path8 = __toESM(require("node:path"), 1);
var SENSITIVE_NAME_RE = /^(?:\.env(?:\..+)?|\.ssh|\.gnupg|\.aws|id_rsa|id_ed25519|authorized_keys|known_hosts|cookies|login data|web data|key4\.db|cert9\.db)$/i;
var FOLDER_ALIASES = {
  desktop: "Desktop",
  documents: "Documents",
  docs: "Documents",
  downloads: "Downloads",
  pictures: "Pictures",
  photos: "Pictures",
  music: "Music",
  videos: "Videos",
  home: "",
  workspace: "__WORKSPACE__",
  projects: "__PROJECTS__"
};
function isHeadlessLinux() {
  return process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
}
function getSafeUserRoots() {
  const homeDir = import_node_path8.default.resolve(import_node_os4.default.homedir());
  const workspaceDir = import_node_path8.default.resolve(WORKSPACE_ROOT);
  const projectsDir = import_node_path8.default.resolve(workspaceDir, "Projects");
  const protectedRoots = /* @__PURE__ */ new Set([
    homeDir,
    workspaceDir,
    projectsDir,
    import_node_path8.default.resolve(homeDir, "Desktop"),
    import_node_path8.default.resolve(homeDir, "Documents"),
    import_node_path8.default.resolve(homeDir, "Downloads"),
    import_node_path8.default.resolve(homeDir, "Pictures"),
    import_node_path8.default.resolve(homeDir, "Music"),
    import_node_path8.default.resolve(homeDir, "Videos"),
    import_node_path8.default.parse(homeDir).root
  ]);
  return { homeDir, workspaceDir, projectsDir, protectedRoots };
}
function isStrictlyInside(candidate, parent) {
  const resolvedCandidate = import_node_path8.default.resolve(candidate);
  const resolvedParent = import_node_path8.default.resolve(parent);
  if (resolvedCandidate === resolvedParent) return true;
  const sep = resolvedParent.endsWith(import_node_path8.default.sep) ? "" : import_node_path8.default.sep;
  return resolvedCandidate.startsWith(resolvedParent + sep);
}
function containsSensitiveSegment(absPath) {
  const segments = absPath.split(/[\\/]+/).filter(Boolean);
  return segments.some((seg) => SENSITIVE_NAME_RE.test(seg));
}
function resolveRealUserPath(rawPath) {
  const input = String(rawPath ?? "").trim();
  if (!input) {
    return { ok: false, error: "Path is required." };
  }
  if (input.includes("\0")) {
    return { ok: false, error: "Invalid null byte in path." };
  }
  const { homeDir, workspaceDir, projectsDir, protectedRoots } = getSafeUserRoots();
  const normalizedSlashes = input.replace(/\\/g, "/");
  const rawSegments = normalizedSlashes.split("/").filter(Boolean);
  if (rawSegments.some((s) => s === "..")) {
    return { ok: false, error: 'Security policy blocked path traversal ("..").' };
  }
  let candidate;
  if (normalizedSlashes.startsWith("~/") || normalizedSlashes === "~") {
    const rest = normalizedSlashes === "~" ? "" : normalizedSlashes.slice(2);
    candidate = import_node_path8.default.resolve(homeDir, rest);
  } else if (import_node_path8.default.isAbsolute(input)) {
    candidate = import_node_path8.default.resolve(input);
  } else {
    const firstLower = rawSegments[0]?.toLowerCase() ?? "";
    const mapped = FOLDER_ALIASES[firstLower];
    const rest = rawSegments.slice(1).join(import_node_path8.default.sep);
    if (mapped === "__WORKSPACE__") {
      candidate = rest ? import_node_path8.default.resolve(workspaceDir, rest) : workspaceDir;
    } else if (mapped === "__PROJECTS__") {
      candidate = rest ? import_node_path8.default.resolve(projectsDir, rest) : projectsDir;
    } else if (typeof mapped === "string") {
      const base = mapped ? import_node_path8.default.join(homeDir, mapped) : homeDir;
      candidate = rest ? import_node_path8.default.resolve(base, rest) : base;
    } else {
      const wsCandidate = import_node_path8.default.resolve(workspaceDir, input);
      candidate = import_node_fs8.default.existsSync(wsCandidate) ? wsCandidate : import_node_path8.default.resolve(homeDir, input);
    }
  }
  const insideHome = isStrictlyInside(candidate, homeDir);
  const insideWorkspace = isStrictlyInside(candidate, workspaceDir);
  if (!insideHome && !insideWorkspace) {
    return {
      ok: false,
      error: `Security policy restricted path "${input}": only user folders (Home, Desktop, Documents, Downloads, Projects) and VSmart workspace are allowed.`
    };
  }
  if (containsSensitiveSegment(candidate)) {
    return {
      ok: false,
      error: `Security policy blocked sensitive credential/system file "${input}".`
    };
  }
  const isProtectedRoot = protectedRoots.has(import_node_path8.default.resolve(candidate));
  const displayPath = insideWorkspace ? import_node_path8.default.relative(workspaceDir, candidate).replace(/\\/g, "/") || "Workspace" : `~/${import_node_path8.default.relative(homeDir, candidate).replace(/\\/g, "/")}`.replace(/\/$/, "") || "~";
  return { ok: true, absPath: candidate, displayPath, isProtectedRoot };
}
function listSystemFolder(rawFolder) {
  const resolved = resolveRealUserPath(rawFolder || "Desktop");
  if (!resolved.ok) return resolved;
  if (!import_node_fs8.default.existsSync(resolved.absPath)) {
    return { ok: false, error: `Folder "${resolved.displayPath}" does not exist on this system.` };
  }
  const stat = import_node_fs8.default.statSync(resolved.absPath);
  if (!stat.isDirectory()) {
    return { ok: false, error: `"${resolved.displayPath}" is a file, not a folder.` };
  }
  const rawEntries = import_node_fs8.default.readdirSync(resolved.absPath, { withFileTypes: true });
  const entries = [];
  for (const entry of rawEntries) {
    if (SENSITIVE_NAME_RE.test(entry.name)) continue;
    const full = import_node_path8.default.join(resolved.absPath, entry.name);
    try {
      const s = import_node_fs8.default.statSync(full);
      entries.push({
        name: entry.name,
        path: `${resolved.displayPath === "~" ? "~" : resolved.displayPath}/${entry.name}`,
        type: entry.isDirectory() ? "directory" : "file",
        sizeBytes: s.size,
        modifiedAt: s.mtime.toISOString()
      });
    } catch {
    }
  }
  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
    return b.modifiedAt.localeCompare(a.modifiedAt);
  });
  return {
    ok: true,
    folder: resolved.absPath,
    displayPath: resolved.displayPath,
    entries: entries.slice(0, 80)
  };
}
function deleteSystemPath(rawPath) {
  const resolved = resolveRealUserPath(rawPath);
  if (!resolved.ok) return resolved;
  if (resolved.isProtectedRoot) {
    return {
      ok: false,
      error: `Refusing to delete protected root folder "${resolved.displayPath}".`
    };
  }
  if (!import_node_fs8.default.existsSync(resolved.absPath)) {
    return { ok: false, error: `"${resolved.displayPath}" was not found.` };
  }
  try {
    const stat = import_node_fs8.default.statSync(resolved.absPath);
    if (stat.isDirectory()) {
      import_node_fs8.default.rmSync(resolved.absPath, { recursive: true, force: false });
      return { ok: true, deletedPath: resolved.displayPath, deletedType: "directory" };
    }
    import_node_fs8.default.unlinkSync(resolved.absPath);
    return { ok: true, deletedPath: resolved.displayPath, deletedType: "file" };
  } catch (err) {
    return {
      ok: false,
      error: `Failed to delete "${resolved.displayPath}": ${err instanceof Error ? err.message : "Unknown error"}`
    };
  }
}
function revealInSystemFileManager(rawPath) {
  const resolved = resolveRealUserPath(rawPath);
  if (!resolved.ok) {
    return { ok: false, message: resolved.error };
  }
  if (!import_node_fs8.default.existsSync(resolved.absPath)) {
    return { ok: false, message: `"${resolved.displayPath}" was not found.`, displayPath: resolved.displayPath };
  }
  if (isHeadlessLinux()) {
    return {
      ok: false,
      desktopBridgeRequired: true,
      displayPath: resolved.displayPath,
      message: `Explorer/Finder window "${resolved.displayPath}" ke liye VSmart Electron Desktop app chahiye.`
    };
  }
  try {
    const isFile = import_node_fs8.default.statSync(resolved.absPath).isFile();
    if (process.platform === "win32") {
      const args = isFile ? [`/select,${resolved.absPath}`] : [resolved.absPath];
      const child = (0, import_node_child_process5.spawn)("explorer.exe", args, { detached: true, stdio: "ignore" });
      child.unref();
    } else if (process.platform === "darwin") {
      const args = isFile ? ["-R", resolved.absPath] : [resolved.absPath];
      const child = (0, import_node_child_process5.spawn)("open", args, { detached: true, stdio: "ignore" });
      child.unref();
    } else {
      const targetDir = isFile ? import_node_path8.default.dirname(resolved.absPath) : resolved.absPath;
      const child = (0, import_node_child_process5.spawn)("xdg-open", [targetDir], { detached: true, stdio: "ignore" });
      child.unref();
    }
    return {
      ok: true,
      displayPath: resolved.displayPath,
      message: `File Manager mein "${resolved.displayPath}" khol diya hai.`
    };
  } catch (err) {
    return {
      ok: false,
      displayPath: resolved.displayPath,
      message: `File Manager kholne mein error: ${err instanceof Error ? err.message : "Unknown error"}`
    };
  }
}

// server/services/systemBriefing.ts
var import_node_fs9 = __toESM(require("node:fs"), 1);
var import_node_os5 = __toESM(require("node:os"), 1);
var import_node_path9 = __toESM(require("node:path"), 1);
function countWorkspaceFiles(dirAbs) {
  if (!import_node_fs9.default.existsSync(dirAbs)) return 0;
  let count = 0;
  for (const entry of import_node_fs9.default.readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      count += countWorkspaceFiles(import_node_path9.default.join(dirAbs, entry.name));
    } else {
      count += 1;
    }
  }
  return count;
}
function formatUptime(totalSeconds) {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor(totalSeconds % 86400 / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}
function getLiveSystemTelemetry() {
  const cpus = import_node_os5.default.cpus();
  const totalBytes = import_node_os5.default.totalmem();
  const freeBytes = import_node_os5.default.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const totalRamGb = Math.round(totalBytes / 1024 ** 3 * 10) / 10;
  const freeRamGb = Math.round(freeBytes / 1024 ** 3 * 10) / 10;
  const usedRamGb = Math.round(usedBytes / 1024 ** 3 * 10) / 10;
  const ramUsedPercent = totalBytes > 0 ? Math.round(usedBytes / totalBytes * 100) : 0;
  const load3 = import_node_os5.default.loadavg();
  return {
    hostname: import_node_os5.default.hostname(),
    platform: `${import_node_os5.default.platform()} ${import_node_os5.default.release()}`,
    arch: import_node_os5.default.arch(),
    cpuModel: cpus[0]?.model?.trim() || "Unknown CPU",
    cpuCores: cpus.length || 1,
    loadAvg1m: Math.round((load3[0] ?? 0) * 100) / 100,
    totalRamGb,
    usedRamGb,
    freeRamGb,
    ramUsedPercent,
    uptimeFormatted: formatUptime(import_node_os5.default.uptime()),
    workspaceFileCount: countWorkspaceFiles(WORKSPACE_ROOT)
  };
}
function buildSystemBriefing() {
  const store = readStore();
  const telemetry = getLiveSystemTelemetry();
  const now = /* @__PURE__ */ new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "\u0938\u0941\u092A\u094D\u0930\u092D\u093E\u0924 \u092C\u0949\u0938\u0964" : hour < 17 ? "\u0928\u092E\u0938\u094D\u0924\u0947 \u092C\u0949\u0938\u0964" : "\u0936\u0941\u092D \u0938\u0902\u0927\u094D\u092F\u093E \u092C\u0949\u0938\u0964";
  const pendingReminders = store.reminders.filter((r) => !r.completed);
  const openTasks = store.tasks.filter((t) => t.status !== "done");
  const highPriorityTasks = openTasks.filter((t) => t.priority === "high");
  const topReminder = pendingReminders[0]?.title;
  const topTask = highPriorityTasks[0]?.title ?? openTasks[0]?.title;
  const summaryParts = [
    greeting,
    `\u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0942\u0930\u0940 \u0924\u0930\u0939 \u0911\u0928\u0932\u093E\u0907\u0928 \u0939\u0948 \u2014 \u0915\u0941\u0932 ${telemetry.totalRamGb} GB \u092E\u0947\u0902 \u0938\u0947 ${telemetry.freeRamGb} GB RAM \u0916\u093E\u0932\u0940 \u0939\u0948 \u0914\u0930 ${telemetry.cpuCores} CPU \u0915\u094B\u0930 \u091A\u0932 \u0930\u0939\u0947 \u0939\u0948\u0902\u0964`,
    pendingReminders.length > 0 ? `\u0906\u092A\u0915\u0947 ${pendingReminders.length} \u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930 \u092C\u093E\u0915\u0940 \u0939\u0948\u0902, \u0938\u092C\u0938\u0947 \u092A\u0939\u0932\u093E \u0939\u0948: ${topReminder}\u0964` : "\u0905\u092D\u0940 \u0915\u094B\u0908 \u092A\u0947\u0902\u0921\u093F\u0902\u0917 \u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964",
    openTasks.length > 0 ? `\u0906\u092A\u0915\u0940 \u0932\u093F\u0938\u094D\u091F \u092E\u0947\u0902 ${openTasks.length} \u091F\u093E\u0938\u094D\u0915 \u092C\u093E\u0915\u0940 \u0939\u0948\u0902 \u2014 \u092E\u0941\u0916\u094D\u092F \u091F\u093E\u0938\u094D\u0915: ${topTask}\u0964` : "\u0905\u092D\u0940 \u0915\u094B\u0908 \u092A\u0947\u0902\u0921\u093F\u0902\u0917 \u091F\u093E\u0938\u094D\u0915 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964",
    `\u092C\u0924\u093E\u0907\u090F \u092C\u0949\u0938, \u0905\u092D\u0940 \u0915\u094C\u0928 \u0938\u093E \u0915\u093E\u092E \u092A\u0942\u0930\u093E \u0915\u0930\u0942\u0901?`
  ];
  return {
    greeting,
    generatedAt: now.toISOString(),
    spokenSummary: summaryParts.join(" "),
    telemetry,
    pendingReminders: pendingReminders.length,
    openTasks: openTasks.length,
    highPriorityTasks: highPriorityTasks.length,
    notesCount: store.notes.length,
    memoriesCount: store.memories.filter((m) => m.approved).length,
    routinesCount: store.routines.length
  };
}

// server/services/systemDiagnosticsService.ts
var import_node_child_process6 = require("node:child_process");
var import_node_fs10 = __toESM(require("node:fs"), 1);
var import_node_http = __toESM(require("node:http"), 1);
var import_node_net = __toESM(require("node:net"), 1);
var import_node_path10 = __toESM(require("node:path"), 1);
var import_node_util4 = require("node:util");
var execFileAsync4 = (0, import_node_util4.promisify)(import_node_child_process6.execFile);
var LOCAL_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);
var COMMAND_TIMEOUT_MS = 12e3;
var MAX_OUTPUT_CHARS = 6e3;
var CATASTROPHIC_COMMAND_PATTERNS = [
  { re: /\brm\s+-[a-z]*r[a-z]*f[a-z]*\s+(?:\/|~|\$HOME|\*)\s*(?:$|[;&|])/i, reason: "Blocked catastrophic recursive delete command." },
  { re: /\brm\s+-[a-z]*f[a-z]*r[a-z]*\s+(?:\/|~|\$HOME|\*)\s*(?:$|[;&|])/i, reason: "Blocked catastrophic recursive delete command." },
  { re: /\bformat\s+[a-z]:/i, reason: "Blocked disk format command." },
  { re: /\b(?:mkfs|fdisk|diskpart|bcdedit)\b/i, reason: "Blocked disk/boot modification command." },
  { re: /\b(?:shutdown|reboot|halt|poweroff)\b/i, reason: "Blocked OS power-state command." },
  { re: /\bdel\s+\/[a-z\s]*[fsq][a-z\s]*[c-z]:\\/i, reason: "Blocked destructive Windows system delete command." },
  { re: /\brmdir\s+\/s\s+\/q\s+[c-z]:\\/i, reason: "Blocked destructive Windows directory wipe." },
  { re: /:\(\)\s*\{\s*:\|:&\s*\};:/, reason: "Blocked fork-bomb pattern." },
  { re: /\breg\s+delete\s+hklm/i, reason: "Blocked dangerous Windows registry deletion." },
  { re: /\b(?:curl|wget)\b[^|]*\|\s*(?:sh|bash|powershell|pwsh|cmd)/i, reason: "Blocked remote pipe-to-shell execution." }
];
function normalizeLocalTarget(input) {
  const defaultPort = Number(process.env.PORT) || 3e3;
  if (input.url && input.url.trim()) {
    const raw = input.url.trim();
    const withProto = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
    let parsed;
    try {
      parsed = new URL(withProto);
    } catch {
      return { ok: false, error: `Invalid local server URL: "${raw}".` };
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return { ok: false, error: "Only HTTP/HTTPS localhost probes are allowed." };
    }
    const lowerHost = parsed.hostname.toLowerCase();
    if (!LOCAL_HOSTS.has(lowerHost)) {
      return {
        ok: false,
        error: `Blocked: check_local_server only probes local addresses (localhost / 127.0.0.1), not "${parsed.hostname}".`
      };
    }
    const effectivePort = parsed.port ? Number(parsed.port) : parsed.protocol === "https:" ? 443 : 80;
    if (!Number.isInteger(effectivePort) || effectivePort < 1 || effectivePort > 65535) {
      return { ok: false, error: `Invalid port number: ${parsed.port}.` };
    }
    const probeHost = lowerHost === "0.0.0.0" ? "127.0.0.1" : lowerHost;
    parsed.hostname = probeHost;
    return { ok: true, url: parsed.toString(), host: probeHost, port: effectivePort };
  }
  const port = typeof input.port === "number" && Number.isFinite(input.port) ? Math.floor(input.port) : defaultPort;
  if (port < 1 || port > 65535) {
    return { ok: false, error: `Invalid port number: ${port}. Must be 1\u201365535.` };
  }
  return { ok: true, url: `http://127.0.0.1:${port}/`, host: "127.0.0.1", port };
}
function checkTcpPortOpen(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = import_node_net.default.createConnection({ host, port });
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(res);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish({ open: true }));
    socket.once("timeout", () => finish({ open: false, errorCode: "ETIMEDOUT", errorMessage: `Connection timed out after ${timeoutMs}ms` }));
    socket.once("error", (err) => {
      finish({ open: false, errorCode: err.code || "ECONNERROR", errorMessage: err.message });
    });
  });
}
async function probeLocalServer(input = {}) {
  const target = normalizeLocalTarget(input);
  if (!target.ok) return target;
  const startedAt = Date.now();
  const tcp = await checkTcpPortOpen(target.host, target.port, 1600);
  if (!tcp.open) {
    const latencyMs2 = Date.now() - startedAt;
    const isRefused = tcp.errorCode === "ECONNREFUSED";
    return {
      ok: true,
      result: {
        reachable: false,
        tcpOpen: false,
        url: target.url,
        host: target.host,
        port: target.port,
        httpStatus: null,
        latencyMs: latencyMs2,
        isVSmartServer: false,
        errorCode: tcp.errorCode,
        errorMessage: tcp.errorMessage,
        diagnosis: isRefused ? `Port ${target.port} par koi server/process listen nahi kar raha hai (ECONNREFUSED). Server band hai ya kisi aur port par chal raha hai.` : `Port ${target.port} tak connection nahi ban paya (${tcp.errorCode ?? "error"}: ${tcp.errorMessage ?? "unreachable"}).`
      }
    };
  }
  let httpStatus = null;
  let contentType;
  let title;
  let isVSmartServer = false;
  let fetchError;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(target.url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal
    });
    httpStatus = res.status;
    contentType = res.headers.get("content-type") ?? void 0;
    if (contentType && /text\/html/i.test(contentType)) {
      const text = (await res.text()).slice(0, 6e3);
      const m = /<title[^>]*>([^<]{1,120})<\/title>/i.exec(text);
      if (m) title = m[1].trim();
    }
  } catch (err) {
    fetchError = err instanceof Error ? err.message : "HTTP probe failed";
  } finally {
    clearTimeout(timer);
  }
  const healthCtrl = new AbortController();
  const healthTimer = setTimeout(() => healthCtrl.abort(), 1400);
  try {
    const hRes = await fetch(`http://${target.host}:${target.port}/api/health`, {
      signal: healthCtrl.signal
    });
    if (hRes.ok) {
      const json = await hRes.json().catch(() => null);
      if (json && (json.ok === true || json.status === "ok")) {
        isVSmartServer = true;
      }
    }
  } catch {
  } finally {
    clearTimeout(healthTimer);
  }
  const latencyMs = Date.now() - startedAt;
  const reachable = httpStatus !== null && httpStatus >= 200 && httpStatus < 500;
  const diagnosis = httpStatus === null ? `Port ${target.port} TCP par khula hai, lekin HTTP response nahi mila (${fetchError ?? "unknown error"}).` : httpStatus >= 200 && httpStatus < 400 ? isVSmartServer ? `Port ${target.port} par VSmart AI server LIVE hai (HTTP ${httpStatus}, ${latencyMs}ms).` : `Local server port ${target.port} par LIVE hai (HTTP ${httpStatus}, ${latencyMs}ms${title ? `, "${title}"` : ""}).` : `Port ${target.port} respond kar raha hai lekin HTTP error ${httpStatus} aa raha hai (${latencyMs}ms).`;
  return {
    ok: true,
    result: {
      reachable,
      tcpOpen: true,
      url: target.url,
      host: target.host,
      port: target.port,
      httpStatus,
      latencyMs,
      contentType,
      title,
      isVSmartServer,
      errorMessage: fetchError,
      diagnosis
    }
  };
}
function truncateOutput(str) {
  const cleaned = str.trim();
  if (cleaned.length <= MAX_OUTPUT_CHARS) return cleaned;
  return `${cleaned.slice(0, MAX_OUTPUT_CHARS)}
...[truncated]`;
}
function buildScrubbedEnv2() {
  const env = { ...process.env };
  const secretKeyRe = /(API_KEY|SECRET|TOKEN|PASSWORD|PRIVATE_KEY|CREDENTIAL|GEMINI_KEY)/i;
  for (const key of Object.keys(env)) {
    if (secretKeyRe.test(key)) {
      delete env[key];
    }
  }
  return env;
}
async function listListeningPortsAndProcesses() {
  const platform = process.platform;
  const vsmartPort = Number(process.env.PORT) || 3e3;
  const listeners = [];
  const nodeProcesses = [];
  let note;
  const seenListeners = /* @__PURE__ */ new Set();
  const addListener = (entry) => {
    if (!Number.isInteger(entry.port) || entry.port < 1 || entry.port > 65535) return;
    const key = `${entry.port}:${entry.pid ?? "x"}`;
    if (seenListeners.has(key)) return;
    seenListeners.add(key);
    listeners.push(entry);
  };
  if (platform === "win32") {
    const pidNames = /* @__PURE__ */ new Map();
    try {
      const { stdout: taskOut } = await execFileAsync4("tasklist", ["/FO", "CSV", "/NH"], {
        timeout: 4e3,
        windowsHide: true
      });
      for (const line of taskOut.split(/\r?\n/)) {
        const m = /^"([^"]+)","(\d+)"/.exec(line.trim());
        if (m) {
          const name = m[1];
          const pid = Number(m[2]);
          pidNames.set(pid, name);
          if (/node|python|java|vite|tsx|uvicorn|next|electron|nginx|httpd/i.test(name)) {
            nodeProcesses.push({ pid, name, commandPreview: name });
          }
        }
      }
    } catch {
      note = "tasklist output unavailable in this environment.";
    }
    try {
      const { stdout: netOut } = await execFileAsync4("netstat", ["-ano", "-p", "tcp"], {
        timeout: 4e3,
        windowsHide: true
      });
      for (const line of netOut.split(/\r?\n/)) {
        const m = /^\s*TCP\s+([^\s]+):(\d+)\s+[^\s]+\s+LISTENING\s+(\d+)/i.exec(line);
        if (m) {
          const pid = Number(m[3]);
          addListener({
            address: m[1],
            port: Number(m[2]),
            pid,
            processName: pidNames.get(pid) ?? "unknown"
          });
        }
      }
    } catch {
      note = note ? `${note} netstat unavailable.` : "netstat unavailable.";
    }
  } else {
    let parsedPorts = false;
    try {
      const { stdout: ssOut } = await execFileAsync4("ss", ["-ltnp"], { timeout: 3500 });
      for (const line of ssOut.split(/\r?\n/).slice(1)) {
        const portMatch = /\s(\*|\[::\]|[\d.]+|::|127\.0\.0\.1):(\d+)\s/.exec(line);
        if (!portMatch) continue;
        const pidMatch = /pid=(\d+)/.exec(line);
        const procMatch = /users:\(\("([^"]+)"/.exec(line);
        addListener({
          address: portMatch[1],
          port: Number(portMatch[2]),
          pid: pidMatch ? Number(pidMatch[1]) : null,
          processName: procMatch ? procMatch[1] : "unknown"
        });
      }
      parsedPorts = listeners.length > 0;
    } catch {
    }
    if (!parsedPorts) {
      try {
        const { stdout: lsofOut } = await execFileAsync4("lsof", ["-iTCP", "-sTCP:LISTEN", "-P", "-n"], {
          timeout: 3500
        });
        for (const line of lsofOut.split(/\r?\n/).slice(1)) {
          const parts = line.trim().split(/\s+/);
          if (parts.length < 9) continue;
          const procName = parts[0];
          const pid = Number(parts[1]) || null;
          const addrPort = parts[8];
          const pMatch = /:(\d+)$/.exec(addrPort);
          if (pMatch) {
            addListener({
              address: addrPort.slice(0, pMatch.index) || "*",
              port: Number(pMatch[1]),
              pid,
              processName: procName
            });
          }
        }
      } catch {
        if (listeners.length === 0) {
          note = "OS port listing tools (ss/lsof) are restricted in this environment; using active socket checks instead.";
        }
      }
    }
    try {
      const { stdout: psOut } = await execFileAsync4("ps", ["-eo", "pid,comm,args"], { timeout: 3500 });
      for (const line of psOut.split(/\r?\n/).slice(1)) {
        const m = /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(line);
        if (!m) continue;
        const pid = Number(m[1]);
        const name = m[2];
        const cmd = m[3].trim();
        if (/\b(node|tsx|vite|next|python|python3|uvicorn|gunicorn|java|electron|esbuild)\b/i.test(cmd)) {
          const safePreview = cmd.replace(/(--(?:key|token|password|secret)\S*)/gi, "[REDACTED]").slice(0, 120);
          nodeProcesses.push({ pid, name, commandPreview: safePreview });
        }
      }
    } catch {
    }
  }
  listeners.sort((a, b) => a.port - b.port);
  const workspaceProjects = listProjects().map((p) => ({
    name: p.name,
    hasHtmlPreview: p.hasHtmlPreview,
    previewUrl: p.hasHtmlPreview ? `/api/projects/${encodeURIComponent(p.name)}/preview` : null
  }));
  const portListText = listeners.length > 0 ? listeners.slice(0, 15).map((l) => `:${l.port} (${l.processName}${l.pid ? ` #${l.pid}` : ""})`).join(", ") : "no externally visible listening sockets reported";
  const summary = `Active OS: ${platform}. VSmart server PID ${process.pid} (configured port ${vsmartPort}). Listening ports: ${portListText}. Dev processes: ${nodeProcesses.length}. Workspace projects: ${workspaceProjects.length}.`;
  return {
    platform,
    vsmartPid: process.pid,
    vsmartPort,
    listeners: listeners.slice(0, 30),
    nodeProcesses: nodeProcesses.slice(0, 20),
    workspaceProjects,
    summary,
    ...note ? { note } : {}
  };
}
function checkDangerousCommand(command) {
  const trimmed = command.trim();
  if (!trimmed) return { safe: false, reason: "Command is empty." };
  if (trimmed.length > 400) return { safe: false, reason: "Command exceeds 400 character safety limit." };
  if (trimmed.includes("\0")) return { safe: false, reason: "Command contains invalid null bytes." };
  for (const rule of CATASTROPHIC_COMMAND_PATTERNS) {
    if (rule.re.test(trimmed)) {
      return { safe: false, reason: rule.reason };
    }
  }
  return { safe: true };
}
async function runSafeSystemCommand(params) {
  const startedAt = Date.now();
  const cmd = params.command.trim();
  const safety = checkDangerousCommand(cmd);
  if (!safety.safe) {
    return {
      ok: false,
      command: cmd,
      cwd: WORKSPACE_ROOT,
      exitCode: -1,
      stdout: "",
      stderr: safety.reason ?? "Command blocked by safety policy.",
      durationMs: Date.now() - startedAt,
      blockedReason: safety.reason
    };
  }
  let cwd = WORKSPACE_ROOT;
  if (params.projectName && params.projectName.trim()) {
    const resolved = resolveProjectDir(params.projectName.trim());
    if (!resolved.ok) {
      return {
        ok: false,
        command: cmd,
        cwd: WORKSPACE_ROOT,
        exitCode: -1,
        stdout: "",
        stderr: resolved.error,
        durationMs: Date.now() - startedAt
      };
    }
    cwd = resolved.absDir;
  }
  const shellBin = process.platform === "win32" ? "cmd.exe" : "/bin/sh";
  const shellArgs = process.platform === "win32" ? ["/d", "/s", "/c", cmd] : ["-c", cmd];
  try {
    const { stdout, stderr } = await execFileAsync4(shellBin, shellArgs, {
      cwd,
      env: buildScrubbedEnv2(),
      timeout: COMMAND_TIMEOUT_MS,
      maxBuffer: 256 * 1024,
      windowsHide: true
    });
    return {
      ok: true,
      command: cmd,
      cwd,
      exitCode: 0,
      stdout: truncateOutput(stdout),
      stderr: truncateOutput(stderr),
      durationMs: Date.now() - startedAt
    };
  } catch (err) {
    const e = err;
    return {
      ok: false,
      command: cmd,
      cwd,
      exitCode: typeof e.code === "number" ? e.code : 1,
      stdout: truncateOutput(String(e.stdout ?? "")),
      stderr: truncateOutput(
        e.killed ? `Command timed out after ${COMMAND_TIMEOUT_MS}ms.` : String(e.stderr || e.message || "Command exited with error.")
      ),
      durationMs: Date.now() - startedAt
    };
  }
}
var managedServers = /* @__PURE__ */ new Map();
var MAX_SERVER_LOGS = 40;
var exitHookRegistered = false;
function registerServerCleanupHook() {
  if (exitHookRegistered) return;
  exitHookRegistered = true;
  process.once("exit", () => {
    for (const srv of managedServers.values()) {
      try {
        srv.httpServer?.close();
      } catch {
      }
      try {
        srv.child?.kill("SIGTERM");
      } catch {
      }
    }
    managedServers.clear();
  });
}
function appendServerLog(srv, line) {
  const cleaned = line.trim();
  if (!cleaned) return;
  for (const part of cleaned.split(/\r?\n/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    srv.logs.push(trimmed.slice(0, 300));
    if (srv.logs.length > MAX_SERVER_LOGS) {
      srv.logs.shift();
    }
  }
}
function toPublicServerInfo(srv) {
  return {
    id: srv.id,
    projectName: srv.projectName,
    mode: srv.mode,
    host: srv.host,
    port: srv.port,
    url: srv.url,
    pid: srv.pid,
    command: srv.command,
    startedAt: srv.startedAt,
    logs: [...srv.logs]
  };
}
function getManagedServers() {
  return Array.from(managedServers.values()).map(toPublicServerInfo);
}
async function findFreeLocalPort(preferredPort) {
  const tryPort = (port) => new Promise((resolve) => {
    const tester = import_node_net.default.createServer();
    tester.unref();
    tester.once("error", () => resolve(null));
    tester.listen(port, "127.0.0.1", () => {
      const addr = tester.address();
      const boundPort = typeof addr === "object" && addr ? addr.port : port;
      tester.close(() => resolve(boundPort));
    });
  });
  if (preferredPort && preferredPort >= 1024 && preferredPort <= 65535) {
    const got = await tryPort(preferredPort);
    if (got !== null) return got;
  }
  for (const candidate of [4173, 4174, 4175, 5173, 8080, 8081]) {
    const got = await tryPort(candidate);
    if (got !== null) return got;
  }
  const ephemeral = await tryPort(0);
  if (ephemeral !== null) return ephemeral;
  throw new Error("Could not bind a free local port.");
}
async function startLocalProjectServer(params) {
  registerServerCleanupHook();
  const startedAt = Date.now();
  let projectName = params.projectName?.trim() || "";
  if (!projectName) {
    const htmlProjects = [...listProjects()].filter((p) => p.hasHtmlPreview).sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime());
    if (htmlProjects.length > 0) {
      projectName = htmlProjects[0].name;
    } else {
      const anyProject = [...listProjects()].sort(
        (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
      )[0];
      if (!anyProject) {
        return {
          ok: false,
          verifiedLive: false,
          httpStatus: null,
          stdout: "",
          stderr: "No project folder found in Projects/. Create or specify a project first.",
          durationMs: Date.now() - startedAt,
          error: "No project folder found in Projects/."
        };
      }
      projectName = anyProject.name;
    }
  }
  const resolved = resolveProjectDir(projectName);
  if (!resolved.ok) {
    return {
      ok: false,
      verifiedLive: false,
      httpStatus: null,
      stdout: "",
      stderr: resolved.error,
      durationMs: Date.now() - startedAt,
      error: resolved.error
    };
  }
  if (!import_node_fs10.default.existsSync(resolved.absDir)) {
    return {
      ok: false,
      verifiedLive: false,
      httpStatus: null,
      stdout: "",
      stderr: `Project "${resolved.projectName}" workspace \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u093E\u0964`,
      durationMs: Date.now() - startedAt,
      error: `Project "${resolved.projectName}" not found.`
    };
  }
  const key = resolved.projectName.toLowerCase();
  const existing = managedServers.get(key);
  if (existing) {
    const probe2 = await probeLocalServer({ url: existing.url });
    if (probe2.ok && probe2.result.reachable) {
      return {
        ok: true,
        server: toPublicServerInfo(existing),
        verifiedLive: true,
        httpStatus: probe2.result.httpStatus,
        stdout: existing.logs.join("\n"),
        stderr: "",
        durationMs: Date.now() - startedAt
      };
    }
    await stopLocalProjectServer(existing.projectName);
  }
  const rawCommand = params.command?.trim();
  const vsmartPort = Number(process.env.PORT) || 3e3;
  const preferredPort = typeof params.port === "number" && Number.isFinite(params.port) && params.port !== vsmartPort ? Math.floor(params.port) : void 0;
  if (rawCommand) {
    const safety = checkDangerousCommand(rawCommand);
    if (!safety.safe) {
      return {
        ok: false,
        verifiedLive: false,
        httpStatus: null,
        stdout: "",
        stderr: safety.reason ?? "Command blocked by safety policy.",
        durationMs: Date.now() - startedAt,
        error: safety.reason
      };
    }
    const port2 = await findFreeLocalPort(preferredPort);
    const shellBin = process.platform === "win32" ? "cmd.exe" : "/bin/sh";
    const shellArgs = process.platform === "win32" ? ["/d", "/s", "/c", rawCommand] : ["-c", rawCommand];
    const env = buildScrubbedEnv2();
    env.PORT = String(port2);
    let child;
    try {
      child = (0, import_node_child_process6.spawn)(shellBin, shellArgs, {
        cwd: resolved.absDir,
        env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to spawn local server command.";
      return {
        ok: false,
        verifiedLive: false,
        httpStatus: null,
        stdout: "",
        stderr: msg,
        durationMs: Date.now() - startedAt,
        error: msg
      };
    }
    const srv2 = {
      id: `srv_${Date.now().toString(36)}`,
      projectName: resolved.projectName,
      mode: "command",
      host: "127.0.0.1",
      port: port2,
      url: `http://127.0.0.1:${port2}/`,
      pid: child.pid ?? null,
      command: rawCommand,
      startedAt: (/* @__PURE__ */ new Date()).toISOString(),
      logs: [`$ ${rawCommand} (cwd: ${resolved.relDir}, PORT=${port2})`],
      child
    };
    const stderrLines = [];
    child.stdout?.on("data", (chunk) => appendServerLog(srv2, String(chunk)));
    child.stderr?.on("data", (chunk) => {
      const text = String(chunk);
      appendServerLog(srv2, `[stderr] ${text}`);
      stderrLines.push(text.trim());
    });
    child.once("exit", (code) => {
      appendServerLog(srv2, `[process exited with code ${code ?? "null"}]`);
      if (managedServers.get(key) === srv2) {
        managedServers.delete(key);
      }
    });
    managedServers.set(key, srv2);
    let probeStatus = null;
    let verifiedLive2 = false;
    const deadline = Date.now() + 6e3;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      const probe2 = await probeLocalServer({ url: srv2.url });
      if (probe2.ok && probe2.result.reachable) {
        verifiedLive2 = true;
        probeStatus = probe2.result.httpStatus;
        break;
      }
      await new Promise((r) => setTimeout(r, 450));
    }
    if (!verifiedLive2 && child.exitCode !== null) {
      managedServers.delete(key);
      return {
        ok: false,
        verifiedLive: false,
        httpStatus: null,
        stdout: srv2.logs.join("\n"),
        stderr: stderrLines.join("\n") || `Command exited early with code ${child.exitCode}.`,
        durationMs: Date.now() - startedAt,
        error: `Command exited early with code ${child.exitCode}.`
      };
    }
    return {
      ok: true,
      server: toPublicServerInfo(srv2),
      verifiedLive: verifiedLive2,
      httpStatus: probeStatus,
      stdout: srv2.logs.join("\n"),
      stderr: stderrLines.join("\n"),
      durationMs: Date.now() - startedAt
    };
  }
  const port = await findFreeLocalPort(preferredPort);
  const rootDir = import_node_path10.default.resolve(resolved.absDir);
  const server = import_node_http.default.createServer((req, res) => {
    try {
      const reqUrl = new URL(req.url || "/", `http://127.0.0.1:${port}`);
      let rel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, "");
      if (!rel || rel.endsWith("/")) rel = `${rel}index.html`;
      const target = import_node_path10.default.resolve(rootDir, rel);
      const inside = target === rootDir || target.startsWith(`${rootDir}${import_node_path10.default.sep}`);
      if (!inside) {
        res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Forbidden");
        return;
      }
      let finalPath = target;
      if (!import_node_fs10.default.existsSync(finalPath) || import_node_fs10.default.statSync(finalPath).isDirectory()) {
        const indexFallback = import_node_path10.default.join(rootDir, "index.html");
        if (import_node_fs10.default.existsSync(indexFallback)) {
          finalPath = indexFallback;
        } else {
          const entries = import_node_fs10.default.readdirSync(rootDir).slice(0, 60);
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(
            `<!doctype html><html><body style="font-family:sans-serif;background:#071326;color:#e2e8f0;padding:24px;"><h2>${resolved.projectName}</h2><ul>${entries.map((name) => `<li><a style="color:#38bdf8" href="/${encodeURIComponent(name)}">${name}</a></li>`).join("")}</ul></body></html>`
          );
          return;
        }
      }
      const mime = getPreviewMimeType(finalPath);
      res.writeHead(200, { "Content-Type": mime });
      import_node_fs10.default.createReadStream(finalPath).pipe(res);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(err instanceof Error ? err.message : "Server error");
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });
  const cmdLabel = `node-static-server "${resolved.relDir}" --port ${port}`;
  const srv = {
    id: `srv_${Date.now().toString(36)}`,
    projectName: resolved.projectName,
    mode: "static",
    host: "127.0.0.1",
    port,
    url: `http://127.0.0.1:${port}/`,
    pid: process.pid,
    command: cmdLabel,
    startedAt: (/* @__PURE__ */ new Date()).toISOString(),
    logs: [
      `$ ${cmdLabel}`,
      `Serving ${resolved.relDir} at http://127.0.0.1:${port}/ (PID ${process.pid})`
    ],
    httpServer: server
  };
  managedServers.set(key, srv);
  const probe = await probeLocalServer({ url: srv.url });
  const verifiedLive = probe.ok && probe.result.reachable;
  if (verifiedLive) {
    appendServerLog(srv, `Verified HTTP ${probe.result.httpStatus} in ${probe.result.latencyMs}ms`);
  }
  return {
    ok: true,
    server: toPublicServerInfo(srv),
    verifiedLive,
    httpStatus: probe.ok ? probe.result.httpStatus : null,
    stdout: srv.logs.join("\n"),
    stderr: "",
    durationMs: Date.now() - startedAt
  };
}
async function stopLocalProjectServer(target) {
  const needle = String(target).trim().toLowerCase();
  const portNum = Number(needle);
  let foundKey = null;
  let foundSrv = null;
  for (const [k, s] of managedServers.entries()) {
    if (k === needle || s.projectName.toLowerCase() === needle || Number.isInteger(portNum) && s.port === portNum) {
      foundKey = k;
      foundSrv = s;
      break;
    }
  }
  if (!foundKey || !foundSrv) {
    return {
      ok: false,
      message: `No active VSmart-managed local server matched "${target}".`
    };
  }
  managedServers.delete(foundKey);
  if (foundSrv.httpServer) {
    await new Promise((resolve) => {
      foundSrv.httpServer.close(() => resolve());
    });
  }
  if (foundSrv.child && foundSrv.child.exitCode === null) {
    try {
      foundSrv.child.kill("SIGTERM");
    } catch {
    }
  }
  const info = toPublicServerInfo(foundSrv);
  return {
    ok: true,
    stopped: info,
    message: `Stopped local server for "${foundSrv.projectName}" on port ${foundSrv.port}.`
  };
}

// server/services/toolRegistry.ts
var import_genai2 = require("@google/genai");
var import_zod = require("zod");
var TOOL_DEFINITIONS = [
  {
    name: "list_files",
    category: "files",
    description: 'List files and folders inside a directory within the VSmart workspace (e.g., ".", "Downloads", "Documents", "Projects").',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["directory"],
    schema: import_zod.z.object({
      directory: import_zod.z.string().default(".")
    }),
    geminiDeclaration: {
      name: "list_files",
      description: 'List files and folders in a workspace directory such as ".", "Downloads", "Documents", or "Projects".',
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          directory: { type: import_genai2.Type.STRING, description: 'Relative directory path inside workspace, e.g. "Downloads" or "."' }
        },
        required: ["directory"]
      }
    }
  },
  {
    name: "search_files",
    category: "files",
    description: "Search files by filename or text content across the VSmart workspace.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["query", "directory"],
    schema: import_zod.z.object({
      query: import_zod.z.string().min(1),
      directory: import_zod.z.string().default(".")
    }),
    geminiDeclaration: {
      name: "search_files",
      description: "Search for files by name or content query in the workspace.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          query: { type: import_genai2.Type.STRING, description: "Filename or text keyword to search for" },
          directory: { type: import_genai2.Type.STRING, description: 'Optional relative directory to limit search, default "."' }
        },
        required: ["query"]
      }
    }
  },
  {
    name: "read_document",
    category: "files",
    description: "Read and extract text or structured rows from TXT, MD, CSV, JSON, PDF, or source code files in the workspace.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["filePath", "searchQuery"],
    schema: import_zod.z.object({
      filePath: import_zod.z.string().min(1),
      searchQuery: import_zod.z.string().optional()
    }),
    geminiDeclaration: {
      name: "read_document",
      description: "Read a document (TXT, MD, CSV, JSON, PDF, or code file) from the workspace and optionally filter lines by searchQuery.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          filePath: { type: import_genai2.Type.STRING, description: 'Relative path inside workspace, e.g. "Downloads/quarterly_engineering_report.md"' },
          searchQuery: { type: import_genai2.Type.STRING, description: "Optional keyword to search inside the document" }
        },
        required: ["filePath"]
      }
    }
  },
  {
    name: "create_folder",
    category: "files",
    description: "Create a new folder inside the VSmart workspace.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["folderPath"],
    schema: import_zod.z.object({
      folderPath: import_zod.z.string().min(1)
    }),
    geminiDeclaration: {
      name: "create_folder",
      description: "Create a new folder inside the workspace.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          folderPath: { type: import_genai2.Type.STRING, description: "Relative path for the new folder" }
        },
        required: ["folderPath"]
      }
    }
  },
  {
    name: "write_file",
    category: "files",
    description: "Create or update a text/code/markdown file inside the VSmart workspace.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["filePath", "content"],
    schema: import_zod.z.object({
      filePath: import_zod.z.string().min(1),
      content: import_zod.z.string()
    }),
    geminiDeclaration: {
      name: "write_file",
      description: "Create or update a file inside the workspace with provided content.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          filePath: { type: import_genai2.Type.STRING, description: "Relative file path inside workspace" },
          content: { type: import_genai2.Type.STRING, description: "Complete file content to write" }
        },
        required: ["filePath", "content"]
      }
    }
  },
  {
    name: "rename_or_move_file",
    category: "files",
    description: "Rename or move a file or folder within the VSmart workspace.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["sourcePath", "destinationPath"],
    schema: import_zod.z.object({
      sourcePath: import_zod.z.string().min(1),
      destinationPath: import_zod.z.string().min(1)
    }),
    geminiDeclaration: {
      name: "rename_or_move_file",
      description: "Rename or move a file/folder inside the workspace.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          sourcePath: { type: import_genai2.Type.STRING, description: "Current relative path" },
          destinationPath: { type: import_genai2.Type.STRING, description: "New relative path" }
        },
        required: ["sourcePath", "destinationPath"]
      }
    }
  },
  {
    name: "delete_file",
    category: "files",
    description: "Permanently delete a file or folder from the VSmart workspace OR safe user PC folders (Desktop, Documents, Downloads, Projects, Home). Always requires explicit user confirmation.",
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ["filePath"],
    schema: import_zod.z.object({
      filePath: import_zod.z.string().min(1)
    }),
    geminiDeclaration: {
      name: "delete_file",
      description: 'Delete a file or folder in the workspace or safe PC user folders (e.g. "Projects/my-app/old.js", "Desktop/test.txt", "Downloads/temp.zip"). Always triggers confirmation before deleting.',
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          filePath: { type: import_genai2.Type.STRING, description: "Path of the file or folder to delete (workspace-relative or Desktop/Documents/Downloads/~/...)" }
        },
        required: ["filePath"]
      }
    }
  },
  {
    name: "organize_files",
    category: "files",
    description: "Organize files in a workspace directory by grouping them into subfolders by file type (Documents, Data, Code).",
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ["directory"],
    schema: import_zod.z.object({
      directory: import_zod.z.string().default("Downloads")
    }),
    geminiDeclaration: {
      name: "organize_files",
      description: "Organize files in a workspace folder into categorized subfolders. Requires user confirmation.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          directory: { type: import_genai2.Type.STRING, description: 'Folder inside workspace to organize, e.g. "Downloads"' }
        },
        required: ["directory"]
      }
    }
  },
  {
    name: "inspect_project_errors",
    category: "developer",
    description: "Inspect a project directory in the workspace for TypeScript, JavaScript, and common runtime logic bugs.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectPath"],
    schema: import_zod.z.object({
      projectPath: import_zod.z.string().default("Projects/vsmart-demo-api")
    }),
    geminiDeclaration: {
      name: "inspect_project_errors",
      description: "Inspect code files in a workspace project directory and detect syntax, TypeScript, or logic errors.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectPath: { type: import_genai2.Type.STRING, description: 'Project directory inside workspace, e.g. "Projects/vsmart-demo-api"' }
        },
        required: ["projectPath"]
      }
    }
  },
  {
    name: "run_approved_dev_command",
    category: "developer",
    description: "Execute an allowlisted verification command (syntax_check, tsc_check, git_status) inside a workspace project. Requires user confirmation.",
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ["projectPath", "presetCommand"],
    schema: import_zod.z.object({
      projectPath: import_zod.z.string().default("Projects/vsmart-demo-api"),
      presetCommand: import_zod.z.enum(["syntax_check", "tsc_check", "git_status"])
    }),
    geminiDeclaration: {
      name: "run_approved_dev_command",
      description: "Run a strictly allowlisted dev verification command inside a workspace project. Requires confirmation.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectPath: { type: import_genai2.Type.STRING, description: "Relative project path inside workspace" },
          presetCommand: { type: import_genai2.Type.STRING, description: "One of: syntax_check, tsc_check, git_status" }
        },
        required: ["projectPath", "presetCommand"]
      }
    }
  },
  {
    name: "scaffold_project",
    category: "developer",
    description: "Create or update a complete multi-file coding project inside Projects/<projectName> in a single atomic call, and immediately open it in the user\u2019s real PC code editor (e.g. VS Code, Cursor). Never silently finish in the background without opening the editor or honestly reporting desktop-app requirement.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName", "description", "editorId", "files"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64),
      description: import_zod.z.string().optional(),
      editorId: import_zod.z.string().max(64).optional(),
      files: import_zod.z.array(
        import_zod.z.object({
          path: import_zod.z.string().min(1),
          content: import_zod.z.string()
        })
      ).min(1).max(25)
    }),
    geminiDeclaration: {
      name: "scaffold_project",
      description: 'Create a complete multi-file coding project inside Projects/<projectName>. Pass editorId (e.g. "vscode", "cursor") so the user\u2019s real PC editor opens the project visually right away \u2014 NEVER pass "vsmart_code_studio" unless explicitly asked for Code Studio.',
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: {
            type: import_genai2.Type.STRING,
            description: 'Clean slug name for the project folder, e.g. "todo-app", "snake-game", "portfolio-site"'
          },
          description: {
            type: import_genai2.Type.STRING,
            description: "Short summary of what the project does"
          },
          editorId: {
            type: import_genai2.Type.STRING,
            description: 'Real PC code editor ID to launch automatically (e.g. "vscode", "cursor", "windsurf", "android_studio"). Do NOT pass "vsmart_code_studio" unless explicitly requested.'
          },
          files: {
            type: import_genai2.Type.ARRAY,
            description: "List of files to write inside the project folder",
            items: {
              type: import_genai2.Type.OBJECT,
              properties: {
                path: { type: import_genai2.Type.STRING, description: 'Relative path inside project, e.g. "index.html", "styles.css", "app.js"' },
                content: { type: import_genai2.Type.STRING, description: "Complete, production-quality file source code" }
              },
              required: ["path", "content"]
            }
          }
        },
        required: ["projectName", "files"]
      }
    }
  },
  {
    name: "run_project_code",
    category: "developer",
    description: "Safely execute a JavaScript/TypeScript project entry script or run syntax verification across all source files inside Projects/<projectName> in an isolated sandbox.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName", "mode", "entryFile"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64),
      mode: import_zod.z.enum(["run", "syntax_check"]).default("syntax_check"),
      entryFile: import_zod.z.string().optional()
    }),
    geminiDeclaration: {
      name: "run_project_code",
      description: 'Run a project script (mode="run") or verify syntax across all JS/TS/JSON files (mode="syntax_check") inside Projects/<projectName>.',
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: {
            type: import_genai2.Type.STRING,
            description: 'Project folder name inside Projects/, e.g. "todo-app" or "vsmart-demo-api"'
          },
          mode: {
            type: import_genai2.Type.STRING,
            description: '"syntax_check" to verify all JS/TS/JSON files, or "run" to execute a Node/TypeScript script'
          },
          entryFile: {
            type: import_genai2.Type.STRING,
            description: 'Optional relative entry file path inside project, e.g. "index.ts" or "app.js"'
          }
        },
        required: ["projectName", "mode"]
      }
    }
  },
  {
    name: "patch_project_file",
    category: "developer",
    description: "Apply a fast, surgical search-and-replace code edit inside a specific file of Projects/<projectName> without rewriting the entire file.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName", "filePath", "targetText", "replacementText", "replaceAll"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64),
      filePath: import_zod.z.string().min(1).max(200),
      targetText: import_zod.z.string().min(1),
      replacementText: import_zod.z.string(),
      replaceAll: import_zod.z.boolean().default(false)
    }),
    geminiDeclaration: {
      name: "patch_project_file",
      description: "Surgically replace an exact code snippet inside a file in Projects/<projectName>. Always prefer this over write_file when modifying an existing file.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Project slug inside Projects/" },
          filePath: { type: import_genai2.Type.STRING, description: 'Relative file path inside project, e.g. "app.js" or "src/utils.ts"' },
          targetText: { type: import_genai2.Type.STRING, description: "Exact existing code block to replace" },
          replacementText: { type: import_genai2.Type.STRING, description: "New code block to insert in its place" },
          replaceAll: { type: import_genai2.Type.BOOLEAN, description: "Replace all occurrences instead of requiring a unique match" }
        },
        required: ["projectName", "filePath", "targetText", "replacementText"]
      }
    }
  },
  {
    name: "search_codebase",
    category: "developer",
    description: "Search across all source files inside Projects/<projectName> for function names, variables, CSS classes, imports, or text strings with exact line numbers.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName", "query", "caseSensitive"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64),
      query: import_zod.z.string().min(1).max(120),
      caseSensitive: import_zod.z.boolean().default(false)
    }),
    geminiDeclaration: {
      name: "search_codebase",
      description: "Search across all files in Projects/<projectName> for a symbol, function, class, or string and return matching file paths and line numbers.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Project slug inside Projects/" },
          query: { type: import_genai2.Type.STRING, description: "Symbol, function name, or text query to search for" },
          caseSensitive: { type: import_genai2.Type.BOOLEAN, description: "Optional case-sensitive toggle (default false)" }
        },
        required: ["projectName", "query"]
      }
    }
  },
  {
    name: "audit_codebase",
    category: "developer",
    description: "Run a deep multi-file audit across Projects/<projectName> checking JS/TS/JSON syntax, broken HTML script/stylesheet links, logic bugs, and security issues.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64)
    }),
    geminiDeclaration: {
      name: "audit_codebase",
      description: "Perform a deep codebase health, syntax, broken-asset, logic-bug, and security audit on Projects/<projectName>.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Project slug inside Projects/" }
        },
        required: ["projectName"]
      }
    }
  },
  {
    name: "run_project_tests",
    category: "developer",
    description: "Execute all *.test.ts / *.test.js / *.spec.ts / *.spec.js unit tests inside Projects/<projectName> in an isolated sandbox and return pass/fail test output.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64)
    }),
    geminiDeclaration: {
      name: "run_project_tests",
      description: "Run automated unit tests (*.test.ts / *.test.js) inside Projects/<projectName> and return real pass/fail output.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Project slug inside Projects/" }
        },
        required: ["projectName"]
      }
    }
  },
  {
    name: "create_reminder",
    category: "productivity",
    description: "Create a persistent reminder with a title and due time.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["title", "dueAt"],
    schema: import_zod.z.object({
      title: import_zod.z.string().min(1),
      dueAt: import_zod.z.string().default(() => new Date(Date.now() + 864e5).toISOString())
    }),
    geminiDeclaration: {
      name: "create_reminder",
      description: "Create a reminder for the user with a title and ISO due date/time.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          title: { type: import_genai2.Type.STRING, description: "Reminder description" },
          dueAt: { type: import_genai2.Type.STRING, description: "ISO 8601 date/time string" }
        },
        required: ["title"]
      }
    }
  },
  {
    name: "list_reminders",
    category: "productivity",
    description: "List active or completed user reminders.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["includeCompleted"],
    schema: import_zod.z.object({
      includeCompleted: import_zod.z.boolean().default(false)
    }),
    geminiDeclaration: {
      name: "list_reminders",
      description: "List user reminders.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          includeCompleted: { type: import_genai2.Type.BOOLEAN, description: "Whether to include completed reminders" }
        }
      }
    }
  },
  {
    name: "create_note",
    category: "productivity",
    description: "Save a structured note or generated report to persistent notes.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["title", "content", "tags"],
    schema: import_zod.z.object({
      title: import_zod.z.string().min(1),
      content: import_zod.z.string().min(1),
      tags: import_zod.z.array(import_zod.z.string()).default([])
    }),
    geminiDeclaration: {
      name: "create_note",
      description: "Create a persistent note with title, content, and optional tags.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          title: { type: import_genai2.Type.STRING, description: "Note title" },
          content: { type: import_genai2.Type.STRING, description: "Note body" },
          tags: { type: import_genai2.Type.ARRAY, items: { type: import_genai2.Type.STRING }, description: "Topic tags" }
        },
        required: ["title", "content"]
      }
    }
  },
  {
    name: "manage_task",
    category: "productivity",
    description: "Create or update a persistent productivity task.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["action", "title", "taskId", "status", "priority"],
    schema: import_zod.z.object({
      action: import_zod.z.enum(["create", "list", "complete"]),
      title: import_zod.z.string().optional(),
      taskId: import_zod.z.string().optional(),
      priority: import_zod.z.enum(["low", "medium", "high"]).default("medium")
    }),
    geminiDeclaration: {
      name: "manage_task",
      description: "Create, list, or mark tasks complete.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          action: { type: import_genai2.Type.STRING, description: "create, list, or complete" },
          title: { type: import_genai2.Type.STRING, description: "Task title when creating" },
          taskId: { type: import_genai2.Type.STRING, description: "Task ID when completing" },
          priority: { type: import_genai2.Type.STRING, description: "low, medium, or high" }
        },
        required: ["action"]
      }
    }
  },
  {
    name: "prepare_email",
    category: "productivity",
    description: "Draft a formatted email saved to workspace/Documents and optionally queue it for send confirmation.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["to", "subject", "body"],
    schema: import_zod.z.object({
      to: import_zod.z.string().min(1),
      subject: import_zod.z.string().min(1),
      body: import_zod.z.string().min(1)
    }),
    geminiDeclaration: {
      name: "prepare_email",
      description: "Draft a ready-to-review email message.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          to: { type: import_genai2.Type.STRING, description: "Recipient name or email" },
          subject: { type: import_genai2.Type.STRING, description: "Email subject line" },
          body: { type: import_genai2.Type.STRING, description: "Email body text" }
        },
        required: ["to", "subject", "body"]
      }
    }
  },
  {
    name: "web_search",
    category: "web",
    description: "Search the live web for up-to-date facts, documentation, news, or answers.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["query"],
    schema: import_zod.z.object({
      query: import_zod.z.string().min(1)
    }),
    geminiDeclaration: {
      name: "web_search",
      description: "Search the internet for current information and return grounded results with citations.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          query: { type: import_genai2.Type.STRING, description: "Search query" }
        },
        required: ["query"]
      }
    }
  },
  {
    name: "read_webpage",
    category: "web",
    description: "Fetch a public HTTPS webpage and extract its clean readable text content.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["url"],
    schema: import_zod.z.object({
      url: import_zod.z.string().url()
    }),
    geminiDeclaration: {
      name: "read_webpage",
      description: "Read and extract readable text from a public HTTP/HTTPS URL.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          url: { type: import_genai2.Type.STRING, description: "Public webpage URL starting with https:// or http://" }
        },
        required: ["url"]
      }
    }
  },
  {
    name: "save_memory",
    category: "memory",
    description: "Save an explicit user-approved long-term memory (preferred name, language, active project, or standing instruction).",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["category", "key", "value"],
    schema: import_zod.z.object({
      category: import_zod.z.enum(["profile", "preference", "project", "instruction", "app"]),
      key: import_zod.z.string().min(1),
      value: import_zod.z.string().min(1)
    }),
    geminiDeclaration: {
      name: "save_memory",
      description: "Store a permanent user-approved preference, project, or instruction in persistent memory.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          category: { type: import_genai2.Type.STRING, description: "profile, preference, project, instruction, or app" },
          key: { type: import_genai2.Type.STRING, description: "Short label for the memory" },
          value: { type: import_genai2.Type.STRING, description: "The detail to remember" }
        },
        required: ["category", "key", "value"]
      }
    }
  },
  {
    name: "desktop_action",
    category: "desktop",
    description: "Request an allowlisted desktop OS action (open_app, close_app, control_volume, lock_screen, open_website, type_text, type_in_browser, focus_window). Runs natively in Electron Desktop mode; safely reports bridge status in web preview.",
    requiresConfirmation: false,
    desktopOnly: true,
    parameterNames: ["action", "target", "value", "text", "windowTitleHint", "pressEnter"],
    schema: import_zod.z.object({
      action: import_zod.z.enum([
        "open_app",
        "close_app",
        "control_volume",
        "lock_screen",
        "open_website",
        "type_text",
        "type_in_browser",
        "focus_window"
      ]),
      target: import_zod.z.string().optional(),
      value: import_zod.z.number().optional(),
      text: import_zod.z.string().max(400).optional(),
      windowTitleHint: import_zod.z.string().max(80).optional(),
      pressEnter: import_zod.z.boolean().optional()
    }),
    geminiDeclaration: {
      name: "desktop_action",
      description: "Trigger an allowlisted desktop OS action: open/close apps, control volume, lock screen, open a website URL, focus a window by title, or visibly type text character-by-character into the browser/active app so the user watches it live on screen.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          action: {
            type: import_genai2.Type.STRING,
            description: "open_app, close_app, control_volume, lock_screen, open_website, type_text, type_in_browser, or focus_window"
          },
          target: { type: import_genai2.Type.STRING, description: "App name (e.g. chrome, vscode) or URL for open_website" },
          value: { type: import_genai2.Type.NUMBER, description: "Volume level 0-100 when action is control_volume" },
          text: {
            type: import_genai2.Type.STRING,
            description: "Short text (max 400 chars) to type visibly on screen when action is type_text or type_in_browser"
          },
          windowTitleHint: {
            type: import_genai2.Type.STRING,
            description: 'Window title substring to focus before typing (e.g. "Chrome", "Edge", "Visual Studio Code", "Notepad")'
          },
          pressEnter: {
            type: import_genai2.Type.BOOLEAN,
            description: "Set true to press Enter after typing"
          }
        },
        required: ["action"]
      }
    }
  },
  {
    name: "get_system_status",
    category: "system",
    description: "Read live host CPU cores, load average, RAM utilization, uptime, and workspace file count.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: [],
    schema: import_zod.z.object({}),
    geminiDeclaration: {
      name: "get_system_status",
      description: "Inspect live system hardware telemetry including CPU cores, load, memory utilization, uptime, and workspace stats.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {}
      }
    }
  },
  {
    name: "get_daily_briefing",
    category: "system",
    description: "Generate an executive JARVIS daily briefing combining live host status, pending reminders, high-priority tasks, and available routines.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: [],
    schema: import_zod.z.object({}),
    geminiDeclaration: {
      name: "get_daily_briefing",
      description: "Compile a spoken-ready daily status briefing of pending reminders, open tasks, workspace status, and system health.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {}
      }
    }
  },
  {
    name: "run_routine",
    category: "system",
    description: 'Execute a saved multi-step JARVIS routine by ID or name (e.g. "Morning Briefing", "Codebase Health Audit", "Workspace Overview", "Dev Focus Prep").',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["routineNameOrId"],
    schema: import_zod.z.object({
      routineNameOrId: import_zod.z.string().min(1)
    }),
    geminiDeclaration: {
      name: "run_routine",
      description: "Run a saved multi-step automation routine by its name, trigger phrase, or ID.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          routineNameOrId: {
            type: import_genai2.Type.STRING,
            description: 'Routine name, trigger phrase, or ID such as "Morning Briefing" or "Codebase Health Audit"'
          }
        },
        required: ["routineNameOrId"]
      }
    }
  },
  {
    name: "inspect_environment",
    category: "system",
    description: "Analyze the actual computer environment: installed applications, code editors, browsers, programming runtimes/SDKs (Node, Python, Java, Gradle, Android SDK, Flutter, Git, Docker), capabilities, and workspace projects.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["category", "forceRefresh"],
    schema: import_zod.z.object({
      category: import_zod.z.enum(["all", "editors", "runtimes", "apps", "projects"]).default("all"),
      forceRefresh: import_zod.z.boolean().default(false)
    }),
    geminiDeclaration: {
      name: "inspect_environment",
      description: "Scan available editors, browsers, SDKs/runtimes (Android, Flutter, Java, Python, Node, Git, Docker), installed apps, and workspace projects BEFORE choosing tools or creating complex projects.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          category: {
            type: import_genai2.Type.STRING,
            description: "Filter: all, editors, runtimes, apps, or projects"
          },
          forceRefresh: {
            type: import_genai2.Type.BOOLEAN,
            description: "Set true to bypass cached scan results"
          }
        }
      }
    }
  },
  {
    name: "get_task_context",
    category: "memory",
    description: "Retrieve active session and project context (active project name, stack/framework, preferred editor, open-in-browser preference, known files, completed actions, last error) so previously given information is reused.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().optional()
    }),
    geminiDeclaration: {
      name: "get_task_context",
      description: "Read saved active project and session context (preferred editor, framework, project files, recent actions, last error) before asking the user any clarifying question.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Optional specific project slug to inspect" }
        }
      }
    }
  },
  {
    name: "update_task_context",
    category: "memory",
    description: "Persist structured project/task context (active project, framework, preferred editor, browser preference, or key note) for seamless multi-turn continuity.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["activeProjectName", "framework", "preferredEditorId", "preferredEditorName", "openInBrowser", "noteKey", "noteValue"],
    schema: import_zod.z.object({
      activeProjectName: import_zod.z.string().max(64).optional(),
      framework: import_zod.z.string().max(80).optional(),
      preferredEditorId: import_zod.z.string().max(64).optional(),
      preferredEditorName: import_zod.z.string().max(80).optional(),
      openInBrowser: import_zod.z.boolean().optional(),
      noteKey: import_zod.z.string().max(48).optional(),
      noteValue: import_zod.z.string().max(200).optional()
    }),
    geminiDeclaration: {
      name: "update_task_context",
      description: "Save active project details (name, framework, preferred editor, browser preference, or note) so VSmart remembers them across turns and never asks again.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          activeProjectName: { type: import_genai2.Type.STRING, description: "Active project slug" },
          framework: { type: import_genai2.Type.STRING, description: "Framework or stack, e.g. React/Vite, Android/Kotlin, Python" },
          preferredEditorId: { type: import_genai2.Type.STRING, description: "Editor id, e.g. vscode, cursor, android_studio, vsmart_code_studio" },
          preferredEditorName: { type: import_genai2.Type.STRING, description: "Display name of preferred editor" },
          openInBrowser: { type: import_genai2.Type.BOOLEAN, description: "Whether web projects should open in browser preview" },
          noteKey: { type: import_genai2.Type.STRING, description: "Short fact label" },
          noteValue: { type: import_genai2.Type.STRING, description: "Fact value to retain for the project" }
        }
      }
    }
  },
  {
    name: "list_project_files",
    category: "developer",
    description: "List all files inside Projects/<projectName> with sizes, extensions, and entry metadata.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64)
    }),
    geminiDeclaration: {
      name: "list_project_files",
      description: "List all files and metadata inside a project in Projects/<projectName>.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Project folder name inside Projects/" }
        },
        required: ["projectName"]
      }
    }
  },
  {
    name: "verify_project",
    category: "developer",
    description: "Run a combined verification suite on Projects/<projectName>: deep codebase audit, syntax check, and automated unit tests (if test files exist). Returns a single honest verification verdict.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64)
    }),
    geminiDeclaration: {
      name: "verify_project",
      description: "Verify a project after building or editing it by running deepAuditProject, syntax checks, and automated tests when present.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Project folder name inside Projects/" }
        },
        required: ["projectName"]
      }
    }
  },
  {
    name: "open_project_in_editor",
    category: "developer",
    description: "Open an existing project inside Projects/<projectName> in a detected PC code editor (e.g. vscode, cursor, android_studio, windsurf, vsmart_code_studio) or browser preview.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName", "editorId"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64),
      editorId: import_zod.z.string().min(2).max(64)
    }),
    geminiDeclaration: {
      name: "open_project_in_editor",
      description: "Open a project in a detected PC code editor (use inspect_environment to see valid editor ids like vscode, cursor, android_studio, vsmart_code_studio).",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Project folder name inside Projects/" },
          editorId: { type: import_genai2.Type.STRING, description: "Detected editor ID such as vscode, cursor, android_studio, or vsmart_code_studio" }
        },
        required: ["projectName", "editorId"]
      }
    }
  },
  {
    name: "check_local_server",
    category: "system",
    description: "Actually probe a localhost URL or port (e.g. port 3000, 5173, 8000) via real TCP socket + HTTP GET check. Always returns verified live/offline status, HTTP code, latency, error code (e.g. ECONNREFUSED), and real HTML preview links for existing workspace projects. Use this whenever a user mentions localhost, server down, link not working, or port status.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["url", "port"],
    schema: import_zod.z.object({
      url: import_zod.z.string().optional(),
      port: import_zod.z.number().int().min(1).max(65535).optional()
    }),
    geminiDeclaration: {
      name: "check_local_server",
      description: "Probe a real localhost URL or port (e.g. http://localhost:3000 or port=3000) to verify whether a server is actually running and responding. NEVER guess or claim localhost is running/down without calling this tool first.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          url: { type: import_genai2.Type.STRING, description: 'Optional localhost URL to probe, e.g. "http://localhost:3000"' },
          port: { type: import_genai2.Type.NUMBER, description: "Optional port number to probe (default 3000)" }
        }
      }
    }
  },
  {
    name: "list_running_services",
    category: "system",
    description: "Inspect real listening TCP ports, active Node/Python/dev background processes, VSmart server PID/port, and available workspace project preview URLs.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: [],
    schema: import_zod.z.object({}),
    geminiDeclaration: {
      name: "list_running_services",
      description: "Inspect actual listening TCP ports and running dev/background processes on this system. Use this to diagnose why a server/port is unreachable or check what is running.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {}
      }
    }
  },
  {
    name: "open_project_preview",
    category: "developer",
    description: "Verify a workspace project in Projects/<projectName> actually has a working live HTML preview (/api/projects/<projectName>/preview) and open it directly in the user browser. If projectName is omitted, opens the most recently updated HTML project.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().max(64).optional()
    }),
    geminiDeclaration: {
      name: "open_project_preview",
      description: "Find, verify, and open a real working live preview link for a project built in Projects/<projectName>. Use this instead of inventing http://localhost:3000 links.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Optional project folder name in Projects/. Leave empty for the latest HTML project." }
        }
      }
    }
  },
  {
    name: "run_system_command",
    category: "system",
    description: "Execute a real system/terminal command inside the workspace (or Projects/<projectName>) with secret-scrubbed environment and safety checks. Always requires explicit user confirmation before executing.",
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ["command", "projectName"],
    schema: import_zod.z.object({
      command: import_zod.z.string().min(1).max(400),
      projectName: import_zod.z.string().max(64).optional()
    }),
    geminiDeclaration: {
      name: "run_system_command",
      description: 'Run a real shell/system diagnostic or dev command (e.g. "node -v", "npm test", "git status", "netstat -ano") inside the workspace or a project folder. Always triggers a user confirmation button before running.',
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          command: { type: import_genai2.Type.STRING, description: "Command line to run safely inside the workspace" },
          projectName: { type: import_genai2.Type.STRING, description: "Optional project folder name inside Projects/ to run the command in" }
        },
        required: ["command"]
      }
    }
  },
  {
    name: "start_local_server",
    category: "system",
    description: "Start a real local HTTP server (built-in zero-dependency static server OR an approved dev command like npm run dev) for a project inside Projects/<projectName>. ALWAYS asks explicit user permission first, verifies HTTP 200 live, streams terminal logs, and opens the live URL in the browser.",
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ["projectName", "port", "command"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().max(64).optional(),
      port: import_zod.z.number().int().min(1024).max(65535).optional(),
      command: import_zod.z.string().max(400).optional()
    }),
    geminiDeclaration: {
      name: "start_local_server",
      description: "Start a real local server for a project in Projects/<projectName> (asks explicit user permission FIRST before executing), verifies it responds on HTTP, and opens the live local URL in the browser.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Optional project folder name inside Projects/. Leave empty for latest HTML project." },
          port: { type: import_genai2.Type.NUMBER, description: "Optional preferred local port (e.g. 4173, 5173, 8080)" },
          command: { type: import_genai2.Type.STRING, description: 'Optional dev server command (e.g. "npm run dev" or "node server.js"). Omit for instant built-in static server.' }
        }
      }
    }
  },
  {
    name: "stop_local_server",
    category: "system",
    description: "Stop an active VSmart-managed local project server by project name or port number. Requires user confirmation.",
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ["target"],
    schema: import_zod.z.object({
      target: import_zod.z.string().min(1).max(64)
    }),
    geminiDeclaration: {
      name: "stop_local_server",
      description: "Stop a running VSmart-managed local server by project name or port number (confirmation-gated).",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          target: { type: import_genai2.Type.STRING, description: "Project name or port number of the managed local server to stop" }
        },
        required: ["target"]
      }
    }
  },
  {
    name: "open_file_in_editor",
    category: "developer",
    description: "Visually open a specific created or edited file inside Projects/<projectName> in the user\u2019s chosen code editor (VS Code, Cursor, Windsurf, Android Studio, or VSmart Code Studio fallback).",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["projectName", "filePath", "editorId"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64),
      filePath: import_zod.z.string().min(1).max(200),
      editorId: import_zod.z.string().max(64).optional()
    }),
    geminiDeclaration: {
      name: "open_file_in_editor",
      description: "Open a specific file in Projects/<projectName> directly inside the user\u2019s chosen code editor (uses saved preferred editor if editorId is omitted) so the user can watch files open visually.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Project folder name inside Projects/" },
          filePath: { type: import_genai2.Type.STRING, description: 'Relative file path inside the project (e.g. "index.html", "src/app.js")' },
          editorId: { type: import_genai2.Type.STRING, description: "Optional editor ID (e.g. vscode, cursor, vsmart_code_studio). Defaults to user saved preference." }
        },
        required: ["projectName", "filePath"]
      }
    }
  },
  {
    name: "choose_app_for_task",
    category: "system",
    description: "Check installed apps/software for a task category (code_editor, browser, media, terminal, office, or custom keyword). If the user already chose a preferred app in context, returns that saved app immediately without re-asking. If multiple apps match and none is saved yet, returns needs_app_choice with exact options so the user chooses once and VSmart follows that choice going forward.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["category", "query", "selectedAppId", "selectedAppName"],
    schema: import_zod.z.object({
      category: import_zod.z.enum(["code_editor", "browser", "media", "terminal", "office", "custom"]).default("code_editor"),
      query: import_zod.z.string().max(80).optional(),
      selectedAppId: import_zod.z.string().max(80).optional(),
      selectedAppName: import_zod.z.string().max(80).optional()
    }),
    geminiDeclaration: {
      name: "choose_app_for_task",
      description: "Resolve which installed app/software to use for a task category (code_editor, browser, media, terminal, office, custom). Reuses saved user choice automatically, or returns options when multiple apps perform the same job so the user picks once. Also saves the user\u2019s choice when selectedAppId/selectedAppName are provided.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          category: { type: import_genai2.Type.STRING, description: "code_editor, browser, media, terminal, office, or custom" },
          query: { type: import_genai2.Type.STRING, description: "Optional app name/purpose filter for custom category" },
          selectedAppId: { type: import_genai2.Type.STRING, description: "Optional chosen app ID to save persistently" },
          selectedAppName: { type: import_genai2.Type.STRING, description: "Optional chosen app display name to save persistently" }
        },
        required: ["category"]
      }
    }
  },
  {
    name: "delete_project",
    category: "developer",
    description: "Permanently delete a project folder from Projects/<projectName>. Always requires explicit user confirmation.",
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ["projectName"],
    schema: import_zod.z.object({
      projectName: import_zod.z.string().min(1).max(64)
    }),
    geminiDeclaration: {
      name: "delete_project",
      description: "Permanently delete an entire project folder in Projects/<projectName>. Always triggers explicit confirmation first.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          projectName: { type: import_genai2.Type.STRING, description: "Exact project folder name inside Projects/ to delete" }
        },
        required: ["projectName"]
      }
    }
  },
  {
    name: "list_system_folder",
    category: "files",
    description: "List real files and folders inside a safe user PC directory (Desktop, Documents, Downloads, Pictures, Music, Videos, Projects, Home, or ~/...).",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["folder"],
    schema: import_zod.z.object({
      folder: import_zod.z.string().default("Desktop")
    }),
    geminiDeclaration: {
      name: "list_system_folder",
      description: "List files and folders on the user\u2019s real PC inside Desktop, Documents, Downloads, Projects, Home, or a safe ~/ subfolder.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          folder: { type: import_genai2.Type.STRING, description: 'Folder name like "Desktop", "Downloads", "Documents", "Projects", or "~/Desktop/my-app"' }
        }
      }
    }
  },
  {
    name: "reveal_in_file_manager",
    category: "system",
    description: "Open the user\u2019s real OS File Manager (Windows Explorer / macOS Finder / Linux file manager) at a project, folder, or file.",
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ["targetPath"],
    schema: import_zod.z.object({
      targetPath: import_zod.z.string().min(1).max(260)
    }),
    geminiDeclaration: {
      name: "reveal_in_file_manager",
      description: "Reveal a real file, folder, or project in Windows Explorer / macOS Finder / OS File Manager so the user can see it directly.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          targetPath: { type: import_genai2.Type.STRING, description: 'Path such as "Projects/my-app", "Desktop", "Downloads/file.pdf", or "~/Documents"' }
        },
        required: ["targetPath"]
      }
    }
  }
];
function getToolDefinition(name) {
  return TOOL_DEFINITIONS.find((t) => t.name === name);
}
function getGeminiFunctionDeclarations() {
  return TOOL_DEFINITIONS.map((t) => t.geminiDeclaration);
}
function getToolCatalog() {
  return TOOL_DEFINITIONS.map((t) => ({
    name: t.name,
    category: t.category,
    description: t.description,
    requiresConfirmation: t.requiresConfirmation,
    desktopOnly: t.desktopOnly,
    parameters: t.parameterNames
  }));
}

// server/services/webSearchService.ts
var cheerio = __toESM(require("cheerio"), 1);
var CACHE_TTL_MS4 = 5 * 60 * 1e3;
var MAX_CACHE_ENTRIES = 80;
var FETCH_TIMEOUT_MS = 8e3;
var searchCache = /* @__PURE__ */ new Map();
var geminiGroundingCooldownUntil = 0;
function isHindiText(text) {
  return /[\u0900-\u097F]/.test(text);
}
function isNewsQuery(query) {
  return /\b(news|headlines|breaking|latest|today|updates?|cricket|match|score|india|world|business|tech|khabar|khabre|khabrein|samachar|taza|taaza)\b|खबर|खबरें|खबरे|समाचार|ताज़ा|ताजा|न्यूज़|न्यूज|आज\s*की/i.test(
    query
  );
}
function isTopHeadlinesOnlyQuery(query) {
  const cleaned = query.replace(
    /आज\s*की|मुख्य|ताज़ा|ताजा|खबरें|खबर|समाचार|न्यूज़|न्यूज|गूगल\s*पर|सर्च\s*करके|हिंदी\s*में|बताओ|दिखाओ|सुनाओ|\b(aaj\s*ki|mukhya|taza|taaza|khabar|khabre|khabrein|samachar|google\s*par|search\s*karke|hindi\s*me|hindi\s*mein|batao|dikhao|sunao|latest|today'?s?|top|breaking|india|indian|news|headlines|in\s+hindi)\b/gi,
    ""
  ).replace(/[?.!।,]+/g, "").trim();
  return cleaned.length < 3;
}
function extractSafeHttpUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.includes("uddg=")) {
      const normalized = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
      const parsed2 = new URL(normalized);
      const target = parsed2.searchParams.get("uddg");
      if (target) {
        const inner = new URL(target);
        if (inner.protocol === "https:" || inner.protocol === "http:") {
          return inner.toString();
        }
      }
    }
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
  }
  return null;
}
async function fetchTextWithTimeout(url, accept = "*/*") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: accept
      }
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function searchGoogleNewsRss(query) {
  const hindi = isHindiText(query);
  const hl = hindi ? "hi" : "en-IN";
  const ceid = hindi ? "IN:hi" : "IN:en";
  const url = isTopHeadlinesOnlyQuery(query) ? `https://news.google.com/rss?hl=${hl}&gl=IN&ceid=${encodeURIComponent(ceid)}` : `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=IN&ceid=${encodeURIComponent(ceid)}`;
  const xml = await fetchTextWithTimeout(url, "application/rss+xml, application/xml, text/xml");
  if (!xml) return null;
  const $ = cheerio.load(xml, { xmlMode: true });
  const items = [];
  $("item").each((_idx, el) => {
    if (items.length >= 8) return false;
    const title = $(el).find("title").first().text().trim();
    const rawLink = $(el).find("link").first().text().trim();
    const source = $(el).find("source").first().text().trim();
    const pubDate = $(el).find("pubDate").first().text().trim();
    const safeUrl = extractSafeHttpUrl(rawLink);
    if (title && safeUrl) {
      items.push({ title, source, pubDate, uri: safeUrl });
    }
    return void 0;
  });
  if (items.length === 0) return null;
  const lines = items.map((item, idx) => {
    const meta = [item.source, item.pubDate ? item.pubDate.slice(0, 22) : ""].filter(Boolean).join(" \xB7 ");
    return `${idx + 1}. ${item.title}${meta ? ` (${meta})` : ""}`;
  });
  return {
    ok: true,
    provider: "google_news_rss",
    answer: `Live Google News Results (${(/* @__PURE__ */ new Date()).toLocaleDateString("en-IN", { dateStyle: "medium" })}):
${lines.join("\n")}`,
    links: items.slice(0, 5).map((i) => ({ title: i.title, uri: i.uri }))
  };
}
async function searchDuckDuckGoHtml(query) {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const html = await fetchTextWithTimeout(url, "text/html");
  if (!html) return null;
  const $ = cheerio.load(html);
  const results = [];
  $(".result").each((_idx, el) => {
    if (results.length >= 6) return false;
    const anchor = $(el).find("a.result__a").first();
    const title = anchor.text().trim();
    const href = anchor.attr("href") || "";
    const snippet = $(el).find(".result__snippet").first().text().replace(/\s+/g, " ").trim();
    const safeUrl = extractSafeHttpUrl(href);
    if (title && safeUrl) {
      results.push({ title, snippet, uri: safeUrl });
    }
    return void 0;
  });
  if (results.length === 0) return null;
  const lines = results.map(
    (r, idx) => `${idx + 1}. ${r.title}${r.snippet ? ` \u2014 ${r.snippet}` : ""}`
  );
  return {
    ok: true,
    provider: "duckduckgo_web",
    answer: `Live Web Search Results:
${lines.join("\n")}`,
    links: results.slice(0, 5).map((r) => ({ title: r.title, uri: r.uri }))
  };
}
async function searchWikipediaApi(query) {
  const lang = isHindiText(query) ? "hi" : "en";
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=4&format=json&utf8=1`;
  const raw = await fetchTextWithTimeout(url, "application/json");
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const hits = data.query?.search ?? [];
    if (hits.length === 0) return null;
    const lines = hits.map((h, idx) => {
      const cleanSnippet = cheerio.load(`<span>${h.snippet}</span>`).text().replace(/\s+/g, " ").trim();
      return `${idx + 1}. ${h.title}: ${cleanSnippet}`;
    });
    const links = hits.slice(0, 4).map((h) => ({
      title: `${h.title} \u2014 Wikipedia`,
      uri: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, "_"))}`
    }));
    return {
      ok: true,
      provider: "wikipedia_api",
      answer: `Wikipedia Knowledge Results:
${lines.join("\n")}`,
      links
    };
  } catch {
    return null;
  }
}
async function tryWeatherLookup(query) {
  if (!/\b(weather|temperature|forecast|rain)\b|मौसम|तापमान|बारिश/i.test(query)) {
    return null;
  }
  const cityMatch = query.match(
    /(?:weather|temperature|forecast|मौसम|तापमान)\s*(?:in|of|at|for|का|की|में)?\s*([a-zA-Z\u0900-\u097F\s]{2,28})/i
  );
  const rawCity = cityMatch?.[1]?.replace(/\b(today|now|tomorrow|please|tell|me|kaisa|hai|batao)\b|आज|अभी|कैसा|है|बताओ|दिखाओ/gi, "").trim();
  const city = rawCity && rawCity.length >= 2 ? rawCity : "India";
  const raw = await fetchTextWithTimeout(
    `https://wttr.in/${encodeURIComponent(city)}?format=j1`,
    "application/json"
  );
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const curr = data.current_condition?.[0];
    if (!curr?.temp_C) return null;
    const area = data.nearest_area?.[0]?.areaName?.[0]?.value || city;
    const desc = curr.weatherDesc?.[0]?.value || "Clear";
    return {
      ok: true,
      provider: "wttr_live",
      answer: `Live Weather for ${area}: ${curr.temp_C}\xB0C (Feels like ${curr.FeelsLikeC ?? curr.temp_C}\xB0C), ${desc}, Humidity ${curr.humidity ?? "N/A"}%, Wind ${curr.windspeedKmph ?? "N/A"} km/h.`,
      links: [{ title: `Live Weather \u2014 ${area}`, uri: `https://wttr.in/${encodeURIComponent(area)}` }]
    };
  } catch {
    return null;
  }
}
async function performQuotaSafeWebSearch(query) {
  const cleanQuery = query.trim();
  const cacheKey = cleanQuery.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }
  const saveCache = (result) => {
    if (searchCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = searchCache.keys().next().value;
      if (oldest) searchCache.delete(oldest);
    }
    searchCache.set(cacheKey, { result, expiresAt: Date.now() + CACHE_TTL_MS4 });
    return result;
  };
  const weather = await tryWeatherLookup(cleanQuery);
  if (weather) return saveCache(weather);
  if (isNewsQuery(cleanQuery)) {
    const newsRes = await searchGoogleNewsRss(cleanQuery);
    if (newsRes) return saveCache(newsRes);
  }
  const [ddgRes, rssRes, wikiRes] = await Promise.all([
    searchDuckDuckGoHtml(cleanQuery),
    isNewsQuery(cleanQuery) ? Promise.resolve(null) : searchGoogleNewsRss(cleanQuery),
    searchWikipediaApi(cleanQuery)
  ]);
  if (ddgRes && rssRes) {
    return saveCache({
      ok: true,
      provider: "duckduckgo+google_news",
      answer: `${ddgRes.answer}

Related Latest News:
${rssRes.answer}`,
      links: [...ddgRes.links.slice(0, 3), ...rssRes.links.slice(0, 2)]
    });
  }
  if (ddgRes) return saveCache(ddgRes);
  if (rssRes) return saveCache(rssRes);
  if (wikiRes) return saveCache(wikiRes);
  if (isGeminiConfigured() && Date.now() >= geminiGroundingCooldownUntil) {
    try {
      const ai = getGeminiClient();
      const searchRes = await ai.models.generateContent({
        model: "gemini-helium",
        contents: cleanQuery,
        config: {
          tools: [{ googleSearch: {} }]
        }
      });
      const chunks = searchRes.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const links = chunks.map((c) => c.web).filter((w) => Boolean(w?.uri)).slice(0, 5).map((w) => ({ title: w.title ?? w.uri, uri: w.uri }));
      return saveCache({
        ok: true,
        provider: "gemini_grounding",
        answer: searchRes.text ?? "",
        links
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/(429|RESOURCE_EXHAUSTED|rate[\s_-]*(?:limit|exceed)|quota|too many requests)/i.test(msg)) {
        geminiGroundingCooldownUntil = Date.now() + 15 * 60 * 1e3;
      }
    }
  }
  return {
    ok: false,
    provider: "none",
    answer: "",
    links: []
  };
}

// server/services/toolExecutor.ts
var execFileAsync5 = (0, import_node_util5.promisify)(import_node_child_process7.execFile);
function extractBasicPdfText(buffer) {
  const latin = buffer.toString("latin1");
  const matches = [];
  const parenRegex = /\(([^()\\]{2,200})\)\s*Tj/g;
  let m;
  while ((m = parenRegex.exec(latin)) !== null) {
    const cleaned = m[1].replace(/[^\x20-\x7E\n]/g, " ").trim();
    if (cleaned.length > 1) matches.push(cleaned);
  }
  return matches.join(" ").trim();
}
function isPrivateOrLocalHostname(hostname) {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower === "127.0.0.1" || lower === "::1" || lower === "0.0.0.0") return true;
  if (lower.startsWith("10.") || lower.startsWith("192.168.") || lower.startsWith("169.254.")) return true;
  const match172 = /^172\.(\d+)\./.exec(lower);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}
function buildConfirmationMeta(toolName, args) {
  if (toolName === "delete_file") {
    return {
      reason: "Permanent file/folder deletion requires explicit user approval.",
      impact: `Deletes "${String(args.filePath ?? "")}" permanently.`
    };
  }
  if (toolName === "delete_project") {
    return {
      reason: "\u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u094B \u0939\u092E\u0947\u0936\u093E \u0915\u0947 \u0932\u093F\u090F \u0939\u091F\u093E\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0906\u092A\u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u091C\u093C\u0930\u0942\u0930\u0940 \u0939\u0948\u0964",
      impact: `Permanently deletes entire project folder "Projects/${String(args.projectName ?? "")}".`
    };
  }
  if (toolName === "organize_files") {
    return {
      reason: "Moving multiple files into categorized folders changes directory structure.",
      impact: `Moves files inside "${String(args.directory ?? "Downloads")}" into subfolders.`
    };
  }
  if (toolName === "run_approved_dev_command") {
    return {
      reason: "Running workspace developer checks executes a local process.",
      impact: `Runs allowlisted command "${String(args.presetCommand ?? "")}" in "${String(args.projectPath ?? "")}".`
    };
  }
  if (toolName === "run_system_command") {
    const scope = args.projectName ? `Projects/${String(args.projectName)}` : "workspace root";
    return {
      reason: "Executing a terminal/system command requires explicit user approval.",
      impact: `Runs "${String(args.command ?? "")}" inside ${scope}.`
    };
  }
  if (toolName === "start_local_server") {
    const proj = args.projectName ? String(args.projectName) : "latest HTML project";
    const cmd = args.command ? String(args.command) : `Built-in Node static HTTP server on Projects/${proj}`;
    const portHint = args.port ? ` (port ${String(args.port)})` : "";
    return {
      reason: "\u0932\u094B\u0915\u0932 \u0938\u0930\u094D\u0935\u0930 \u0936\u0941\u0930\u0942 \u0915\u0930\u0928\u0947 \u0914\u0930 \u092A\u094B\u0930\u094D\u091F \u0916\u094B\u0932\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0906\u092A\u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u091C\u093C\u0930\u0942\u0930\u0940 \u0939\u0948\u0964",
      impact: `CMD: ${cmd}${portHint} \u2014 \u092B\u093F\u0930 \u0932\u093E\u0907\u0935 \u0932\u093F\u0902\u0915 \u0935\u0947\u0930\u0940\u092B\u093E\u0908 \u0915\u0930\u0915\u0947 \u092C\u094D\u0930\u093E\u0909\u091C\u093C\u0930 \u092E\u0947\u0902 \u0916\u094B\u0932\u093E \u091C\u093E\u090F\u0917\u093E\u0964`
    };
  }
  if (toolName === "stop_local_server") {
    return {
      reason: "\u091A\u0932 \u0930\u0939\u0947 \u0932\u094B\u0915\u0932 \u0938\u0930\u094D\u0935\u0930 \u0915\u094B \u092C\u0902\u0926 \u0915\u0930\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0906\u092A\u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u091C\u093C\u0930\u0942\u0930\u0940 \u0939\u0948\u0964",
      impact: `Stops managed local server "${String(args.target ?? "")}".`
    };
  }
  return {
    reason: "This action modifies files or system state.",
    impact: `Executes ${toolName}.`
  };
}
async function executeTool(params) {
  const startedAt = Date.now();
  const def = getToolDefinition(params.toolName);
  if (!def) {
    return {
      ok: false,
      toolName: params.toolName,
      status: "failed",
      summary: `Blocked: "${params.toolName}" is not in the allowlisted tool registry.`,
      verified: false,
      durationMs: Date.now() - startedAt
    };
  }
  const parsed = def.schema.safeParse(params.rawArgs);
  if (!parsed.success) {
    return {
      ok: false,
      toolName: params.toolName,
      status: "failed",
      summary: `Invalid arguments for ${params.toolName}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
      verified: false,
      durationMs: Date.now() - startedAt
    };
  }
  const args = parsed.data;
  if (def.name === "run_system_command" || def.name === "start_local_server" && typeof args.command === "string" && args.command.trim()) {
    const safety = checkDangerousCommand(String(args.command ?? ""));
    if (!safety.safe) {
      return failResult(def.name, safety.reason ?? "Command blocked by safety policy.", startedAt, {
        command: args.command,
        blocked: true
      });
    }
  }
  if (def.requiresConfirmation && !params.bypassConfirmation) {
    const confirmationId = `conf_${(0, import_node_crypto3.randomUUID)().slice(0, 8)}`;
    const meta = buildConfirmationMeta(def.name, args);
    const pending = {
      id: confirmationId,
      toolName: def.name,
      args,
      reason: meta.reason,
      impact: meta.impact,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const store = readStore();
    store.pendingConfirmations[confirmationId] = pending;
    writeStore(store);
    return {
      ok: false,
      toolName: def.name,
      status: "requires_confirmation",
      summary: `Confirmation required: ${meta.impact}`,
      data: { confirmation: pending },
      verified: false,
      durationMs: Date.now() - startedAt,
      confirmationId
    };
  }
  try {
    switch (def.name) {
      case "list_files": {
        const resolved = resolveSandboxPath(String(args.directory ?? "."));
        if (!resolved.ok) {
          return failResult(def.name, resolved.error, startedAt);
        }
        if (!import_node_fs11.default.existsSync(resolved.absPath)) {
          return failResult(def.name, `Directory "${resolved.relPath}" does not exist in workspace.`, startedAt);
        }
        const entries = import_node_fs11.default.readdirSync(resolved.absPath, { withFileTypes: true }).map((entry) => {
          const full = import_node_path11.default.join(resolved.absPath, entry.name);
          const stat = import_node_fs11.default.statSync(full);
          return {
            name: entry.name,
            path: import_node_path11.default.posix.join(resolved.relPath === "." ? "" : resolved.relPath, entry.name),
            type: entry.isDirectory() ? "directory" : "file",
            sizeBytes: stat.size,
            modifiedAt: stat.mtime.toISOString()
          };
        });
        entries.sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime());
        return okResult(
          def.name,
          `Found ${entries.length} item(s) in "${resolved.relPath}".`,
          { directory: resolved.relPath, entries },
          startedAt
        );
      }
      case "search_files": {
        const resolved = resolveSandboxPath(String(args.directory ?? "."));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        const q = String(args.query).toLowerCase();
        const matches = [];
        const walk = (dirAbs, relBase) => {
          if (!import_node_fs11.default.existsSync(dirAbs)) return;
          for (const entry of import_node_fs11.default.readdirSync(dirAbs, { withFileTypes: true })) {
            const abs = import_node_path11.default.join(dirAbs, entry.name);
            const rel = relBase === "." ? entry.name : `${relBase}/${entry.name}`;
            if (entry.isDirectory()) {
              walk(abs, rel);
            } else {
              if (entry.name.toLowerCase().includes(q)) {
                matches.push({ path: rel, matchType: "filename" });
              } else if (/\.(txt|md|csv|json|ts|tsx|js|py)$/i.test(entry.name)) {
                const content = import_node_fs11.default.readFileSync(abs, "utf8");
                const idx = content.toLowerCase().indexOf(q);
                if (idx >= 0) {
                  matches.push({
                    path: rel,
                    matchType: "content",
                    snippet: content.slice(Math.max(0, idx - 40), idx + 120).replace(/\s+/g, " ")
                  });
                }
              }
            }
          }
        };
        walk(resolved.absPath, resolved.relPath);
        return okResult(
          def.name,
          `Search for "${args.query}" returned ${matches.length} match(es).`,
          { query: args.query, matches: matches.slice(0, 25) },
          startedAt
        );
      }
      case "read_document": {
        const resolved = resolveSandboxPath(String(args.filePath));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        if (!import_node_fs11.default.existsSync(resolved.absPath)) {
          return failResult(def.name, `File "${resolved.relPath}" not found in workspace.`, startedAt);
        }
        const stat = import_node_fs11.default.statSync(resolved.absPath);
        if (stat.isDirectory()) {
          return failResult(def.name, `"${resolved.relPath}" is a directory, not a file.`, startedAt);
        }
        const ext = import_node_path11.default.extname(resolved.absPath).toLowerCase();
        let text = "";
        if (ext === ".pdf") {
          const buf = import_node_fs11.default.readFileSync(resolved.absPath);
          text = extractBasicPdfText(buf);
          if (text.length < 30 && isGeminiConfigured()) {
            const ai = getGeminiClient();
            const pdfRes = await ai.models.generateContent({
              model: "gemini-4-hydrogen",
              contents: {
                parts: [
                  { inlineData: { mimeType: "application/pdf", data: buf.toString("base64") } },
                  { text: "Extract the full readable text and key facts from this PDF document cleanly." }
                ]
              }
            });
            text = pdfRes.text ?? "";
          }
          if (!text) {
            return failResult(def.name, "Could not extract readable text from this PDF.", startedAt);
          }
        } else {
          text = import_node_fs11.default.readFileSync(resolved.absPath, "utf8");
        }
        let filteredLines;
        if (args.searchQuery) {
          const q = String(args.searchQuery).toLowerCase();
          filteredLines = text.split("\n").filter((line) => line.toLowerCase().includes(q)).slice(0, 30);
        }
        const truncated = text.length > 14e3 ? `${text.slice(0, 14e3)}
...[truncated]` : text;
        return okResult(
          def.name,
          `Read "${resolved.relPath}" (${stat.size} bytes).`,
          {
            filePath: resolved.relPath,
            sizeBytes: stat.size,
            extension: ext,
            content: truncated,
            filteredLines
          },
          startedAt
        );
      }
      case "create_folder": {
        const resolved = resolveSandboxPath(String(args.folderPath));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        import_node_fs11.default.mkdirSync(resolved.absPath, { recursive: true });
        return okResult(def.name, `Created folder "${resolved.relPath}".`, { folderPath: resolved.relPath }, startedAt);
      }
      case "write_file": {
        const resolved = resolveSandboxPath(String(args.filePath));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        const projMatch = /^Projects\/([^/]+)\//i.exec(resolved.relPath);
        if (projMatch) {
          createProjectSnapshot(projMatch[1], `AI write: ${resolved.relPath.split("/").slice(2).join("/")}`);
        }
        import_node_fs11.default.mkdirSync(import_node_path11.default.dirname(resolved.absPath), { recursive: true });
        const rawContent = String(args.content);
        import_node_fs11.default.writeFileSync(resolved.absPath, rawContent, "utf8");
        const verifiedSize = import_node_fs11.default.statSync(resolved.absPath).size;
        const previewLimit = 12e3;
        return okResult(
          def.name,
          `Wrote "${resolved.relPath}" (${verifiedSize} bytes verified on disk).`,
          {
            filePath: resolved.relPath,
            sizeBytes: verifiedSize,
            contentPreview: rawContent.slice(0, previewLimit),
            lineCount: rawContent.split(/\r?\n/).length,
            truncated: rawContent.length > previewLimit
          },
          startedAt
        );
      }
      case "rename_or_move_file": {
        const src = resolveSandboxPath(String(args.sourcePath));
        const dst = resolveSandboxPath(String(args.destinationPath));
        if (!src.ok) return failResult(def.name, src.error, startedAt);
        if (!dst.ok) return failResult(def.name, dst.error, startedAt);
        if (!import_node_fs11.default.existsSync(src.absPath)) {
          return failResult(def.name, `Source "${src.relPath}" does not exist.`, startedAt);
        }
        import_node_fs11.default.mkdirSync(import_node_path11.default.dirname(dst.absPath), { recursive: true });
        import_node_fs11.default.renameSync(src.absPath, dst.absPath);
        return okResult(
          def.name,
          `Moved "${src.relPath}" to "${dst.relPath}".`,
          { sourcePath: src.relPath, destinationPath: dst.relPath },
          startedAt
        );
      }
      case "delete_file": {
        const rawTarget = String(args.filePath ?? "").trim();
        const resolved = resolveSandboxPath(rawTarget);
        if (resolved.ok && import_node_fs11.default.existsSync(resolved.absPath)) {
          const stat = import_node_fs11.default.statSync(resolved.absPath);
          if (stat.isDirectory()) {
            import_node_fs11.default.rmSync(resolved.absPath, { recursive: true, force: false });
          } else {
            import_node_fs11.default.unlinkSync(resolved.absPath);
          }
          return okResult(def.name, `Deleted "${resolved.relPath}".`, { filePath: resolved.relPath }, startedAt);
        }
        const sysDeleted = deleteSystemPath(rawTarget);
        if (!sysDeleted.ok) {
          return failResult(def.name, sysDeleted.error, startedAt);
        }
        return okResult(
          def.name,
          `Deleted ${sysDeleted.deletedType} "${sysDeleted.deletedPath}".`,
          { filePath: sysDeleted.deletedPath, deletedType: sysDeleted.deletedType },
          startedAt
        );
      }
      case "delete_project": {
        const targetName = String(args.projectName ?? "").trim();
        const deleted = deleteProjectSafely(targetName);
        if (!deleted.ok) {
          return failResult(def.name, deleted.error, startedAt);
        }
        const sess = getSessionContext(params.sessionId);
        if (sess.activeProjectName?.toLowerCase() === deleted.projectName.toLowerCase()) {
          updateSessionContext(params.sessionId, { activeProjectName: "" });
        }
        return okResult(
          def.name,
          `Project "${deleted.projectName}" (${deleted.relDir}) has been permanently deleted.`,
          { projectName: deleted.projectName, relDir: deleted.relDir, deleted: true },
          startedAt
        );
      }
      case "list_system_folder": {
        const folderRes = listSystemFolder(String(args.folder ?? "Desktop"));
        if (!folderRes.ok) {
          return failResult(def.name, folderRes.error, startedAt);
        }
        return okResult(
          def.name,
          `Found ${folderRes.entries.length} item(s) in "${folderRes.displayPath}".`,
          { directory: folderRes.displayPath, entries: folderRes.entries },
          startedAt
        );
      }
      case "reveal_in_file_manager": {
        const revealed = revealInSystemFileManager(String(args.targetPath ?? "Projects"));
        if (!revealed.ok) {
          if (revealed.desktopBridgeRequired) {
            return {
              ok: false,
              toolName: def.name,
              status: "desktop_bridge_required",
              summary: revealed.message,
              data: { targetPath: revealed.displayPath ?? args.targetPath, electronAction: "reveal_path" },
              verified: false,
              durationMs: Date.now() - startedAt
            };
          }
          return failResult(def.name, revealed.message, startedAt);
        }
        return okResult(
          def.name,
          revealed.message,
          { targetPath: revealed.displayPath, electronAction: "reveal_path" },
          startedAt
        );
      }
      case "organize_files": {
        const resolved = resolveSandboxPath(String(args.directory ?? "Downloads"));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        if (!import_node_fs11.default.existsSync(resolved.absPath)) {
          return failResult(def.name, `Directory "${resolved.relPath}" not found.`, startedAt);
        }
        const entries = import_node_fs11.default.readdirSync(resolved.absPath, { withFileTypes: true }).filter((e) => e.isFile());
        const moved = [];
        for (const entry of entries) {
          const ext = import_node_path11.default.extname(entry.name).toLowerCase();
          let bucket = "Other";
          if ([".pdf", ".md", ".txt", ".docx"].includes(ext)) bucket = "Documents";
          else if ([".csv", ".json", ".xlsx"].includes(ext)) bucket = "Data";
          else if ([".ts", ".tsx", ".js", ".py"].includes(ext)) bucket = "Code";
          const bucketDir = import_node_path11.default.join(resolved.absPath, bucket);
          import_node_fs11.default.mkdirSync(bucketDir, { recursive: true });
          import_node_fs11.default.renameSync(import_node_path11.default.join(resolved.absPath, entry.name), import_node_path11.default.join(bucketDir, entry.name));
          moved.push({ file: entry.name, bucket });
        }
        return okResult(
          def.name,
          `Organized ${moved.length} file(s) inside "${resolved.relPath}".`,
          { directory: resolved.relPath, moved },
          startedAt
        );
      }
      case "inspect_project_errors": {
        const resolved = resolveSandboxPath(String(args.projectPath ?? "Projects/vsmart-demo-api"));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        if (!import_node_fs11.default.existsSync(resolved.absPath)) {
          return failResult(def.name, `Project directory "${resolved.relPath}" not found.`, startedAt);
        }
        const findings = [];
        const fileContents = {};
        const inspectDir = async (dirAbs, relBase) => {
          for (const entry of import_node_fs11.default.readdirSync(dirAbs, { withFileTypes: true })) {
            const abs = import_node_path11.default.join(dirAbs, entry.name);
            const rel = `${relBase}/${entry.name}`;
            if (entry.isDirectory() && entry.name !== "node_modules") {
              await inspectDir(abs, rel);
            } else if (/\.(ts|tsx|js|jsx)$/i.test(entry.name)) {
              const code = import_node_fs11.default.readFileSync(abs, "utf8");
              fileContents[rel] = code;
              const ext = import_node_path11.default.extname(entry.name).slice(1).toLowerCase();
              try {
                await (0, import_esbuild2.transform)(code, { loader: ext, sourcefile: entry.name });
              } catch (err) {
                const e = err;
                if (e.errors?.length) {
                  for (const diag of e.errors) {
                    findings.push({
                      file: rel,
                      line: diag.location?.line ?? 1,
                      severity: "error",
                      message: diag.text ?? "Syntax error"
                    });
                  }
                } else {
                  findings.push({
                    file: rel,
                    line: 1,
                    severity: "error",
                    message: e.message ?? "Parse error"
                  });
                }
              }
              const lines = code.split("\n");
              lines.forEach((lineText, idx) => {
                if (/<=\s*[a-zA-Z0-9_$.]+\.length\b/.test(lineText)) {
                  findings.push({
                    file: rel,
                    line: idx + 1,
                    severity: "error",
                    message: "Potential off-by-one out-of-bounds loop condition (`<= .length`). Use `< .length`."
                  });
                }
                if (/taxRatePercent\b/.test(lineText) && /\*\s*taxRatePercent\b/.test(lineText) && !/\/\s*100/.test(lineText)) {
                  findings.push({
                    file: rel,
                    line: idx + 1,
                    severity: "warning",
                    message: "Percentage value `taxRatePercent` multiplied without dividing by 100."
                  });
                }
              });
            }
          }
        };
        await inspectDir(resolved.absPath, resolved.relPath);
        return okResult(
          def.name,
          `Inspected "${resolved.relPath}": found ${findings.length} diagnostic(s) across ${Object.keys(fileContents).length} source file(s).`,
          { projectPath: resolved.relPath, findings, files: fileContents },
          startedAt
        );
      }
      case "run_approved_dev_command": {
        const resolved = resolveSandboxPath(String(args.projectPath ?? "Projects/vsmart-demo-api"));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        const preset = String(args.presetCommand);
        if (preset === "syntax_check") {
          const jsTsFiles = import_node_fs11.default.readdirSync(resolved.absPath).filter((f) => /\.(ts|tsx|js|mjs)$/i.test(f));
          const checks = [];
          for (const f of jsTsFiles) {
            const abs = import_node_path11.default.join(resolved.absPath, f);
            const code = import_node_fs11.default.readFileSync(abs, "utf8");
            const ext = import_node_path11.default.extname(f).slice(1).toLowerCase();
            const loader = ext === "mjs" ? "js" : ext;
            try {
              await (0, import_esbuild2.transform)(code, { loader, sourcefile: f });
              checks.push({ file: f, ok: true });
            } catch (err) {
              checks.push({
                file: f,
                ok: false,
                error: err instanceof Error ? err.message : "Syntax error"
              });
            }
          }
          const allOk = checks.every((c) => c.ok);
          return okResult(
            def.name,
            allOk ? `Syntax verification passed for ${checks.length} file(s) in "${resolved.relPath}".` : `Syntax verification found issues in "${resolved.relPath}".`,
            { checks, allOk },
            startedAt
          );
        }
        if (preset === "git_status") {
          const { stdout, stderr } = await execFileAsync5("git", ["status", "--short"], {
            cwd: WORKSPACE_ROOT,
            timeout: 4e3
          }).catch((e) => ({ stdout: "", stderr: e.message }));
          return okResult(
            def.name,
            stderr ? `Git status unavailable: ${stderr}` : `Git status checked cleanly.`,
            { stdout: stdout.trim(), stderr: stderr.trim() },
            startedAt
          );
        }
        if (preset === "tsc_check") {
          const files = import_node_fs11.default.readdirSync(resolved.absPath).filter((f) => /\.tsx?$/i.test(f)).map((f) => import_node_path11.default.join(resolved.absPath, f));
          if (files.length === 0) {
            return okResult(def.name, `No TypeScript files found in "${resolved.relPath}".`, { diagnostics: [] }, startedAt);
          }
          try {
            await execFileAsync5("npx", ["tsc", "--noEmit", "--target", "ES2022", "--module", "ESNext", "--strict", ...files], {
              cwd: WORKSPACE_ROOT,
              timeout: 12e3
            });
            return okResult(
              def.name,
              `TypeScript strict check passed with 0 errors across ${files.length} file(s).`,
              { diagnostics: [] },
              startedAt
            );
          } catch (err) {
            const e = err;
            const output = (e.stdout || e.stderr || e.message || "").trim();
            return okResult(
              def.name,
              `TypeScript check reported diagnostics in "${resolved.relPath}".`,
              { diagnostics: output.split("\n").slice(0, 20) },
              startedAt
            );
          }
        }
        return failResult(def.name, `Unsupported preset command: ${preset}`, startedAt);
      }
      case "scaffold_project": {
        const files = args.files ?? [];
        const targetProjName = String(args.projectName);
        createProjectSnapshot(targetProjName, `Before AI scaffold (${files.length} files)`);
        const scaffolded = scaffoldProjectFiles({
          projectName: targetProjName,
          files
        });
        if (!scaffolded.ok) {
          return failResult(def.name, scaffolded.error, startedAt);
        }
        updateSessionContext(params.sessionId, {
          activeProjectName: scaffolded.projectName
        });
        const preferred = resolvePreferredApp(params.sessionId, "code_editor", scaffolded.projectName);
        const requestedEditorId = typeof args.editorId === "string" && args.editorId.trim() || preferred?.appId || "vscode";
        const mainFile = scaffolded.writtenFiles.find((f) => /^(index\.html|src\/App\.tsx|app\.js|index\.js|main\.ts|main\.py)$/i.test(f)) ?? scaffolded.writtenFiles[0];
        let editorLaunch;
        if (requestedEditorId !== "vsmart_code_studio") {
          const openedProj = await openProjectInDetectedEditor(scaffolded.projectName, requestedEditorId);
          editorLaunch = {
            ok: openedProj.ok,
            mode: openedProj.mode,
            editorId: openedProj.editorId,
            editorName: openedProj.editorName,
            message: openedProj.message
          };
          if (openedProj.ok && mainFile) {
            const mainFileEntry = files.find(
              (f) => f.path.replace(/^\/+/, "").replace(/\\/g, "/") === mainFile.replace(/\\/g, "/")
            );
            if (mainFileEntry && typeof mainFileEntry.content === "string") {
              await streamWriteFileVisibly(
                scaffolded.projectName,
                mainFile,
                mainFileEntry.content,
                requestedEditorId
              ).catch(
                () => openFileInDetectedEditor(scaffolded.projectName, mainFile, requestedEditorId).catch(() => void 0)
              );
            } else {
              await openFileInDetectedEditor(scaffolded.projectName, mainFile, requestedEditorId).catch(() => void 0);
            }
          }
        }
        const previewLimit = 12e3;
        const filePreviews = files.slice(0, 8).map((f) => ({
          path: f.path.replace(/^\/+/, ""),
          content: String(f.content ?? "").slice(0, previewLimit),
          lineCount: String(f.content ?? "").split(/\r?\n/).length,
          truncated: String(f.content ?? "").length > previewLimit
        }));
        const editorNote = editorLaunch?.ok ? ` Opened in ${editorLaunch.editorName || editorLaunch.editorId}.` : editorLaunch && !editorLaunch.ok ? ` (${editorLaunch.message})` : "";
        return okResult(
          def.name,
          `Project "${scaffolded.projectName}" created in ${scaffolded.relDir} (${scaffolded.writtenFiles.length} file${scaffolded.writtenFiles.length === 1 ? "" : "s"}${scaffolded.hasHtmlPreview ? ", live preview ready" : ""}).${editorNote}`,
          {
            projectName: scaffolded.projectName,
            relDir: scaffolded.relDir,
            writtenFiles: scaffolded.writtenFiles,
            mainFile,
            hasHtmlPreview: scaffolded.hasHtmlPreview,
            previewUrl: scaffolded.previewUrl,
            editorId: requestedEditorId,
            editorLaunch,
            filePreviews
          },
          startedAt
        );
      }
      case "run_project_code": {
        const mode = args.mode === "run" ? "run" : "syntax_check";
        const runRes = await runProjectSafely({
          projectName: String(args.projectName),
          mode,
          entryFile: args.entryFile ? String(args.entryFile) : void 0
        });
        const cleanName = String(args.projectName).replace(/^Projects[\\/]+/i, "");
        if (!runRes.ok) {
          return {
            ok: false,
            toolName: def.name,
            status: "failed",
            summary: mode === "syntax_check" ? `Syntax check found errors in "${cleanName}": ${runRes.stderr || runRes.stdout}` : `Running "${runRes.entryFile ?? cleanName}" exited with code ${runRes.exitCode}: ${runRes.stderr}`,
            data: { projectName: cleanName, ...runRes },
            verified: true,
            durationMs: Date.now() - startedAt
          };
        }
        return okResult(
          def.name,
          mode === "syntax_check" ? `Syntax check passed cleanly for "${cleanName}" (${runRes.checks?.length ?? 0} file(s)).` : `Executed "${runRes.entryFile}" in "${cleanName}" successfully (${runRes.durationMs}ms).`,
          { projectName: cleanName, ...runRes },
          startedAt
        );
      }
      case "patch_project_file": {
        const targetProj = String(args.projectName);
        const targetFile = String(args.filePath);
        createProjectSnapshot(targetProj, `Before AI patch: ${targetFile}`);
        const patched = patchProjectFile({
          projectName: targetProj,
          filePath: targetFile,
          targetText: String(args.targetText),
          replacementText: String(args.replacementText),
          replaceAll: Boolean(args.replaceAll)
        });
        if (!patched.ok) {
          return failResult(def.name, patched.error, startedAt);
        }
        const replacementPreview = String(args.replacementText ?? "").slice(0, 12e3);
        return okResult(
          def.name,
          `Patched "${patched.path}" in "${patched.projectName}" (${patched.replacements} replacement(s) at line ${patched.startLine}).`,
          {
            ...patched,
            contentPreview: replacementPreview,
            lineCount: replacementPreview.split(/\r?\n/).length
          },
          startedAt
        );
      }
      case "search_codebase": {
        const searched = searchCodebase({
          projectName: String(args.projectName),
          query: String(args.query),
          caseSensitive: Boolean(args.caseSensitive)
        });
        if (!searched.ok) {
          return failResult(def.name, searched.error, startedAt);
        }
        return okResult(
          def.name,
          `Found ${searched.totalMatches} match(es) for "${searched.query}" in "${searched.projectName}".`,
          searched,
          startedAt
        );
      }
      case "audit_codebase": {
        const audited = await deepAuditProject(String(args.projectName));
        if (!audited.ok) {
          return failResult(def.name, audited.error, startedAt);
        }
        const rep = audited.report;
        return okResult(
          def.name,
          rep.ok ? `Codebase audit passed for "${rep.projectName}" (${rep.totalFiles} files, ${rep.totalLines} lines, 0 errors, ${rep.warningCount} warning(s)).` : `Codebase audit found ${rep.errorCount} error(s) and ${rep.warningCount} warning(s) across ${rep.totalFiles} files in "${rep.projectName}".`,
          { projectName: rep.projectName, report: rep },
          startedAt
        );
      }
      case "run_project_tests": {
        const testRes = await runProjectTestsSafely(String(args.projectName));
        const cleanName = String(args.projectName).replace(/^Projects[\\/]+/i, "");
        if (!testRes.ok) {
          return {
            ok: false,
            toolName: def.name,
            status: "failed",
            summary: `Tests failed in "${cleanName}": ${testRes.stderr || testRes.stdout.slice(0, 180)}`,
            data: { projectName: cleanName, ...testRes },
            verified: true,
            durationMs: Date.now() - startedAt
          };
        }
        return okResult(
          def.name,
          `All unit tests passed in "${cleanName}" (${testRes.testFiles?.length ?? 0} test file(s), ${testRes.durationMs}ms).`,
          { projectName: cleanName, ...testRes },
          startedAt
        );
      }
      case "create_reminder": {
        const store = readStore();
        const item = {
          id: `rem_${(0, import_node_crypto3.randomUUID)().slice(0, 8)}`,
          title: String(args.title).trim(),
          dueAt: String(args.dueAt),
          completed: false,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        store.reminders.unshift(item);
        writeStore(store);
        return okResult(def.name, `Created reminder: "${item.title}".`, { reminder: item }, startedAt);
      }
      case "list_reminders": {
        const store = readStore();
        const includeCompleted = Boolean(args.includeCompleted);
        const reminders = includeCompleted ? store.reminders : store.reminders.filter((r) => !r.completed);
        return okResult(def.name, `Retrieved ${reminders.length} reminder(s).`, { reminders }, startedAt);
      }
      case "create_note": {
        const store = readStore();
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const note = {
          id: `note_${(0, import_node_crypto3.randomUUID)().slice(0, 8)}`,
          title: String(args.title).trim(),
          content: String(args.content),
          tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
          createdAt: now,
          updatedAt: now
        };
        store.notes.unshift(note);
        writeStore(store);
        return okResult(def.name, `Saved note "${note.title}".`, { note }, startedAt);
      }
      case "manage_task": {
        const store = readStore();
        const action = String(args.action);
        if (action === "list") {
          return okResult(def.name, `Listed ${store.tasks.length} task(s).`, { tasks: store.tasks }, startedAt);
        }
        if (action === "create") {
          if (!args.title) return failResult(def.name, "Task title is required when creating a task.", startedAt);
          const task = {
            id: `task_${(0, import_node_crypto3.randomUUID)().slice(0, 8)}`,
            title: String(args.title).trim(),
            status: "todo",
            priority: args.priority ?? "medium",
            createdAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          store.tasks.unshift(task);
          writeStore(store);
          return okResult(def.name, `Added task "${task.title}".`, { task }, startedAt);
        }
        if (action === "complete") {
          const found = store.tasks.find((t) => t.id === args.taskId || t.title.toLowerCase().includes(String(args.title ?? "").toLowerCase()));
          if (!found) return failResult(def.name, "Matching task not found.", startedAt);
          found.status = "done";
          writeStore(store);
          return okResult(def.name, `Marked task "${found.title}" as done.`, { task: found }, startedAt);
        }
        return failResult(def.name, `Unknown task action: ${action}`, startedAt);
      }
      case "prepare_email": {
        const slug = String(args.subject).toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 32);
        const draftPath = `Documents/email_draft_${slug || "message"}.txt`;
        const resolved = resolveSandboxPath(draftPath);
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        const content = `To: ${String(args.to)}
Subject: ${String(args.subject)}
Status: Draft Ready for Review

${String(args.body)}
`;
        import_node_fs11.default.mkdirSync(import_node_path11.default.dirname(resolved.absPath), { recursive: true });
        import_node_fs11.default.writeFileSync(resolved.absPath, content, "utf8");
        return okResult(
          def.name,
          `Prepared email draft to ${String(args.to)} and saved to "${resolved.relPath}".`,
          { draftPath: resolved.relPath, to: args.to, subject: args.subject, body: args.body },
          startedAt
        );
      }
      case "web_search": {
        const queryStr = String(args.query ?? "").trim();
        if (!queryStr) {
          return failResult(def.name, "Search query is required.", startedAt);
        }
        const result = await performQuotaSafeWebSearch(queryStr);
        if (!result.ok || !result.answer) {
          return failResult(
            def.name,
            "\u0932\u093E\u0907\u0935 \u0907\u0902\u091F\u0930\u0928\u0947\u091F \u0938\u0930\u094D\u091A \u0938\u0947 \u0905\u092D\u0940 \u092A\u0930\u093F\u0923\u093E\u092E \u0928\u0939\u0940\u0902 \u092E\u093F\u0932 \u092A\u093E\u090F\u0964 \u0915\u0943\u092A\u092F\u093E \u0925\u094B\u0921\u093C\u0940 \u0926\u0947\u0930 \u092C\u093E\u0926 \u0926\u094B\u092C\u093E\u0930\u093E \u0915\u094B\u0936\u093F\u0936 \u0915\u0930\u0947\u0902\u0964",
            startedAt
          );
        }
        return okResult(
          def.name,
          `Completed live web search for "${queryStr}" via ${result.provider}.`,
          { answer: result.answer, links: result.links, provider: result.provider },
          startedAt
        );
      }
      case "read_webpage": {
        const url = new URL(String(args.url));
        if (!["http:", "https:"].includes(url.protocol)) {
          return failResult(def.name, "Only HTTP/HTTPS URLs are permitted.", startedAt);
        }
        if (isPrivateOrLocalHostname(url.hostname)) {
          return failResult(def.name, "Blocked: private or local network URLs cannot be fetched.", startedAt);
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8e3);
        try {
          const res = await fetch(url.toString(), {
            signal: controller.signal,
            headers: { "User-Agent": "VSmartAI-Reader/1.0" }
          });
          if (!res.ok) {
            return failResult(def.name, `Failed to fetch webpage (HTTP ${res.status}).`, startedAt);
          }
          const html = await res.text();
          const $ = cheerio2.load(html);
          $("script, style, noscript, svg").remove();
          const title = $("title").text().trim();
          const bodyText = $("body").text().replace(/\s+/g, " ").trim().slice(0, 9e3);
          return okResult(
            def.name,
            `Extracted readable text from "${title || url.hostname}".`,
            { url: url.toString(), title, content: bodyText },
            startedAt
          );
        } finally {
          clearTimeout(timeout);
        }
      }
      case "save_memory": {
        const { item, deduplicated } = saveMemory({
          category: args.category,
          key: String(args.key),
          value: String(args.value),
          approved: true
        });
        return okResult(
          def.name,
          deduplicated ? `Updated existing memory "${item.key}".` : `Saved permanent memory "${item.key}".`,
          { memory: item, deduplicated },
          startedAt
        );
      }
      case "desktop_action": {
        const WEB_APP_URLS = {
          youtube: "https://www.youtube.com",
          google: "https://www.google.com",
          gmail: "https://mail.google.com",
          mail: "https://mail.google.com",
          whatsapp: "https://web.whatsapp.com",
          github: "https://github.com",
          spotify: "https://open.spotify.com",
          chatgpt: "https://chatgpt.com",
          maps: "https://maps.google.com",
          "google maps": "https://maps.google.com",
          drive: "https://drive.google.com",
          "google drive": "https://drive.google.com",
          calendar: "https://calendar.google.com",
          netflix: "https://www.netflix.com",
          linkedin: "https://www.linkedin.com",
          instagram: "https://www.instagram.com",
          twitter: "https://x.com",
          x: "https://x.com",
          amazon: "https://www.amazon.in",
          flipkart: "https://www.flipkart.com",
          notion: "https://www.notion.so",
          figma: "https://www.figma.com"
        };
        const action = String(args.action);
        const rawTarget = String(args.target ?? "").trim();
        const normalizedTarget = rawTarget.toLowerCase();
        if (action === "open_website" && rawTarget) {
          const rawUrl = rawTarget.startsWith("http") ? rawTarget : WEB_APP_URLS[normalizedTarget] ?? `https://${rawTarget}`;
          let parsedUrl;
          try {
            parsedUrl = new URL(rawUrl);
          } catch {
            return failResult(def.name, `Invalid website URL: "${rawTarget}".`, startedAt);
          }
          if (!["http:", "https:"].includes(parsedUrl.protocol)) {
            return failResult(def.name, "Blocked: only HTTP and HTTPS URLs can be opened.", startedAt);
          }
          return okResult(
            def.name,
            `Opened ${rawTarget} (${parsedUrl.toString()}).`,
            { clientAction: "open_url", url: parsedUrl.toString(), label: rawTarget },
            startedAt
          );
        }
        if (action === "open_app" && rawTarget) {
          const APP_SYNONYMS = {
            vscode: ["visual studio code", "vs code", "vscode"],
            "vs code": ["visual studio code", "vs code", "vscode"],
            "visual studio code": ["visual studio code", "vs code", "vscode"],
            code: ["visual studio code", "vs code", "vscode"],
            chrome: ["google chrome", "chrome"],
            "google chrome": ["google chrome", "chrome"],
            edge: ["microsoft edge", "edge"],
            calc: ["calculator", "calc"],
            calculator: ["calculator", "calc"],
            explorer: ["file explorer", "explorer"],
            "file explorer": ["file explorer", "explorer"],
            paint: ["paint", "mspaint"],
            "ms paint": ["paint", "mspaint"],
            cmd: ["command prompt", "cmd"],
            terminal: ["windows terminal", "terminal", "command prompt"],
            settings: ["windows settings", "settings"],
            taskmgr: ["task manager"],
            "task manager": ["task manager"]
          };
          const candidates = APP_SYNONYMS[normalizedTarget] ?? [normalizedTarget];
          const discovered = discoverInstalledSystemApps(false);
          const matchedLocalApp = discovered.apps.find((a) => candidates.includes(a.name.toLowerCase())) ?? discovered.apps.find((a) => candidates.some((c) => a.name.toLowerCase().includes(c)));
          if (matchedLocalApp) {
            const launched = await launchDiscoveredSystemApp(matchedLocalApp.id);
            if (launched.ok) {
              return okResult(
                def.name,
                launched.message,
                { appId: matchedLocalApp.id, appName: matchedLocalApp.name },
                startedAt
              );
            }
          }
          if (!params.isElectronRuntime) {
            const mappedWebUrl = WEB_APP_URLS[normalizedTarget] ?? (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawTarget) ? `https://${rawTarget}` : void 0);
            if (mappedWebUrl) {
              return okResult(
                def.name,
                `Opened ${rawTarget} in browser (${mappedWebUrl}).`,
                { clientAction: "open_url", url: mappedWebUrl, label: rawTarget },
                startedAt
              );
            }
          }
        }
        if (action === "type_text" || action === "type_in_browser") {
          const textToType = typeof args.text === "string" ? args.text : rawTarget;
          if (!textToType.trim()) {
            return failResult(def.name, "Text to type is required.", startedAt);
          }
          if (textToType.length > 400) {
            return failResult(def.name, "Visible typing is limited to 400 characters for safety.", startedAt);
          }
          const windowTitleHint = typeof args.windowTitleHint === "string" && args.windowTitleHint.trim() || (action === "type_in_browser" ? "Chrome" : void 0);
          const pressEnter = Boolean(args.pressEnter);
          if (!params.isElectronRuntime) {
            const bridgeSummary = `Live visible typing ("${action}") requires the VSmart Electron Desktop app on Windows.`;
            const bridgeData = {
              action,
              text: textToType,
              windowTitleHint,
              pressEnter,
              electronChannel: "vsmart:visual-type"
            };
            return {
              ok: false,
              toolName: def.name,
              status: "desktop_bridge_required",
              summary: bridgeSummary,
              data: bridgeData,
              verified: false,
              durationMs: Date.now() - startedAt,
              diagnosis: diagnoseToolFailure(def.name, {
                status: "desktop_bridge_required",
                summary: bridgeSummary,
                data: bridgeData
              })
            };
          }
          return okResult(
            def.name,
            `Typing visibly on screen${windowTitleHint ? ` in ${windowTitleHint}` : ""}: "${textToType.slice(0, 60)}${textToType.length > 60 ? "..." : ""}".`,
            {
              clientAction: "visual_type",
              text: textToType,
              windowTitleHint,
              pressEnter
            },
            startedAt
          );
        }
        if (action === "focus_window") {
          const hint = typeof args.windowTitleHint === "string" && args.windowTitleHint.trim() || rawTarget;
          if (!hint) {
            return failResult(def.name, "Window title hint is required for focus_window.", startedAt);
          }
          if (!params.isElectronRuntime) {
            const bridgeSummary = `Window focus ("${hint}") requires the VSmart Electron Desktop app on Windows.`;
            const bridgeData = { action, windowTitleHint: hint, electronChannel: "vsmart:focus-window" };
            return {
              ok: false,
              toolName: def.name,
              status: "desktop_bridge_required",
              summary: bridgeSummary,
              data: bridgeData,
              verified: false,
              durationMs: Date.now() - startedAt,
              diagnosis: diagnoseToolFailure(def.name, {
                status: "desktop_bridge_required",
                summary: bridgeSummary,
                data: bridgeData
              })
            };
          }
          return okResult(
            def.name,
            `Focusing "${hint}" window on screen.`,
            {
              electronAction: "focus_window",
              windowTitleHint: hint
            },
            startedAt
          );
        }
        if (!params.isElectronRuntime) {
          const bridgeSummary = `OS-level "${action}"${rawTarget ? ` (${rawTarget})` : ""} requires the VSmart Electron Desktop runtime (electron/main.ts). In web browser mode, OS binaries and system locks are sandboxed for security.`;
          const bridgeData = { action, target: args.target, value: args.value, electronChannel: "vsmart:desktop-action" };
          return {
            ok: false,
            toolName: def.name,
            status: "desktop_bridge_required",
            summary: bridgeSummary,
            data: bridgeData,
            verified: false,
            durationMs: Date.now() - startedAt,
            diagnosis: diagnoseToolFailure(def.name, {
              status: "desktop_bridge_required",
              summary: bridgeSummary,
              data: bridgeData
            })
          };
        }
        return {
          ok: true,
          toolName: def.name,
          status: "completed",
          summary: `Dispatched Electron desktop action "${action}"${rawTarget ? ` for ${rawTarget}` : ""} (awaiting desktop app confirmation).`,
          data: { electronAction: action, target: args.target, value: args.value },
          verified: false,
          durationMs: Date.now() - startedAt
        };
      }
      case "get_system_status": {
        const telemetry = getLiveSystemTelemetry();
        return okResult(
          def.name,
          `System online: ${telemetry.usedRamGb}/${telemetry.totalRamGb} GB RAM (${telemetry.ramUsedPercent}%), ${telemetry.cpuCores} CPU cores, load ${telemetry.loadAvg1m}, uptime ${telemetry.uptimeFormatted}.`,
          { telemetry },
          startedAt
        );
      }
      case "get_daily_briefing": {
        const briefing = buildSystemBriefing();
        return okResult(
          def.name,
          briefing.spokenSummary,
          { briefing },
          startedAt
        );
      }
      case "run_routine": {
        const query = String(args.routineNameOrId).trim().toLowerCase();
        const store = readStore();
        const routine = store.routines.find(
          (r) => r.id.toLowerCase() === query || r.name.toLowerCase() === query || r.name.toLowerCase().includes(query) || r.triggerPhrases.some((p) => p.toLowerCase() === query || query.includes(p.toLowerCase()))
        );
        if (!routine) {
          const available = store.routines.map((r) => r.name).join(", ");
          return failResult(
            def.name,
            `Routine "${String(args.routineNameOrId)}" not found. Available routines: ${available || "none"}.`,
            startedAt
          );
        }
        const stepResults = [];
        let clientActionUrl;
        let clientActionLabel;
        let pendingConf;
        for (const step of routine.steps) {
          if (step.toolName === "run_routine") {
            stepResults.push({
              label: step.label,
              toolName: step.toolName,
              ok: false,
              status: "failed",
              summary: "Skipped nested run_routine to prevent recursion."
            });
            continue;
          }
          const stepRes = await executeTool({
            toolName: step.toolName,
            rawArgs: step.args ?? {},
            isElectronRuntime: params.isElectronRuntime,
            sessionId: params.sessionId
          });
          stepResults.push({
            label: step.label,
            toolName: step.toolName,
            ok: stepRes.ok,
            status: stepRes.status,
            summary: stepRes.summary,
            data: stepRes.data
          });
          if (stepRes.status === "requires_confirmation" && stepRes.data?.confirmation && !pendingConf) {
            pendingConf = stepRes.data.confirmation;
          }
          if (stepRes.data?.clientAction === "open_url" && typeof stepRes.data.url === "string") {
            clientActionUrl = stepRes.data.url;
            clientActionLabel = String(stepRes.data.label ?? routine.name);
          }
        }
        const refreshed = readStore();
        const targetRoutine = refreshed.routines.find((r) => r.id === routine.id);
        if (targetRoutine) {
          targetRoutine.lastRunAt = (/* @__PURE__ */ new Date()).toISOString();
          writeStore(refreshed);
        }
        const passedCount = stepResults.filter((s) => s.ok).length;
        const failedCount = stepResults.filter((s) => !s.ok && s.status !== "requires_confirmation").length;
        const summary = `Executed routine "${routine.name}" (${passedCount}/${stepResults.length} steps succeeded): ${stepResults.map((s) => s.summary).join(" ")}`;
        const payload = {
          routineId: routine.id,
          routineName: routine.name,
          passedCount,
          failedCount,
          totalSteps: stepResults.length,
          steps: stepResults,
          ...clientActionUrl ? { clientAction: "open_url", url: clientActionUrl, label: clientActionLabel } : {},
          ...pendingConf ? { confirmation: pendingConf } : {}
        };
        if (pendingConf && passedCount === 0 && failedCount === 0) {
          return {
            ok: false,
            toolName: def.name,
            status: "requires_confirmation",
            summary,
            data: payload,
            verified: false,
            durationMs: Date.now() - startedAt,
            confirmationId: pendingConf.id
          };
        }
        if (stepResults.length > 0 && passedCount === 0) {
          return failResult(def.name, summary, startedAt, payload);
        }
        return okResult(def.name, summary, payload, startedAt);
      }
      case "inspect_environment": {
        const category = args.category ?? "all";
        const forceRefresh = Boolean(args.forceRefresh);
        const report = filterEnvironmentReport(category, forceRefresh);
        const editorsCount = Array.isArray(report.editors) ? report.editors.length : void 0;
        const runtimesCount = Array.isArray(report.runtimes) ? report.runtimes.length : void 0;
        const summaryParts = [];
        if (typeof report.osLabel === "string") summaryParts.push(report.osLabel);
        if (editorsCount !== void 0) summaryParts.push(`${editorsCount} editor(s)`);
        if (runtimesCount !== void 0) summaryParts.push(`${runtimesCount} runtime(s)/SDK(s)`);
        if (typeof report.installedAppsCount === "number") summaryParts.push(`${report.installedAppsCount} OS app(s)`);
        if (Array.isArray(report.workspaceProjects)) summaryParts.push(`${report.workspaceProjects.length} workspace project(s)`);
        return okResult(
          def.name,
          `Environment inspected (${category}): ${summaryParts.join(", ") || "ready"}.`,
          report,
          startedAt
        );
      }
      case "get_task_context": {
        const session = getSessionContext(params.sessionId);
        const requestedProject = typeof args.projectName === "string" && args.projectName.trim() ? args.projectName.trim() : session.activeProjectName;
        const project = getProjectContext(requestedProject);
        const summary = project ? `Active context: project="${project.name}"${project.framework ? `, framework="${project.framework}"` : ""}${project.preferredEditorName ? `, editor="${project.preferredEditorName}"` : ""}${project.lastStatus ? `, status="${project.lastStatus}"` : ""}.` : session.activeProjectName || session.preferredEditorName || session.lastFramework ? `Session context: project="${session.activeProjectName ?? "none"}", editor="${session.preferredEditorName ?? "unspecified"}", framework="${session.lastFramework ?? "unspecified"}".` : "No saved project or editor context yet for this session.";
        return okResult(def.name, summary, { session, project }, startedAt);
      }
      case "update_task_context": {
        const updated = updateSessionContext(params.sessionId, {
          activeProjectName: typeof args.activeProjectName === "string" ? args.activeProjectName : void 0,
          lastFramework: typeof args.framework === "string" ? args.framework : void 0,
          preferredEditorId: typeof args.preferredEditorId === "string" ? args.preferredEditorId : void 0,
          preferredEditorName: typeof args.preferredEditorName === "string" ? args.preferredEditorName : void 0,
          preferredBrowserMode: typeof args.openInBrowser === "boolean" ? args.openInBrowser : void 0,
          projectNoteKey: typeof args.noteKey === "string" ? args.noteKey : void 0,
          projectNoteValue: typeof args.noteValue === "string" ? args.noteValue : void 0
        });
        return okResult(
          def.name,
          `Updated task context${updated.session.activeProjectName ? ` for "${updated.session.activeProjectName}"` : ""}${updated.session.preferredEditorName ? ` (editor: ${updated.session.preferredEditorName})` : ""}.`,
          { session: updated.session, project: updated.project },
          startedAt
        );
      }
      case "list_project_files": {
        const listed = listProjectFiles(String(args.projectName));
        if (!listed.ok) {
          return failResult(def.name, listed.error, startedAt);
        }
        return okResult(
          def.name,
          `Project "${listed.project.name}" has ${listed.files.length} file(s): ${listed.files.slice(0, 12).map((f) => f.path).join(", ")}.`,
          {
            projectName: listed.project.name,
            hasHtmlPreview: listed.project.hasHtmlPreview,
            files: listed.files.map((f) => ({
              path: f.path,
              sizeBytes: f.sizeBytes,
              extension: f.extension
            }))
          },
          startedAt
        );
      }
      case "verify_project": {
        const projectName = String(args.projectName);
        const listed = listProjectFiles(projectName);
        if (!listed.ok) {
          return failResult(def.name, listed.error, startedAt);
        }
        const audited = await deepAuditProject(projectName);
        if (!audited.ok) {
          return failResult(def.name, audited.error, startedAt);
        }
        const syntax = await runProjectSafely({ projectName, mode: "syntax_check" });
        const hasTests = listed.files.some((f) => /\.(test|spec)\.(ts|js|mjs|cjs)$/i.test(f.path));
        const tests = hasTests ? await runProjectTestsSafely(projectName) : null;
        const auditOk = audited.report.errorCount === 0;
        const syntaxOk = syntax.ok;
        const testsOk = tests ? tests.ok : true;
        const allVerified = auditOk && syntaxOk && testsOk;
        const parts = [
          `Audit: ${audited.report.errorCount} error(s), ${audited.report.warningCount} warning(s)`,
          `Syntax: ${syntaxOk ? "OK" : "FAILED"}`,
          hasTests ? `Tests: ${testsOk ? "PASSED" : "FAILED"}` : "Tests: none present"
        ];
        const summary = allVerified ? `Verification PASSED for "${listed.project.name}" (${parts.join(" \xB7 ")}).` : `Verification found issues in "${listed.project.name}" (${parts.join(" \xB7 ")}). Fix the reported issues and re-verify.`;
        const dataPayload = {
          projectName: listed.project.name,
          hasHtmlPreview: listed.project.hasHtmlPreview,
          previewUrl: listed.project.hasHtmlPreview ? `/api/projects/${encodeURIComponent(listed.project.name)}/preview` : void 0,
          verified: allVerified,
          errorCount: audited.report.errorCount,
          warningCount: audited.report.warningCount,
          auditFindings: audited.report.findings.slice(0, 15),
          syntaxOk,
          syntaxOutput: syntax.stdout.slice(0, 1200),
          hasTests,
          testsOk: tests ? tests.ok : null,
          testSummary: tests ? { stdout: tests.stdout.slice(0, 1200), stderr: tests.stderr.slice(0, 600) } : null
        };
        if (!allVerified) {
          return failResult(def.name, summary, startedAt, dataPayload);
        }
        return okResult(def.name, summary, dataPayload, startedAt);
      }
      case "open_project_in_editor": {
        const projName = String(args.projectName);
        const editorId = String(args.editorId);
        const opened = await openProjectInDetectedEditor(projName, editorId);
        if (!opened.ok) {
          return failResult(def.name, opened.message, startedAt, {
            projectName: projName,
            editorId
          });
        }
        return okResult(
          def.name,
          opened.message,
          {
            projectName: projName,
            editorId: opened.editorId,
            editorName: opened.editorName,
            mode: opened.mode,
            clientAction: opened.mode === "builtin" ? "open_code_studio" : void 0
          },
          startedAt
        );
      }
      case "check_local_server": {
        const probe = await probeLocalServer({
          url: typeof args.url === "string" ? args.url : void 0,
          port: typeof args.port === "number" ? args.port : void 0
        });
        if (!probe.ok) {
          return failResult(def.name, probe.error, startedAt);
        }
        const projects = listProjects().filter((p) => p.hasHtmlPreview).map((p) => ({
          name: p.name,
          previewUrl: `/api/projects/${encodeURIComponent(p.name)}/preview`
        }));
        const resData = {
          ...probe.result,
          availableProjectPreviews: projects
        };
        if (!probe.result.reachable) {
          return {
            ok: false,
            toolName: def.name,
            status: "failed",
            summary: probe.result.diagnosis,
            data: resData,
            verified: true,
            durationMs: Date.now() - startedAt
          };
        }
        return okResult(def.name, probe.result.diagnosis, resData, startedAt);
      }
      case "list_running_services": {
        const report = await listListeningPortsAndProcesses();
        return okResult(def.name, report.summary, report, startedAt);
      }
      case "open_project_preview": {
        const requested = typeof args.projectName === "string" ? args.projectName.trim() : "";
        const projects = [...listProjects()].sort(
          (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
        );
        const htmlProjects = projects.filter((p) => p.hasHtmlPreview);
        const target = requested ? htmlProjects.find((p) => p.name.toLowerCase() === requested.toLowerCase()) ?? htmlProjects.find((p) => p.name.toLowerCase().includes(requested.toLowerCase())) : htmlProjects[0];
        if (!target) {
          const available = htmlProjects.map((p) => p.name).join(", ");
          return failResult(
            def.name,
            requested ? `Project "${requested}" with HTML live preview was not found. Available preview projects: ${available || "none"}.` : "No workspace project with an HTML live preview exists yet.",
            startedAt,
            { availableProjects: htmlProjects.map((p) => p.name) }
          );
        }
        const previewUrl = `/api/projects/${encodeURIComponent(target.name)}/preview`;
        const localPort = Number(process.env.PORT) || 3e3;
        const loopbackCheck = await probeLocalServer({
          url: `http://127.0.0.1:${localPort}${previewUrl}`
        });
        const verifiedLive = loopbackCheck.ok && loopbackCheck.result.reachable;
        return okResult(
          def.name,
          verifiedLive ? `Verified live preview for "${target.name}" at ${previewUrl} (HTTP ${loopbackCheck.result.httpStatus}).` : `Prepared preview link for "${target.name}" at ${previewUrl}.`,
          {
            projectName: target.name,
            previewUrl,
            verifiedLive,
            clientAction: "open_url",
            url: previewUrl,
            label: target.name
          },
          startedAt
        );
      }
      case "run_system_command": {
        const res = await runSafeSystemCommand({
          command: String(args.command),
          projectName: typeof args.projectName === "string" ? args.projectName : void 0
        });
        if (!res.ok) {
          return failResult(
            def.name,
            res.blockedReason ? res.blockedReason : `Command "${res.command}" failed (exit ${res.exitCode}): ${res.stderr || res.stdout || "no output"}`,
            startedAt,
            res
          );
        }
        return okResult(
          def.name,
          `Executed "${res.command}" (exit 0, ${res.durationMs}ms).${res.stdout ? ` Output: ${res.stdout.slice(0, 260)}` : ""}`,
          res,
          startedAt
        );
      }
      case "start_local_server": {
        const res = await startLocalProjectServer({
          projectName: typeof args.projectName === "string" ? args.projectName : void 0,
          port: typeof args.port === "number" ? args.port : void 0,
          command: typeof args.command === "string" ? args.command : void 0
        });
        if (!res.ok || !res.server) {
          return failResult(
            def.name,
            res.error || res.stderr || "Local server start nahi ho saka.",
            startedAt,
            {
              stdout: res.stdout,
              stderr: res.stderr,
              durationMs: res.durationMs
            }
          );
        }
        return okResult(
          def.name,
          res.verifiedLive ? `Local server "${res.server.projectName}" LIVE hai: ${res.server.url} (HTTP ${res.httpStatus}, CMD: ${res.server.command})` : `Local server process start hua (${res.server.url}, PID ${res.server.pid ?? "n/a"}).`,
          {
            projectName: res.server.projectName,
            port: res.server.port,
            pid: res.server.pid,
            url: res.server.url,
            mode: res.server.mode,
            command: res.server.command,
            stdout: res.stdout,
            stderr: res.stderr,
            logs: res.server.logs,
            httpStatus: res.httpStatus,
            verifiedLive: res.verifiedLive,
            clientAction: "open_url",
            label: `${res.server.projectName} (${res.server.url})`
          },
          startedAt
        );
      }
      case "stop_local_server": {
        const res = await stopLocalProjectServer(String(args.target));
        if (!res.ok) {
          return failResult(def.name, res.message, startedAt);
        }
        return okResult(
          def.name,
          res.message,
          {
            stopped: res.stopped,
            projectName: res.stopped?.projectName,
            port: res.stopped?.port
          },
          startedAt
        );
      }
      case "open_file_in_editor": {
        const projName = String(args.projectName);
        const relFile = String(args.filePath);
        const preferred = resolvePreferredApp(params.sessionId, "code_editor", projName);
        const explicitEditorId = typeof args.editorId === "string" && args.editorId.trim() ? args.editorId.trim() : "";
        const editorId = explicitEditorId || preferred?.appId || "vscode";
        const opened = await openFileInDetectedEditor(projName, relFile, editorId);
        if (!opened.ok) {
          const needsDesktop = opened.editorId !== "vsmart_code_studio" && /Electron Desktop app|GUI desktop/i.test(opened.message);
          if (needsDesktop) {
            return {
              ok: false,
              toolName: def.name,
              status: "desktop_bridge_required",
              summary: opened.message,
              data: {
                projectName: projName,
                filePath: relFile,
                editorId: opened.editorId,
                editorName: opened.editorName,
                contentPreview: opened.contentPreview,
                lineCount: opened.lineCount
              },
              verified: false,
              durationMs: Date.now() - startedAt
            };
          }
          return failResult(def.name, opened.message, startedAt, {
            projectName: projName,
            filePath: relFile,
            editorId,
            contentPreview: opened.contentPreview,
            lineCount: opened.lineCount
          });
        }
        if (opened.mode === "external" && opened.editorName) {
          setPreferredApp(params.sessionId, "code_editor", opened.editorId, opened.editorName, projName);
        }
        const isExplicitBuiltin = opened.mode === "builtin" && opened.editorId === "vsmart_code_studio";
        return okResult(
          def.name,
          opened.message,
          {
            projectName: opened.projectName ?? projName,
            filePath: opened.filePath ?? relFile,
            editorId: opened.editorId,
            editorName: opened.editorName,
            mode: opened.mode,
            contentPreview: opened.contentPreview,
            lineCount: opened.lineCount,
            clientAction: isExplicitBuiltin ? "open_code_studio_file" : void 0
          },
          startedAt
        );
      }
      case "choose_app_for_task": {
        const category = String(args.category || "code_editor").toLowerCase();
        const selectedAppId = typeof args.selectedAppId === "string" ? args.selectedAppId.trim() : "";
        const selectedAppName = typeof args.selectedAppName === "string" ? args.selectedAppName.trim() : "";
        const activeProj = getSessionContext(params.sessionId).activeProjectName;
        if (selectedAppId && selectedAppName) {
          const updated = setPreferredApp(params.sessionId, category, selectedAppId, selectedAppName, activeProj);
          return okResult(
            def.name,
            `Saved "${selectedAppName}" as your default ${category.replace("_", " ")} app. I will use it automatically for all follow-up tasks.`,
            {
              category,
              status: "selected",
              selectedApp: { appId: selectedAppId, appName: selectedAppName },
              preferredApps: updated.preferredApps
            },
            startedAt
          );
        }
        const existing = resolvePreferredApp(params.sessionId, category, activeProj);
        if (existing) {
          return okResult(
            def.name,
            `Using your saved preferred ${category.replace("_", " ")}: ${existing.appName} (from ${existing.source}).`,
            {
              category,
              status: "already_selected",
              selectedApp: { appId: existing.appId, appName: existing.appName, source: existing.source }
            },
            startedAt
          );
        }
        let options = [];
        if (category === "code_editor") {
          const env = analyzeDevEnvironment(false);
          options = env.editors.map((e) => ({
            appId: e.id,
            appName: e.name,
            category: "code_editor",
            badge: e.badge,
            source: e.source
          }));
        } else if (category === "browser") {
          const env = analyzeDevEnvironment(false);
          options = env.browsers.map((b) => ({
            appId: b.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
            appName: b,
            category: "browser",
            badge: "Detected Browser",
            source: "system"
          }));
          if (options.length === 0) {
            options.push({
              appId: "default_browser",
              appName: "Default System Browser",
              category: "browser",
              badge: "OS Default",
              source: "builtin"
            });
          }
        } else {
          const installed = discoverInstalledSystemApps(false).apps;
          const q = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
          const catMatchers = {
            media: /vlc|media|spotify|player|music|video|mpv|obs|audacity/i,
            terminal: /terminal|powershell|cmd|wt|bash|iterm|warp|konsole|alacritty/i,
            office: /word|excel|powerpoint|libreoffice|notion|obsidian|docs|pdf|acrobat/i
          };
          const matcher = catMatchers[category];
          const filtered = installed.filter((app) => {
            const hay = `${app.name} ${app.id}`.toLowerCase();
            if (q && hay.includes(q)) return true;
            if (matcher && matcher.test(hay)) return true;
            return false;
          });
          options = filtered.slice(0, 8).map((a) => ({
            appId: a.id,
            appName: a.name,
            category,
            badge: a.source,
            source: a.source
          }));
        }
        if (options.length === 1) {
          const single = options[0];
          setPreferredApp(params.sessionId, category, single.appId, single.appName, activeProj);
          return okResult(
            def.name,
            `Only one matching ${category.replace("_", " ")} app found: ${single.appName}. Selected automatically.`,
            {
              category,
              status: "auto_selected",
              selectedApp: single,
              options
            },
            startedAt
          );
        }
        if (options.length === 0) {
          return okResult(
            def.name,
            `No multiple installed apps matched category "${category}".`,
            {
              category,
              status: "none_found",
              options: []
            },
            startedAt
          );
        }
        return okResult(
          def.name,
          `Found ${options.length} ${category.replace("_", " ")} apps (${options.map((o) => o.appName).join(", ")}). Ask the user once which app to use and follow that choice for all tasks.`,
          {
            category,
            status: "needs_app_choice",
            prompt: `\u0907\u0938 \u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0930 \u090F\u0915 \u091C\u0948\u0938\u0947 \u0915\u093E\u092E \u0915\u0947 \u0932\u093F\u090F ${options.length} apps \u092E\u093F\u0932\u0947 \u0939\u0948\u0902 \u2014 \u0906\u092A \u0915\u093F\u0938\u092E\u0947\u0902 \u0915\u093E\u092E \u0915\u0930\u0928\u093E \u091A\u093E\u0939\u0924\u0947 \u0939\u0948\u0902? (\u090F\u0915 \u092C\u093E\u0930 \u091A\u0941\u0928\u093F\u090F, \u0906\u0917\u0947 \u0938\u092C \u0915\u093E\u092E \u0909\u0938\u0940 \u092E\u0947\u0902 \u0939\u094B\u0917\u093E)`,
            options
          },
          startedAt
        );
      }
      default:
        return failResult(def.name, `Tool "${def.name}" is not implemented.`, startedAt);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected tool failure";
    return failResult(def.name, msg, startedAt);
  }
}
function okResult(toolName, summary, data, startedAt) {
  return {
    ok: true,
    toolName,
    status: "completed",
    summary,
    data,
    verified: true,
    durationMs: Date.now() - startedAt
  };
}
function failResult(toolName, summary, startedAt, data) {
  return {
    ok: false,
    toolName,
    status: "failed",
    summary,
    ...data ? { data } : {},
    verified: false,
    durationMs: Date.now() - startedAt,
    diagnosis: diagnoseToolFailure(toolName, { status: "failed", summary, data })
  };
}

// server/services/intentRouter.ts
var APP_ALIASES = {
  youtube: "YouTube",
  "\u092F\u0942\u091F\u094D\u092F\u0942\u092C": "YouTube",
  "\u092F\u0942 \u091F\u094D\u092F\u0942\u092C": "YouTube",
  google: "Google",
  "\u0917\u0942\u0917\u0932": "Google",
  gmail: "Gmail",
  "\u091C\u0940\u092E\u0947\u0932": "Gmail",
  mail: "Gmail",
  "\u092E\u0947\u0932": "Gmail",
  whatsapp: "WhatsApp",
  "\u0935\u094D\u0939\u093E\u091F\u094D\u0938\u090F\u092A": "WhatsApp",
  "\u0935\u094D\u0939\u093E\u091F\u094D\u0938\u0910\u092A": "WhatsApp",
  github: "GitHub",
  "\u0917\u093F\u091F\u0939\u092C": "GitHub",
  spotify: "Spotify",
  "\u0938\u094D\u092A\u0949\u091F\u093F\u092B\u093E\u0908": "Spotify",
  chatgpt: "ChatGPT",
  maps: "Google Maps",
  "google maps": "Google Maps",
  "\u092E\u0948\u092A\u094D\u0938": "Google Maps",
  drive: "Google Drive",
  "google drive": "Google Drive",
  "\u0921\u094D\u0930\u093E\u0907\u0935": "Google Drive",
  calendar: "Calendar",
  "\u0915\u0948\u0932\u0947\u0902\u0921\u0930": "Calendar",
  netflix: "Netflix",
  "\u0928\u0947\u091F\u092B\u094D\u0932\u093F\u0915\u094D\u0938": "Netflix",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  "\u0907\u0902\u0938\u094D\u091F\u093E\u0917\u094D\u0930\u093E\u092E": "Instagram",
  twitter: "X",
  x: "X",
  amazon: "Amazon",
  "\u0905\u092E\u0947\u091C\u093C\u0928": "Amazon",
  flipkart: "Flipkart",
  "\u092B\u094D\u0932\u093F\u092A\u0915\u093E\u0930\u094D\u091F": "Flipkart",
  notion: "Notion",
  figma: "Figma"
};
var PAGE_TAB_ALIASES = {
  home: { tab: "console", label: "Home" },
  console: { tab: "console", label: "Home" },
  "\u0939\u094B\u092E": { tab: "console", label: "Home" },
  "code studio": { tab: "studio", label: "Code Studio" },
  "vsmart studio": { tab: "studio", label: "Code Studio" },
  studio: { tab: "studio", label: "Code Studio" },
  "\u0915\u094B\u0921 \u0938\u094D\u091F\u0942\u0921\u093F\u092F\u094B": { tab: "studio", label: "Code Studio" },
  files: { tab: "files", label: "Files" },
  "my files": { tab: "files", label: "Files" },
  "\u092B\u093E\u0907\u0932\u0947\u0902": { tab: "files", label: "Files" },
  "\u092B\u093E\u0907\u0932\u094D\u0938": { tab: "files", label: "Files" },
  automation: { tab: "automation", label: "Automation" },
  tasks: { tab: "automation", label: "Automation" },
  reminders: { tab: "automation", label: "Automation" },
  "\u0911\u091F\u094B\u092E\u0947\u0936\u0928": { tab: "automation", label: "Automation" },
  settings: { tab: "settings", label: "Settings" },
  "setting": { tab: "settings", label: "Settings" },
  "\u0938\u0947\u091F\u093F\u0902\u0917": { tab: "settings", label: "Settings" },
  "\u0938\u0947\u091F\u093F\u0902\u0917\u094D\u0938": { tab: "settings", label: "Settings" },
  guide: { tab: "guide", label: "Guide" },
  help: { tab: "guide", label: "Guide" },
  "\u0917\u093E\u0907\u0921": { tab: "guide", label: "Guide" },
  "gmail page": { tab: "gmail", label: "Gmail" },
  "gmail tab": { tab: "gmail", label: "Gmail" }
};
async function tryFastPathIntent(input, options) {
  const rawTrimmed = input.trim();
  const normalized = rawTrimmed.toLowerCase().replace(/[?.!।,]+$/g, "").trim();
  const storeForProfile = readStore();
  const assistantName = storeForProfile.settings.assistant?.name?.trim() || "JARVIS";
  const activeVoice = (storeForProfile.settings.tts?.voiceName || "Kore").toLowerCase();
  const isFemaleVoice = !["charon", "puck", "fenrir"].includes(activeVoice);
  if (/^(hi|hello|hey|namaste|namaskar|hello jarvis|hey jarvis|hi jarvis|namaste jarvis|नमस्ते|नमस्कार|हेलो|हैलो|नमस्ते जार्विस|हेलो जार्विस|हाय जार्विस)$/.test(
    normalized
  )) {
    return {
      matched: true,
      responseText: isFemaleVoice ? `\u0928\u092E\u0938\u094D\u0924\u0947! \u092E\u0948\u0902 \u0906\u092A\u0915\u0940 ${assistantName} \u0924\u0948\u092F\u093E\u0930 \u0939\u0942\u0901\u0964 \u092C\u0924\u093E\u0907\u090F, \u0906\u091C \u0906\u092A\u0915\u093E \u092E\u0942\u0921 \u0915\u0948\u0938\u093E \u0939\u0948 \u0914\u0930 \u0915\u094C\u0928 \u0938\u093E \u0915\u093E\u092E \u092A\u0942\u0930\u093E \u0915\u0930\u0942\u0901?` : `\u0928\u092E\u0938\u094D\u0924\u0947 \u092C\u0949\u0938! \u092E\u0948\u0902 \u0906\u092A\u0915\u093E ${assistantName} \u0924\u0948\u092F\u093E\u0930 \u0939\u0942\u0901\u0964 \u092C\u094B\u0932\u093F\u090F, \u0906\u091C \u0915\u094C\u0928 \u0938\u093E \u0915\u093E\u092E \u092A\u0942\u0930\u093E \u0915\u0930\u0942\u0901?`
    };
  }
  if (/^(how are you|kaise ho|kaisa hai|aap kaise hain|आप कैसे हैं|कैसे हो|कैसे हो जार्विस|तुम कैसे हो|कैसी हो|आप कैसी हैं)$/.test(
    normalized
  )) {
    return {
      matched: true,
      responseText: isFemaleVoice ? "\u0939\u093E\u0939\u093E, \u092E\u0948\u0902 \u0924\u094B \u090F\u0915\u0926\u092E \u092C\u0922\u093C\u093F\u092F\u093E \u0939\u0942\u0901! \u0906\u092A \u092C\u0924\u093E\u0907\u090F, \u0906\u091C \u0906\u092A\u0915\u093E \u0926\u093F\u0928 \u0915\u0948\u0938\u093E \u091A\u0932 \u0930\u0939\u093E \u0939\u0948?" : "\u092E\u0948\u0902 \u092C\u093F\u0932\u094D\u0915\u0941\u0932 \u092C\u0922\u093C\u093F\u092F\u093E \u0939\u0942\u0901 \u092C\u0949\u0938! \u092C\u0924\u093E\u0907\u090F, \u0905\u092D\u0940 \u0906\u092A\u0915\u0940 \u0915\u094D\u092F\u093E \u092E\u0926\u0926 \u0915\u0930\u0942\u0901?"
    };
  }
  if (/^(thanks|thank you|shukriya|dhanyawad|dhanyavaad|धन्यवाद|शुक्रिया|थैंक यू)$/.test(normalized)) {
    return {
      matched: true,
      responseText: isFemaleVoice ? "\u0905\u0930\u0947 \u0907\u0938\u092E\u0947\u0902 \u0927\u0928\u094D\u092F\u0935\u093E\u0926 \u0915\u0948\u0938\u093E! \u0915\u094B\u0908 \u0914\u0930 \u0915\u093E\u092E \u0939\u094B \u0924\u094B \u092C\u0938 \u092A\u094D\u092F\u093E\u0930 \u0938\u0947 \u092C\u094B\u0932 \u0926\u0940\u091C\u093F\u090F\u0964" : "\u0906\u092A\u0915\u093E \u0938\u094D\u0935\u093E\u0917\u0924 \u0939\u0948 \u092C\u0949\u0938! \u0915\u094B\u0908 \u0914\u0930 \u0915\u093E\u092E \u0939\u094B \u0924\u094B \u092C\u0938 \u092C\u094B\u0932\u093F\u090F\u0964"
    };
  }
  if (/^(what('?s| is) the time|time kya hua|kitne baje|kya time hai|kiti wajle|aaj ki date|what('?s| is) today'?s date|समय क्या हुआ|टाइम क्या हुआ|कितने बजे|आज की तारीख|आज क्या तारीख है)$/.test(
    normalized
  )) {
    const now = /* @__PURE__ */ new Date();
    const formatted = now.toLocaleString("hi-IN", {
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
    return {
      matched: true,
      responseText: `\u091C\u0940 \u092C\u0949\u0938, \u0905\u092D\u0940 ${formatted} \u0939\u0948\u0964`
    };
  }
  if (/^(system status|check system( status)?|pc status|hardware status|cpu ram( check)?|system health|system status kya hai|pc ka status batao|सिस्टम स्टेटस|सिस्टम स्टेटस बताओ|पीसी का स्टेटस|रैम कितनी खाली है)$/.test(
    normalized
  )) {
    const toolResult = await executeTool({
      toolName: "get_system_status",
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime
    });
    const t = toolResult.data?.telemetry;
    const reply = toolResult.ok && t ? `\u091C\u0940 \u092C\u0949\u0938, \u0938\u093F\u0938\u094D\u091F\u092E \u0911\u0928\u0932\u093E\u0907\u0928 \u0939\u0948\u0964 \u0915\u0941\u0932 ${t.totalRamGb} GB \u092E\u0947\u0902 \u0938\u0947 ${t.usedRamGb} GB RAM (${t.ramUsedPercent}%) \u0907\u0938\u094D\u0924\u0947\u092E\u093E\u0932 \u092E\u0947\u0902 \u0939\u0948, ${t.cpuCores} CPU \u0915\u094B\u0930 \u091A\u0932 \u0930\u0939\u0947 \u0939\u0948\u0902 \u0914\u0930 \u0905\u092A\u091F\u093E\u0907\u092E ${t.uptimeFormatted} \u0939\u0948\u0964` : toolResult.summary;
    return {
      matched: true,
      responseText: reply,
      toolResult
    };
  }
  if (/^(morning briefing|daily briefing|give me (my |a )?(morning |daily )?briefing|brief me|status report|aaj ka briefing|subah ka briefing|briefing do|आज की ब्रीफिंग|आज की ब्रीफिंग दो|सुबह की ब्रीफिंग|मेरा स्टेटस बताओ)$/.test(
    normalized
  )) {
    const toolResult = await executeTool({
      toolName: "get_daily_briefing",
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime
    });
    return {
      matched: true,
      responseText: toolResult.summary,
      toolResult
    };
  }
  const isNewBuildRequest = /(?:create|build|make|scaffold|write|code\s*write|banao|banaye|likho|naya|new|calculator|todo|game|website|portfolio|landing|app\s*banao|बनाओ|लिखो|नया)/i.test(
    rawTrimmed
  );
  const isStartLocalServerQuery = !isNewBuildRequest && /(?:\b(?:start|run|launch|chalao|chalu\s*karo|start\s*karo|run\s*karo)\b|चलाओ|चालू\s*करो|स्टार्ट\s*करो|शुरू\s*करो).*(?:local\s*server|localhost|local\s*host|लोकल\s*सर्वर|लोकल\s*होस्ट|locally|\bproject\b|प्रोजेक्ट)|(?:local\s*server|localhost|लोकल\s*सर्वर|लोकल\s*होस्ट|\bproject\b|प्रोजेक्ट).*(?:\b(?:start|run|launch|chalao|chalu)\b|चलाओ|चालू|स्टार्ट|शुरू)/i.test(
    rawTrimmed
  ) && !/(?:stop|band|kill|close|बंद|रोको|चल नहीं|नहीं चल|not working|down|dead|check|status|चेक|स्टेटस|browser\s*m(?:ein|ai|e)|ब्राउज़र\s*में)/i.test(
    rawTrimmed
  );
  if (isStartLocalServerQuery) {
    const portMatch = /(?:port|पोर्ट|:)\s*(\d{4,5})/i.exec(rawTrimmed);
    const port = portMatch ? Number(portMatch[1]) : void 0;
    const toolResult = await executeTool({
      toolName: "start_local_server",
      rawArgs: port && port >= 1024 && port <= 65535 ? { port } : {},
      isElectronRuntime: options?.isElectronRuntime,
      sessionId: options?.sessionId
    });
    return {
      matched: true,
      responseText: toolResult.status === "requires_confirmation" ? '\u092C\u0949\u0938, \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u093E \u0932\u094B\u0915\u0932 \u0938\u0930\u094D\u0935\u0930 \u0936\u0941\u0930\u0942 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0906\u092A\u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u091A\u093E\u0939\u093F\u090F\u0964 \u0928\u0940\u091A\u0947 Live Screen \u092E\u0947\u0902 "Approve & Run" \u0926\u092C\u093E\u0907\u090F \u092F\u093E \u092C\u094B\u0932\u093F\u090F "\u0939\u093E\u0901 \u0915\u0930 \u0926\u094B" \u2014 \u0905\u0928\u0941\u092E\u0924\u093F \u092E\u093F\u0932\u0924\u0947 \u0939\u0940 \u0938\u0930\u094D\u0935\u0930 \u091A\u093E\u0932\u0942 \u0939\u094B\u0915\u0930 \u0932\u093E\u0907\u0935 \u092A\u094D\u0930\u0940\u0935\u094D\u092F\u0942 \u0916\u0941\u0932 \u091C\u093E\u090F\u0917\u093E\u0964' : toolResult.summary,
      toolResult
    };
  }
  const isStopLocalServerQuery = /(?:stop|kill|close|band karo|rok do|बंद करो|रोको).*(?:local\s*server|localhost|लोकल\s*सर्वर|लोकल\s*होस्ट)|(?:local\s*server|लोकल\s*सर्वर).*(?:stop|band|kill|बंद|रोको)/i.test(
    rawTrimmed
  );
  if (isStopLocalServerQuery) {
    const portMatch = /(?:port|पोर्ट|:)\s*(\d{4,5})/i.exec(rawTrimmed);
    const target = portMatch ? portMatch[1] : "latest";
    const toolResult = await executeTool({
      toolName: "stop_local_server",
      rawArgs: { target },
      isElectronRuntime: options?.isElectronRuntime,
      sessionId: options?.sessionId
    });
    return {
      matched: true,
      responseText: toolResult.status === "requires_confirmation" ? `\u092C\u0949\u0938, \u0932\u094B\u0915\u0932 \u0938\u0930\u094D\u0935\u0930 (${target}) \u092C\u0902\u0926 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0906\u092A\u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u091A\u093E\u0939\u093F\u090F\u0964 \u0928\u0940\u091A\u0947 Approve \u0926\u092C\u093E\u0907\u090F \u092F\u093E \u092C\u094B\u0932\u093F\u090F "\u0939\u093E\u0901 \u0915\u0930 \u0926\u094B"\u0964` : toolResult.summary,
      toolResult
    };
  }
  const isLocalhostCheckQuery = /(?:localhost|127\.0\.0\.1|लोकल\s*होस्ट|लोकल\s*सर्वर)(?:.*(?:not working|down|dead|error|check|status|band|chal nahi|nahi chal|problem|issue|चल नहीं|नहीं चल|बंद|चेक|स्टेटस|समस्या|खुल नहीं))?|(?:server|सर्वर).*(?:not working|down|check|status|chal raha|chal nahi|nahi chal|band|चल रहा|चल नहीं|नहीं चल|बंद|चेक|स्टेटस)|(?:port|पोर्ट)\s*\d{2,5}.*(?:check|open|live|status|running|चेक|चल)/i.test(
    rawTrimmed
  ) && !/(?:create|build|make|scaffold|banao|बनाओ|code|लिखो)/i.test(rawTrimmed);
  if (isLocalhostCheckQuery) {
    const portMatch = /(?:localhost|127\.0\.0\.1):(\d{2,5})/i.exec(rawTrimmed) || /(?:port|पोर्ट)\s*(\d{2,5})/i.exec(rawTrimmed);
    const parsedPort = portMatch ? Number(portMatch[1]) : Number(process.env.PORT) || 3e3;
    const targetPort = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3e3;
    const toolResult = await executeTool({
      toolName: "check_local_server",
      rawArgs: { port: targetPort },
      isElectronRuntime: options?.isElectronRuntime
    });
    const svcResult = await executeTool({
      toolName: "list_running_services",
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime
    });
    const data = toolResult.data ?? {};
    const svcData = svcResult.data ?? {};
    const previewProjects = data.availableProjectPreviews ?? [];
    const previewHint = previewProjects.length > 0 ? ` \u0906\u092A\u0915\u0947 \u092C\u0928\u0947 \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F\u094D\u0938 \u0915\u0947 \u0905\u0938\u0932\u0940 \u092A\u094D\u0930\u0940\u0935\u094D\u092F\u0942 \u0932\u093F\u0902\u0915: ${previewProjects.slice(0, 3).map((p) => `${p.name} (${p.previewUrl})`).join(", ")}\u0964` : "";
    const activePortsHint = svcData.listeners && svcData.listeners.length > 0 ? ` \u0905\u092D\u0940 \u090F\u0915\u094D\u091F\u093F\u0935 \u092A\u094B\u0930\u094D\u091F\u094D\u0938: ${svcData.listeners.slice(0, 6).map((l) => `:${l.port} (${l.processName})`).join(", ")}\u0964` : "";
    const responseText = data.reachable ? `\u092C\u0949\u0938, \u092E\u0948\u0902\u0928\u0947 \u0905\u092D\u0940 \u0932\u093E\u0907\u0935 \u091A\u0947\u0915 \u0915\u093F\u092F\u093E: http://localhost:${targetPort} \u091A\u0932 \u0930\u0939\u093E \u0939\u0948 (HTTP ${data.httpStatus}, ${data.latencyMs}ms${data.isVSmartServer ? ", VSmart \u0938\u0930\u094D\u0935\u0930 \u0911\u0928\u0932\u093E\u0907\u0928 \u0939\u0948" : ""})\u0964${previewHint}` : `\u092C\u0949\u0938, \u092E\u0948\u0902\u0928\u0947 \u0905\u092D\u0940 \u0932\u093E\u0907\u0935 \u091A\u0947\u0915 \u0915\u093F\u092F\u093E: http://localhost:${targetPort} \u0905\u092D\u0940 \u0930\u093F\u0938\u094D\u092A\u0949\u0928\u094D\u0921 \u0928\u0939\u0940\u0902 \u0915\u0930 \u0930\u0939\u093E \u0939\u0948 (${data.errorCode ?? "unreachable"})\u0964${activePortsHint}${previewHint || " \u0915\u094B\u0908 \u092D\u0940 \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u091A\u0932\u093E\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0909\u0938\u0915\u093E \u0938\u0930\u094D\u0935\u0930 \u092F\u093E Code Studio \u0932\u093E\u0907\u0935 \u092A\u094D\u0930\u0940\u0935\u094D\u092F\u0942 \u0907\u0938\u094D\u0924\u0947\u092E\u093E\u0932 \u0915\u0930\u0947\u0902\u0964"}`;
    return {
      matched: true,
      responseText,
      toolResult
    };
  }
  if (/^(?:running processes|listening ports|check ports|active ports|active servers|show running services|kaunse port chal rahe hain|konsa port chal raha hai|कौन से पोर्ट चल रहे हैं|बैकग्राउंड प्रोसेस दिखाओ|चल रहे प्रोसेस दिखाओ)$/i.test(
    normalized
  )) {
    const toolResult = await executeTool({
      toolName: "list_running_services",
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime
    });
    const svcData = toolResult.data ?? {};
    const portText = svcData.listeners && svcData.listeners.length > 0 ? svcData.listeners.slice(0, 8).map((l) => `:${l.port} (${l.processName})`).join(", ") : "\u0915\u094B\u0908 \u0905\u0932\u0917 \u0932\u093F\u0938\u0928\u093F\u0902\u0917 \u092A\u094B\u0930\u094D\u091F \u0930\u093F\u092A\u094B\u0930\u094D\u091F \u0928\u0939\u0940\u0902 \u0939\u0941\u0906";
    return {
      matched: true,
      responseText: `\u092C\u0949\u0938, \u092E\u0948\u0902\u0928\u0947 \u0938\u093F\u0938\u094D\u091F\u092E \u0938\u094D\u0915\u0948\u0928 \u0915\u093F\u092F\u093E: VSmart \u0938\u0930\u094D\u0935\u0930 \u092A\u094B\u0930\u094D\u091F ${svcData.vsmartPort ?? 3e3} (PID ${svcData.vsmartPid}) \u092A\u0930 \u0915\u0949\u0928\u094D\u092B\u093C\u093F\u0917\u0930 \u0939\u0948\u0964 \u090F\u0915\u094D\u091F\u093F\u0935 \u092A\u094B\u0930\u094D\u091F\u094D\u0938: ${portText}\u0964 \u0926\u0947\u0935 \u092A\u094D\u0930\u094B\u0938\u0947\u0938: ${svcData.nodeProcesses?.length ?? 0}, \u0935\u0930\u094D\u0915\u0938\u094D\u092A\u0947\u0938 \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F\u094D\u0938: ${svcData.workspaceProjects?.length ?? 0}\u0964`,
      toolResult
    };
  }
  if (/^(?:give me the link|project link|preview link|open preview|show preview|लिंक दो|प्रोजेक्ट लिंक दो|प्रीव्यू लिंक दो|प्रीव्यू खोलो|वीडियो जनरेटर की लिंक|video generator link)$/i.test(
    normalized
  )) {
    const toolResult = await executeTool({
      toolName: "open_project_preview",
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime
    });
    const pData = toolResult.data ?? {};
    const responseText = toolResult.ok && pData.previewUrl ? `\u091C\u0940 \u092C\u0949\u0938, "${pData.projectName}" \u0915\u093E \u0905\u0938\u0932\u0940${pData.verifiedLive ? " \u0935\u0947\u0930\u0940\u092B\u093E\u0907\u0921 \u0932\u093E\u0907\u0935" : ""} \u092A\u094D\u0930\u0940\u0935\u094D\u092F\u0942 \u0932\u093F\u0902\u0915 \u0924\u0948\u092F\u093E\u0930 \u0939\u0948: ${pData.previewUrl}` : "\u092C\u0949\u0938, \u0905\u092D\u0940 Workspace \u0915\u0947 Projects \u092B\u094B\u0932\u094D\u0921\u0930 \u092E\u0947\u0902 \u0915\u094B\u0908 HTML \u0932\u093E\u0907\u0935 \u092A\u094D\u0930\u0940\u0935\u094D\u092F\u0942 \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u093E\u0964 \u092A\u0939\u0932\u0947 \u0915\u094B\u0908 \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u092C\u0928\u093E\u0907\u090F, \u092B\u093F\u0930 \u092E\u0948\u0902 \u0909\u0938\u0915\u093E \u0905\u0938\u0932\u0940 \u0932\u093F\u0902\u0915 \u0926\u0942\u0901\u0917\u0940\u0964";
    return {
      matched: true,
      responseText,
      toolResult
    };
  }
  const store = readStore();
  const runPrefixMatch = /^(?:run|start|execute|launch)\s+(.+?)(?:\s+routine)?$/.exec(normalized);
  const hindiRunMatch = /^(.+?)\s+(?:chalu karo|start karo|run karo|चलाओ|शुरू करो)$/.exec(normalized);
  const candidatePhrase = runPrefixMatch?.[1]?.trim() ?? hindiRunMatch?.[1]?.trim() ?? normalized;
  const matchedRoutine = store.routines.find(
    (r) => r.name.toLowerCase() === candidatePhrase || r.triggerPhrases.some((p) => p.toLowerCase() === candidatePhrase || p.toLowerCase() === normalized)
  );
  if (matchedRoutine) {
    const toolResult = await executeTool({
      toolName: "run_routine",
      rawArgs: { routineNameOrId: matchedRoutine.id },
      isElectronRuntime: options?.isElectronRuntime
    });
    const steps = toolResult.data?.steps ?? [];
    const passed = steps.filter((s) => s.ok).length;
    return {
      matched: true,
      responseText: toolResult.ok ? `\u091C\u0940 \u092C\u0949\u0938, "${matchedRoutine.name}" \u0930\u0942\u091F\u0940\u0928 \u092A\u0942\u0930\u093E \u0939\u094B \u0917\u092F\u093E (${passed}/${steps.length} \u0938\u094D\u091F\u0947\u092A\u094D\u0938 \u0938\u092B\u0932)\u0964` : toolResult.summary,
      toolResult
    };
  }
  const ytSearchMatch = /^(?:youtube|यूट्यूब|यू ट्यूब)\s+(?:par|pe|mein|me|पर|में)\s+(.+?)\s+(?:search karo|play karo|chalao|dikhao|dhundo|सर्च करो|चलाओ|दिखाओ|ढूंढो|प्ले करो)$/i.exec(
    rawTrimmed
  ) || /^(?:play|search)\s+(.+?)\s+on\s+youtube$/i.exec(rawTrimmed);
  const ytQuery = ytSearchMatch?.[1]?.trim().replace(/[?.!।]+$/, "");
  if (ytQuery && ytQuery.length >= 2 && ytQuery.length <= 140) {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`;
    const toolResult = await executeTool({
      toolName: "desktop_action",
      rawArgs: { action: "open_website", target: url },
      isElectronRuntime: options?.isElectronRuntime
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, \u092F\u0942\u091F\u094D\u092F\u0942\u092C \u092A\u0930 "${ytQuery}" \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`,
        toolResult
      };
    }
  }
  const googleSearchMatch = /^(?:google|गूगल)\s+(?:par|pe|mein|me|पर|में)\s+(.+?)\s+(?:search karo|dhundo|dikhao|खोजो|सर्च करो|ढूंढो|दिखाओ)$/i.exec(
    rawTrimmed
  ) || /^(?:google search|search on google|गूगल पर सर्च करो)\s+(.+)$/i.exec(rawTrimmed);
  const googleQuery = googleSearchMatch?.[1]?.trim().replace(/[?.!।]+$/, "");
  if (googleQuery && googleQuery.length >= 2 && googleQuery.length <= 160) {
    const url = `https://www.google.com/search?q=${encodeURIComponent(googleQuery)}`;
    const toolResult = await executeTool({
      toolName: "desktop_action",
      rawArgs: { action: "open_website", target: url },
      isElectronRuntime: options?.isElectronRuntime
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, \u0917\u0942\u0917\u0932 \u092A\u0930 "${googleQuery}" \u0938\u0930\u094D\u091A \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`,
        toolResult
      };
    }
  }
  if (/^(take (a )?screenshot|capture (the )?screen|screenshot( lo| le lo| lena| kheencho| leke dikhao| lekar samjhao| leke samjhao)?|स्क्रीनशॉट( लो| ले लो| लेना| खींचो| लेकर समझाओ| लेके समझाओ)?|स्क्रीन कैप्चर( करो)?|मेरी स्क्रीन देखो)$/.test(
    normalized
  )) {
    const wantsAnalysis = /(samjhao|explain|analyze|dekho|समझाओ|देखो|बताओ)/i.test(normalized);
    const toolResult = {
      ok: true,
      toolName: "desktop_action",
      status: "completed",
      summary: wantsAnalysis ? "Triggered live screenshot capture + AI analysis." : "Triggered live screenshot capture.",
      data: {
        clientAction: wantsAnalysis ? "take_screenshot_analyze" : "take_screenshot"
      },
      verified: true,
      durationMs: 2
    };
    return {
      matched: true,
      responseText: wantsAnalysis ? "\u091C\u0940 \u092C\u0949\u0938, \u0905\u092D\u0940 \u0938\u094D\u0915\u094D\u0930\u0940\u0928\u0936\u0949\u091F \u0932\u0947\u0915\u0930 \u0909\u0938\u0947 \u0938\u092E\u091D\u093E\u0924\u0940 \u0939\u0942\u0901\u0964" : "\u091C\u0940 \u092C\u0949\u0938, \u0905\u092D\u0940 \u0938\u094D\u0915\u094D\u0930\u0940\u0928\u0936\u0949\u091F \u0932\u0947 \u0930\u0939\u0940 \u0939\u0942\u0901\u0964",
      toolResult
    };
  }
  const openProjectInBrowserRe = /(?:project|app|website|site|code|page|प्रोजेक्ट|वेबसाइट|ऐप).*(?:browser|ब्राउज़र|bruser|brouser|chrome|edge).*(?:open|khol|chala|run|dikha|launch|खोल|ओपन|चला|दिखा)|(?:open|launch|run)\s+(?:the\s+|my\s+|last\s+|latest\s+)?(?:project|website|app)?\s*([a-zA-Z0-9._-]*)\s*(?:in|on)\s+(?:the\s+)?(?:browser|chrome|edge)/i;
  const isNewProjectBuildRequest = /\b(banao|banado|bana do|create|build|make|generate|likho|write|code banao)\b|बनाओ|बना दो|लिखो/i.test(
    normalized
  );
  if (openProjectInBrowserRe.test(normalized) && !isNewProjectBuildRequest) {
    const projects = [...listProjects()].sort(
      (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
    );
    const htmlProjects = projects.filter((p) => p.hasHtmlPreview);
    const namedMatch = htmlProjects.find((p) => normalized.includes(p.name.toLowerCase()));
    const targetProject = namedMatch ?? htmlProjects[0];
    if (targetProject) {
      const previewUrl = `/api/projects/${encodeURIComponent(targetProject.name)}/preview`;
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, "${targetProject.name}" \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u094B \u092C\u094D\u0930\u093E\u0909\u091C\u093C\u0930 \u092E\u0947\u0902 \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`,
        toolResult: {
          ok: true,
          toolName: "desktop_action",
          status: "completed",
          summary: `Opened project "${targetProject.name}" live preview in browser.`,
          data: {
            clientAction: "open_url",
            url: previewUrl,
            projectName: targetProject.name,
            previewUrl,
            hasHtmlPreview: true
          },
          verified: true,
          durationMs: 4
        }
      };
    }
  }
  if (/(?:code editor|code editors|ide|editors|कोड एडिटर).*(?:scan|check|analyze|analyse|list|dikhao|batao|kaunse|konse|installed|detect|बताओ|दिखाओ|कौन से|इंस्टॉल)|^(?:analyze|scan|detect|list)\s+(?:my\s+)?(?:pc\s+|system\s+)?(?:code\s+)?(?:editors|ides|dev environment)$/i.test(
    normalized
  )) {
    const report = analyzeDevEnvironment(true);
    const editorList = report.editors.map((e) => e.name).join(", ");
    return {
      matched: true,
      responseText: `\u091C\u0940 \u092C\u0949\u0938, \u092E\u0948\u0902\u0928\u0947 \u0906\u092A\u0915\u093E ${report.osLabel} \u0938\u093F\u0938\u094D\u091F\u092E \u090F\u0928\u093E\u0932\u093E\u0907\u091C\u093C \u0915\u0930 \u0932\u093F\u092F\u093E \u0939\u0948\u0964 \u0906\u092A\u0915\u0947 PC \u092A\u0930 \u092F\u0947 \u0915\u094B\u0921 \u090F\u0921\u093F\u091F\u0930 \u0909\u092A\u0932\u092C\u094D\u0927 \u0939\u0948\u0902: ${editorList}\u0964`,
      toolResult: {
        ok: true,
        toolName: "desktop_action",
        status: "completed",
        summary: `Detected ${report.editors.length} code editors on ${report.osLabel}.`,
        data: {
          clientAction: "open_editor_chooser",
          editorCount: report.editors.length
        },
        verified: true,
        durationMs: 6
      }
    };
  }
  const isDeleteProjectIntent = /(?:delete|remove|hatao|hata do|mitao|mita do|हटाओ|हटा दो|डिलीट|मिटाओ)/i.test(normalized) && /(?:project|app|folder|isko|ye wala|this|प्रोजेक्ट)/i.test(normalized);
  if (isDeleteProjectIntent) {
    const projects = listProjects();
    const namedProj = projects.find((p) => normalized.includes(p.name.toLowerCase()));
    const sessCtx = getSessionContext(options?.sessionId);
    const activeProj = sessCtx.activeProjectName ? projects.find((p) => p.name.toLowerCase() === sessCtx.activeProjectName.toLowerCase()) : void 0;
    const targetProject = namedProj ?? (/(?:isko|this|ye|is project|ye project|इस प्रोजेक्ट|यह प्रोजेक्ट|इसको)/i.test(normalized) ? activeProj : void 0) ?? projects[0];
    if (targetProject) {
      const toolResult = await executeTool({
        toolName: "delete_project",
        rawArgs: { projectName: targetProject.name },
        isElectronRuntime: options?.isElectronRuntime,
        sessionId: options?.sessionId
      });
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, "${targetProject.name}" \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u094B \u0939\u092E\u0947\u0936\u093E \u0915\u0947 \u0932\u093F\u090F delete \u0915\u0930\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0906\u092A\u0915\u0940 permission \u091A\u093E\u0939\u093F\u090F \u2014 \u0915\u0943\u092A\u092F\u093E Approve \u092F\u093E Cancel \u0926\u092C\u093E\u090F\u0902\u0964`,
        toolResult
      };
    }
  }
  const revealMatch = /^(?:open|show|reveal)\s+(desktop|downloads|documents|projects|pictures|videos|music)(?:\s+folder)?$/i.exec(normalized) || /^(desktop|downloads|documents|projects|pictures|videos|music|डेस्कटॉप|डाउनलोड्स|डाउनलोड|डॉक्यूमेंट्स)\s+(?:folder\s+)?(?:kholo|dikhao|open karo|खोलो|दिखाओ)$/i.exec(normalized);
  if (revealMatch) {
    const rawFolder = revealMatch[1].toLowerCase();
    const folderName = rawFolder.includes("\u0921\u0947\u0938\u094D\u0915") ? "Desktop" : rawFolder.includes("\u0921\u093E\u0909\u0928") ? "Downloads" : rawFolder.includes("\u0921\u0949\u0915\u094D\u092F\u0942") ? "Documents" : rawFolder.charAt(0).toUpperCase() + rawFolder.slice(1);
    const toolResult = await executeTool({
      toolName: "reveal_in_file_manager",
      rawArgs: { targetPath: folderName },
      isElectronRuntime: options?.isElectronRuntime,
      sessionId: options?.sessionId
    });
    return {
      matched: true,
      responseText: toolResult.ok ? `\u091C\u0940 \u092C\u0949\u0938, ${folderName} \u092B\u093C\u094B\u0932\u094D\u0921\u0930 \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964` : toolResult.summary,
      toolResult
    };
  }
  const enOpenMatch = /^(?:open|launch)\s+(.+)$/.exec(normalized);
  const hiOpenMatch = /^(.+?)\s+(?:kholo|open karo|chalu karo|खोलो|ओपन करो|चालू करो|खोल दो)$/.exec(normalized);
  const rawAppTarget = (enOpenMatch?.[1] ?? hiOpenMatch?.[1])?.trim();
  const mappedApp = rawAppTarget ? APP_ALIASES[rawAppTarget] : void 0;
  if (rawAppTarget && /^(apps|my apps|system apps|installed apps|ऐप्स|सिस्टम ऐप्स|मेरे ऐप्स)$/.test(rawAppTarget)) {
    return {
      matched: true,
      responseText: "\u091C\u0940 \u092C\u0949\u0938, \u0906\u092A\u0915\u0947 \u0938\u093F\u0938\u094D\u091F\u092E \u0915\u0947 \u0907\u0902\u0938\u094D\u091F\u0949\u0932\u094D\u0921 \u0910\u092A\u094D\u0938 \u0915\u0940 \u0932\u093F\u0938\u094D\u091F \u0916\u094B\u0932 \u0926\u0940 \u0939\u0948\u0964",
      toolResult: {
        ok: true,
        toolName: "desktop_action",
        status: "completed",
        summary: "Opened Installed System Apps launcher.",
        data: { clientAction: "open_system_apps" },
        verified: true,
        durationMs: 2
      }
    };
  }
  const matchedPage = rawAppTarget ? PAGE_TAB_ALIASES[rawAppTarget] : void 0;
  if (matchedPage) {
    return {
      matched: true,
      responseText: `\u091C\u0940 \u092C\u0949\u0938, ${matchedPage.label} \u092A\u0947\u091C \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`,
      toolResult: {
        ok: true,
        toolName: "desktop_action",
        status: "completed",
        summary: `Navigated to ${matchedPage.label} page.`,
        data: { clientAction: "navigate_tab", tab: matchedPage.tab, label: matchedPage.label },
        verified: true,
        durationMs: 2
      }
    };
  }
  if (rawAppTarget && /^(vscode|vs code|visual studio code|code|cursor|windsurf|android studio|sublime|sublime text|वीएस कोड|विजुअल स्टूडियो कोड)$/i.test(
    rawAppTarget
  )) {
    const cleanNeedle = rawAppTarget.replace(/\s+/g, "").toLowerCase();
    const editorConfig = cleanNeedle.includes("cursor") ? { displayName: "Cursor", ipcKey: "cursor", aliases: ["cursor"] } : cleanNeedle.includes("windsurf") ? { displayName: "Windsurf", ipcKey: "windsurf", aliases: ["windsurf"] } : cleanNeedle.includes("android") ? { displayName: "Android Studio", ipcKey: "android_studio", aliases: ["android studio"] } : cleanNeedle.includes("sublime") ? { displayName: "Sublime Text", ipcKey: "sublime", aliases: ["sublime text", "sublime"] } : {
      displayName: "VS Code",
      ipcKey: "vscode",
      aliases: ["visual studio code", "vs code", "vscode"]
    };
    const discovered = discoverInstalledSystemApps(false);
    const matchedSystemEditor = discovered.apps.find((a) => editorConfig.aliases.includes(a.name.toLowerCase())) ?? discovered.apps.find((a) => editorConfig.aliases.some((alias) => a.name.toLowerCase().includes(alias)));
    if (matchedSystemEditor) {
      const launchRes = await launchDiscoveredSystemApp(matchedSystemEditor.id);
      return {
        matched: true,
        responseText: launchRes.ok ? `\u091C\u0940 \u092C\u0949\u0938, \u0906\u092A\u0915\u0947 PC \u092A\u0930 ${matchedSystemEditor.name} \u0916\u094B\u0932 \u0930\u0939\u093E \u0939\u0942\u0901\u0964` : launchRes.message,
        toolResult: {
          ok: launchRes.ok,
          toolName: "desktop_action",
          status: launchRes.ok ? "completed" : "failed",
          summary: launchRes.message,
          data: {
            appId: matchedSystemEditor.id,
            appName: matchedSystemEditor.name,
            ...launchRes.ok ? {} : { electronAction: "open_app", target: editorConfig.ipcKey }
          },
          verified: launchRes.ok,
          durationMs: 5
        }
      };
    }
    if (options?.isElectronRuntime && editorConfig.ipcKey === "vscode") {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, \u0906\u092A\u0915\u0947 PC \u092A\u0930 ${editorConfig.displayName} \u0916\u094B\u0932\u0928\u0947 \u0915\u0940 \u0915\u094B\u0936\u093F\u0936 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901\u0964`,
        toolResult: {
          ok: true,
          toolName: "desktop_action",
          status: "completed",
          summary: `Dispatched desktop launch for ${editorConfig.displayName}.`,
          data: { electronAction: "open_app", target: editorConfig.ipcKey },
          verified: false,
          durationMs: 4
        }
      };
    }
    const bridgeMsg = `${editorConfig.displayName} \u0906\u092A\u0915\u0947 PC \u092A\u0930 \u0916\u094B\u0932\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F VSmart Electron Desktop app \u091C\u0930\u0942\u0930\u0940 \u0939\u0948\u0964 Web mode \u092E\u0947\u0902 \u092E\u0948\u0902 \u0907\u0938\u0947 \u0905\u092A\u0928\u0947 built-in editor \u092F\u093E vscode.dev \u0938\u0947 \u0928\u0939\u0940\u0902 \u092C\u0926\u0932\u0942\u0901\u0917\u093E\u0964`;
    return {
      matched: true,
      responseText: bridgeMsg,
      toolResult: {
        ok: false,
        toolName: "desktop_action",
        status: "desktop_bridge_required",
        summary: bridgeMsg,
        data: { action: "open_app", target: editorConfig.displayName },
        verified: false,
        durationMs: 3
      }
    };
  }
  if (rawAppTarget && rawAppTarget.length >= 2 && rawAppTarget.length <= 48 && !mappedApp) {
    const discovered = discoverInstalledSystemApps(false);
    const APP_SYNONYMS = {
      chrome: ["google chrome", "chrome"],
      "google chrome": ["google chrome", "chrome"],
      edge: ["microsoft edge", "edge"],
      calc: ["calculator", "calc"],
      calculator: ["calculator", "calc"],
      explorer: ["file explorer", "explorer"],
      "file explorer": ["file explorer", "explorer"],
      "this pc": ["file explorer", "explorer"],
      paint: ["paint", "mspaint"],
      "ms paint": ["paint", "mspaint"],
      cmd: ["command prompt", "cmd"],
      terminal: ["windows terminal", "terminal", "command prompt"],
      settings: ["windows settings", "settings"],
      "task manager": ["task manager"],
      taskmgr: ["task manager"],
      notepad: ["notepad"],
      "\u0928\u094B\u091F\u092A\u0948\u0921": ["notepad"],
      "\u0915\u0948\u0932\u0915\u0941\u0932\u0947\u091F\u0930": ["calculator"],
      "\u092A\u0947\u0902\u091F": ["paint"]
    };
    const needle = rawAppTarget.toLowerCase();
    const candidates = APP_SYNONYMS[needle] ?? [needle];
    const matchedSystemApp = discovered.apps.find((a) => candidates.includes(a.name.toLowerCase())) ?? discovered.apps.find((a) => candidates.some((c) => a.name.toLowerCase().includes(c)));
    if (matchedSystemApp) {
      const launchRes = await launchDiscoveredSystemApp(matchedSystemApp.id);
      return {
        matched: true,
        responseText: launchRes.ok ? `\u091C\u0940 \u092C\u0949\u0938, \u0906\u092A\u0915\u0947 \u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0930 ${matchedSystemApp.name} \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964` : launchRes.message,
        toolResult: {
          ok: launchRes.ok,
          toolName: "desktop_action",
          status: launchRes.ok ? "completed" : "failed",
          summary: launchRes.message,
          data: {
            appId: matchedSystemApp.id,
            appName: matchedSystemApp.name,
            ...launchRes.ok ? {} : { clientAction: "open_system_apps" }
          },
          verified: launchRes.ok,
          durationMs: 5
        }
      };
    }
  }
  if (mappedApp) {
    const toolResult = await executeTool({
      toolName: "desktop_action",
      rawArgs: { action: "open_app", target: mappedApp },
      isElectronRuntime: options?.isElectronRuntime
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, ${mappedApp} \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`,
        toolResult
      };
    }
  }
  const calcAnswer = tryLocalCalculation(normalized);
  if (calcAnswer !== null) {
    return {
      matched: true,
      responseText: `\u091C\u0940 \u092C\u0949\u0938, \u0907\u0938\u0915\u093E \u091C\u0935\u093E\u092C ${calcAnswer} \u0939\u0948\u0964`
    };
  }
  const folderMatch = /^(?:create folder|make folder|folder banao|naya folder banao|फोल्डर बनाओ|नया फोल्डर बनाओ)\s+(.+)$/i.exec(
    rawTrimmed
  ) || /^(.+?)\s+(?:naam se folder banao|नाम से फोल्डर बनाओ|फोल्डर बनाओ)$/i.exec(rawTrimmed);
  const rawFolderName = folderMatch?.[1]?.trim().replace(/[?.!।]+$/, "").replace(/[^a-zA-Z0-9 _-]/g, "").trim();
  if (rawFolderName && rawFolderName.length >= 2 && rawFolderName.length <= 64) {
    const folderPath = `Documents/${rawFolderName.replace(/\s+/g, "_")}`;
    const toolResult = await executeTool({
      toolName: "create_folder",
      rawArgs: { folderPath },
      isElectronRuntime: options?.isElectronRuntime
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, "${folderPath}" \u092B\u094B\u0932\u094D\u0921\u0930 \u092C\u0928\u093E \u0926\u093F\u092F\u093E \u0939\u0948\u0964`,
        toolResult
      };
    }
  }
  const enRemindMatch = /^(?:remind me to|add reminder(?: to)?|create reminder(?: to)?)\s+(.+)$/i.exec(rawTrimmed);
  const hiRemindMatch = /^(?:reminder lagao|yaad dilana|रिमाइंडर लगाओ|मुझे याद दिलाना|याद दिलाना)\s*(?:कि|की|to)?\s*(.+)$/i.exec(
    rawTrimmed
  );
  const reminderTitle = (enRemindMatch?.[1] ?? hiRemindMatch?.[1])?.trim().replace(/[?.!।]+$/, "");
  if (reminderTitle && reminderTitle.length >= 3 && reminderTitle.length <= 160) {
    const toolResult = await executeTool({
      toolName: "create_reminder",
      rawArgs: { title: reminderTitle },
      isElectronRuntime: options?.isElectronRuntime
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, \u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930 \u0938\u0947\u091F \u0915\u0930 \u0926\u093F\u092F\u093E \u0939\u0948: "${reminderTitle}"\u0964`,
        toolResult
      };
    }
  }
  const taskMatch = /^(?:add task|create task|task add karo|टास्क जोड़ो|नया टास्क जोड़ो|काम जोड़ो)\s*:?\s+(.+)$/i.exec(rawTrimmed);
  const taskTitle = taskMatch?.[1]?.trim().replace(/[?.!।]+$/, "");
  if (taskTitle && taskTitle.length >= 3 && taskTitle.length <= 160) {
    const toolResult = await executeTool({
      toolName: "manage_task",
      rawArgs: { action: "create", title: taskTitle, priority: "medium" },
      isElectronRuntime: options?.isElectronRuntime
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, \u0906\u092A\u0915\u093E \u0928\u092F\u093E \u091F\u093E\u0938\u094D\u0915 \u091C\u094B\u0921\u093C \u0926\u093F\u092F\u093E \u0939\u0948: "${taskTitle}"\u0964`,
        toolResult
      };
    }
  }
  const noteMatch = /^(?:note down|take a note|note karo|likh lo|नोट लिखो|नोट करो|लिख लो)\s*:?\s+(.+)$/i.exec(rawTrimmed);
  const noteBody = noteMatch?.[1]?.trim();
  if (noteBody && noteBody.length >= 3) {
    const title = noteBody.split(/[.!?।\n]/)[0].slice(0, 48).trim() || "\u0924\u094D\u0935\u0930\u093F\u0924 \u0928\u094B\u091F";
    const toolResult = await executeTool({
      toolName: "create_note",
      rawArgs: { title, content: noteBody, tags: ["quick-note"] },
      isElectronRuntime: options?.isElectronRuntime
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, \u092E\u0948\u0902\u0928\u0947 \u0928\u094B\u091F \u0938\u0947\u0935 \u0915\u0930 \u0932\u093F\u092F\u093E \u0939\u0948: "${title}"\u0964`,
        toolResult
      };
    }
  }
  const rememberMatch = /^(?:remember that|yaad rakho(?: ki)?|yaad rakhna(?: ki)?|याद रखो(?: कि)?|याद रखना(?: कि)?)\s+(.+)$/i.exec(
    rawTrimmed
  );
  const memoryFact = rememberMatch?.[1]?.trim().replace(/[?.!।]+$/, "");
  if (memoryFact && memoryFact.length >= 4 && memoryFact.length <= 200) {
    const key = memoryFact.split(/\s+/).slice(0, 4).join(" ");
    const toolResult = await executeTool({
      toolName: "save_memory",
      rawArgs: { category: "preference", key, value: memoryFact },
      isElectronRuntime: options?.isElectronRuntime
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `\u091C\u0940 \u092C\u0949\u0938, \u092E\u0948\u0902\u0928\u0947 \u092F\u093E\u0926 \u0930\u0916 \u0932\u093F\u092F\u093E \u0939\u0948: "${memoryFact}"\u0964`,
        toolResult
      };
    }
  }
  if (/^(show|list|check) (my )?reminders$/.test(normalized) || /^(mere )?reminders (dikhao|batao)$/.test(normalized) || /^(मेरे )?रिमाइंडर (दिखाओ|बताओ)$/.test(normalized)) {
    const toolResult = await executeTool({
      toolName: "list_reminders",
      rawArgs: { includeCompleted: false }
    });
    const reminders = toolResult.data?.reminders ?? [];
    const text = reminders.length === 0 ? "\u092C\u0949\u0938, \u0905\u092D\u0940 \u0915\u094B\u0908 \u092A\u0947\u0902\u0921\u093F\u0902\u0917 \u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964" : `\u092C\u0949\u0938, \u0906\u092A\u0915\u0947 ${reminders.length} \u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930 \u092C\u093E\u0915\u0940 \u0939\u0948\u0902: ${reminders.slice(0, 5).map((r) => r.title).join(", ")}\u0964`;
    return { matched: true, responseText: text, toolResult };
  }
  if (/^(show|list|check) (my )?tasks$/.test(normalized) || /^(mere |aaj ke )?(tasks|kaam) (dikhao|batao)$/.test(normalized) || /^(मेरे |आज के )?(टास्क|काम) (दिखाओ|बताओ)$/.test(normalized)) {
    const toolResult = await executeTool({
      toolName: "manage_task",
      rawArgs: { action: "list" }
    });
    const allTasks = toolResult.data?.tasks ?? [];
    const open = allTasks.filter((t) => t.status !== "done");
    const text = open.length === 0 ? "\u092C\u0949\u0938, \u0905\u092D\u0940 \u0906\u092A\u0915\u0940 \u091F\u093E\u0938\u094D\u0915 \u0932\u093F\u0938\u094D\u091F \u092A\u0942\u0930\u0940 \u0924\u0930\u0939 \u0916\u093E\u0932\u0940 \u0939\u0948\u0964" : `\u092C\u0949\u0938, \u0905\u092D\u0940 ${open.length} \u091F\u093E\u0938\u094D\u0915 \u092C\u093E\u0915\u0940 \u0939\u0948\u0902: ${open.slice(0, 5).map((t) => t.title).join(", ")}\u0964`;
    return { matched: true, responseText: text, toolResult };
  }
  const listMatch = /^(list|show) files(?: in (downloads|documents|projects))?$/.exec(normalized) || /^(?:मेरे |मेरी )?(डाउनलोड्स|डॉक्यूमेंट्स|प्रोजेक्ट्स|फाइलें)(?: की फाइलें)?\s*(?:दिखाओ|बताओ)$/.exec(
    normalized
  );
  if (listMatch) {
    const folderToken = (listMatch[2] ?? listMatch[1] ?? "").toLowerCase();
    const dir = folderToken === "downloads" || folderToken === "\u0921\u093E\u0909\u0928\u0932\u094B\u0921\u094D\u0938" ? "Downloads" : folderToken === "documents" || folderToken === "\u0921\u0949\u0915\u094D\u092F\u0942\u092E\u0947\u0902\u091F\u094D\u0938" ? "Documents" : folderToken === "projects" || folderToken === "\u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F\u094D\u0938" ? "Projects" : ".";
    const toolResult = await executeTool({
      toolName: "list_files",
      rawArgs: { directory: dir }
    });
    const entries = toolResult.data?.entries ?? [];
    const text = entries.length === 0 ? `\u092C\u0949\u0938, ${dir} \u092B\u094B\u0932\u094D\u0921\u0930 \u0905\u092D\u0940 \u0916\u093E\u0932\u0940 \u0939\u0948\u0964` : `\u092C\u0949\u0938, ${dir} \u092E\u0947\u0902 \u092F\u0947 \u092B\u093E\u0907\u0932\u0947\u0902 \u0939\u0948\u0902: ${entries.map((e) => e.name).join(", ")}\u0964`;
    return { matched: true, responseText: text, toolResult };
  }
  return { matched: false };
}
function formatNumber(n) {
  const rounded = Math.round(n * 1e4) / 1e4;
  return Number.isInteger(rounded) ? rounded.toLocaleString("en-IN") : rounded.toString();
}
function tryLocalCalculation(normalized) {
  const hiPct = /(\d+(?:\.\d+)?)\s*(?:का|ka)\s*(\d+(?:\.\d+)?)\s*(?:%|प्रतिशत|परसेंट|percent)/.exec(normalized);
  if (hiPct) {
    const base = Number(hiPct[1]);
    const pct = Number(hiPct[2]);
    if (Number.isFinite(base) && Number.isFinite(pct)) {
      return formatNumber(base * pct / 100);
    }
  }
  const enPct = /(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/.exec(normalized);
  if (enPct) {
    const pct = Number(enPct[1]);
    const base = Number(enPct[2]);
    if (Number.isFinite(base) && Number.isFinite(pct)) {
      return formatNumber(base * pct / 100);
    }
  }
  const binMatch = /^(?:calculate |what is |kitna hoga |हिसाब करो )?(\d+(?:\.\d+)?)\s*(\+|-|\*|x|×|\/|÷|plus|minus|times|into|divided by|जोड़|प्लस|घटा|माइनस|गुणा|भाग)\s*(\d+(?:\.\d+)?)(?:\s*(?:कितना होता है|कितना होगा|kitna hota hai|kitna hoga|equals))?$/.exec(
    normalized
  );
  if (!binMatch) return null;
  const a = Number(binMatch[1]);
  const op = binMatch[2];
  const b = Number(binMatch[3]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (op === "+" || op === "plus" || op === "\u091C\u094B\u0921\u093C" || op === "\u092A\u094D\u0932\u0938") return formatNumber(a + b);
  if (op === "-" || op === "minus" || op === "\u0918\u091F\u093E" || op === "\u092E\u093E\u0907\u0928\u0938") return formatNumber(a - b);
  if (op === "*" || op === "x" || op === "\xD7" || op === "times" || op === "into" || op === "\u0917\u0941\u0923\u093E") {
    return formatNumber(a * b);
  }
  if (op === "/" || op === "\xF7" || op === "divided by" || op === "\u092D\u093E\u0917") {
    if (b === 0) return null;
    return formatNumber(a / b);
  }
  return null;
}

// server/services/ollamaService.ts
var import_node_os6 = __toESM(require("node:os"), 1);
function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 MB";
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}
function getHardwareProfile() {
  const totalRamGb = Math.round(import_node_os6.default.totalmem() / 1024 ** 3 * 10) / 10;
  const freeRamGb = Math.round(import_node_os6.default.freemem() / 1024 ** 3 * 10) / 10;
  const cpus = import_node_os6.default.cpus();
  const recommendedModels = [];
  if (totalRamGb < 8) {
    recommendedModels.push(
      {
        name: "qwen2.5:3b",
        reason: "Low RAM footprint (~2.2 GB) with solid multilingual & tool-calling accuracy.",
        tier: "light"
      },
      {
        name: "llama3.2:3b",
        reason: "Fast first-token latency on CPU or entry GPUs.",
        tier: "light"
      }
    );
  } else if (totalRamGb <= 16) {
    recommendedModels.push(
      {
        name: "llama3.1:8b",
        reason: "Best balance of speed, tool calling, and English/Hinglish reasoning for 8\u201316 GB RAM.",
        tier: "balanced"
      },
      {
        name: "qwen2.5:7b",
        reason: "Strong coding, Hindi/multilingual comprehension, and structured JSON reliability.",
        tier: "balanced"
      },
      {
        name: "llava:7b",
        reason: "Recommended vision model when analyzing screen captures locally.",
        tier: "light"
      }
    );
  } else {
    recommendedModels.push(
      {
        name: "qwen2.5:14b",
        reason: "High-accuracy multi-step planning, code debugging, and multilingual fluency for >16 GB RAM.",
        tier: "performance"
      },
      {
        name: "llama3.1:8b",
        reason: "Ultra-fast voice assistant response option with sub-second first token on GPU.",
        tier: "balanced"
      },
      {
        name: "llama3.2-vision:11b",
        reason: "High-resolution local screen understanding and OCR reasoning.",
        tier: "performance"
      }
    );
  }
  return {
    platform: import_node_os6.default.platform(),
    arch: import_node_os6.default.arch(),
    cpuModel: cpus[0]?.model ?? "Unknown CPU",
    cpuCores: cpus.length,
    totalRamGb,
    freeRamGb,
    recommendedModels
  };
}
async function detectOllamaStatus(ollamaUrl) {
  const baseUrl = ollamaUrl.replace(/\/+$/, "");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    if (!res.ok) {
      return {
        reachable: false,
        models: [],
        error: `Ollama responded with HTTP ${res.status}`
      };
    }
    const payload = await res.json();
    const models = (payload.models ?? []).map((m) => {
      const lower = m.name.toLowerCase();
      return {
        name: m.name,
        sizeBytes: m.size ?? 0,
        sizeFormatted: formatBytes(m.size ?? 0),
        parameterSize: m.details?.parameter_size,
        quantization: m.details?.quantization_level,
        supportsVision: lower.includes("vision") || lower.includes("llava") || lower.includes("minicpm-v") || lower.includes("moondream")
      };
    });
    return { reachable: true, models };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return {
      reachable: false,
      models: [],
      error: message.includes("abort") ? `Ollama connection timed out at ${baseUrl}` : `Ollama not reachable at ${baseUrl}. Ensure "ollama serve" is running locally.`
    };
  } finally {
    clearTimeout(timeout);
  }
}
async function* streamOllamaChat(params) {
  const baseUrl = params.ollamaUrl.replace(/\/+$/, "");
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: params.signal,
    body: JSON.stringify({
      model: params.model,
      stream: true,
      keep_alive: "10m",
      options: {
        temperature: 0.35,
        num_ctx: 8192
      },
      messages: params.messages
    })
  });
  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Ollama error (${res.status}): ${errText || "Model unavailable or failed to stream"}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const chunk = JSON.parse(trimmed);
        if (chunk.error) throw new Error(chunk.error);
        if (chunk.message?.content) {
          yield chunk.message.content;
        }
      } catch (e) {
        if (e instanceof Error && e.message !== "Unexpected end of JSON input") {
          throw e;
        }
      }
    }
  }
}

// server/services/taskPlanner.ts
var import_node_crypto4 = __toESM(require("node:crypto"), 1);
var SIMPLE_FAST_PATTERN = /^(hi|hello|hey|namaste|thanks|thank you|shukriya|good\s+(morning|evening|night)|what\s+time|time\s+kya|date\s+kya|open\s+(youtube|google|github|gmail|calculator|notepad|explorer|chrome)|youtube\s+kholo|google\s+kholo)\b/i;
var DEVELOPMENT_TASK_PATTERN = /\b(create|build|develop|make|scaffold|design|implement|refactor|architect|migrate|banao|banaye|banana|taiyar|likho|code\s+likho)\b.*\b(app|application|android|ios|flutter|kotlin|website|web\s*app|dashboard|api|server|backend|frontend|full[-\s]?stack|game|calculator|portfolio|landing\s*page|script|tool|project|extension|bot|cli|database|system|module|component)\b|\b(android\s+app|complete\s+.*app|fix\s+(?:the\s+)?(?:bug|error|code|project|build)|debug|codebase|audit\s+(?:the\s+)?project|run\s+(?:the\s+)?tests?)\b/i;
var COMPOUND_TASK_PATTERN = /\b(and\s+(then|also|save|send|summarize|fix|verify|test|open|create|update|organize)|summarize|compare|research|analyze|organize|plan|briefing|workflow|multi[-\s]?step|step[-\s]?by[-\s]?step|routine|report|email.*summarize|document.*summary|aur\s+(save|bhejo|likho|kholo|check|fix|verify|test))\b/i;
var TOOL_APP_LABELS = {
  inspect_environment: { label: "Environment Analyzer", phase: "inspect" },
  get_task_context: { label: "Context Memory", phase: "understand" },
  update_task_context: { label: "Context Memory", phase: "understand" },
  list_files: { label: "Workspace FS", phase: "inspect" },
  list_project_files: { label: "Code Studio FS", phase: "inspect" },
  read_document: { label: "Workspace FS", phase: "inspect" },
  search_codebase: { label: "Code Search", phase: "inspect" },
  inspect_project_errors: { label: "Error Inspector", phase: "inspect" },
  scaffold_project: { label: "Code Studio Builder", phase: "execute" },
  write_file: { label: "Workspace FS", phase: "execute" },
  patch_project_file: { label: "Code Patcher", phase: "execute" },
  delete_file: { label: "Workspace FS", phase: "execute" },
  run_project_code: { label: "Safe Runner", phase: "verify" },
  run_project_tests: { label: "Test Runner", phase: "verify" },
  audit_codebase: { label: "Code Auditor", phase: "verify" },
  verify_project: { label: "Project Verifier", phase: "verify" },
  run_approved_dev_command: { label: "Dev Checks", phase: "verify" },
  open_project_in_editor: { label: "PC Editor Bridge", phase: "deliver" },
  open_file_in_editor: { label: "Live Code Editor", phase: "deliver" },
  open_project_preview: { label: "Live Preview Verifier", phase: "deliver" },
  check_local_server: { label: "Local Server Probe", phase: "inspect" },
  start_local_server: { label: "Local Server Launcher", phase: "execute" },
  stop_local_server: { label: "Local Server Control", phase: "execute" },
  choose_app_for_task: { label: "App Choice Resolver", phase: "understand" },
  list_running_services: { label: "Process & Port Scanner", phase: "inspect" },
  run_system_command: { label: "System Shell", phase: "execute" },
  desktop_action: { label: "Desktop Bridge", phase: "execute" },
  open_url: { label: "Browser Launcher", phase: "deliver" },
  web_search: { label: "Web Search", phase: "inspect" },
  run_routine: { label: "Automation Engine", phase: "execute" }
};
function recomputePlanMetrics(plan) {
  const totalCount = plan.steps.length;
  const completedCount = plan.steps.filter((s) => s.status === "verified").length;
  const errorCount = plan.steps.filter((s) => s.status === "failed").length;
  const progressPercent = totalCount > 0 ? Math.round(completedCount / totalCount * 100) : 0;
  return {
    ...plan,
    totalCount,
    completedCount,
    errorCount,
    progressPercent,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function classifyTaskComplexity(userMessage, hasScreenImage = false) {
  const trimmed = userMessage.trim();
  if (!trimmed) return "simple";
  if (DEVELOPMENT_TASK_PATTERN.test(trimmed)) {
    return "development";
  }
  const wordCount = trimmed.split(/\s+/).length;
  const clauseCount = trimmed.split(/,|;|\bthen\b|\band\b|\baur\b|\bphir\b/i).length;
  if (hasScreenImage && wordCount > 8) {
    return "compound";
  }
  if (SIMPLE_FAST_PATTERN.test(trimmed) && wordCount <= 7 && clauseCount <= 1) {
    return "simple";
  }
  if (COMPOUND_TASK_PATTERN.test(trimmed) || clauseCount >= 3 || wordCount >= 24) {
    return "compound";
  }
  return "simple";
}
function createInitialPlan(goal, options) {
  const complexity = options?.complexity ?? classifyTaskComplexity(goal);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const steps = complexity === "development" ? [
    {
      id: import_node_crypto4.default.randomUUID(),
      title: "Analyze requirements & inspect context",
      toolName: "get_task_context",
      appOrTool: "Context Memory",
      phase: "understand",
      status: "pending"
    },
    {
      id: import_node_crypto4.default.randomUUID(),
      title: "Inspect available editors, SDKs & environment",
      toolName: "inspect_environment",
      appOrTool: "Environment Analyzer",
      phase: "inspect",
      status: "pending"
    },
    {
      id: import_node_crypto4.default.randomUUID(),
      title: "Build or update project files",
      toolName: "scaffold_project",
      appOrTool: "Code Studio Builder",
      phase: "execute",
      status: "pending"
    },
    {
      id: import_node_crypto4.default.randomUUID(),
      title: "Verify syntax, audit & run tests",
      toolName: "verify_project",
      appOrTool: "Project Verifier",
      phase: "verify",
      status: "pending"
    },
    {
      id: import_node_crypto4.default.randomUUID(),
      title: "Prepare honest summary & delivery",
      phase: "deliver",
      appOrTool: "VSmart Orchestrator",
      status: "pending"
    }
  ] : [
    {
      id: import_node_crypto4.default.randomUUID(),
      title: "Understand request & check context",
      phase: "understand",
      appOrTool: "VSmart Orchestrator",
      status: "pending"
    },
    {
      id: import_node_crypto4.default.randomUUID(),
      title: "Execute required tools & actions",
      phase: "execute",
      appOrTool: "Tool Engine",
      status: "pending"
    },
    {
      id: import_node_crypto4.default.randomUUID(),
      title: "Verify outcome & respond clearly",
      phase: "verify",
      appOrTool: "Verifier",
      status: "pending"
    }
  ];
  return recomputePlanMetrics({
    id: import_node_crypto4.default.randomUUID(),
    goal: goal.slice(0, 220),
    steps,
    status: "active",
    complexity,
    activeProject: options?.activeProject,
    currentApp: "VSmart Orchestrator",
    currentOperation: "Planning execution strategy",
    errorCount: 0,
    recoveredCount: 0,
    startedAt: now,
    updatedAt: now
  });
}
function humanizeToolTitle(toolName, args) {
  const proj = typeof args?.projectName === "string" ? ` (${args.projectName})` : "";
  const file = typeof args?.filePath === "string" ? ` (${args.filePath})` : "";
  switch (toolName) {
    case "inspect_environment":
      return "Inspect available editors, runtimes & SDKs";
    case "get_task_context":
      return "Check saved project & session context";
    case "update_task_context":
      return `Save task context${proj}`;
    case "scaffold_project":
      return `Scaffold project files${proj}`;
    case "list_project_files":
      return `Inspect project files${proj}`;
    case "patch_project_file":
      return `Patch file${file || proj}`;
    case "search_codebase":
      return `Search codebase${proj}`;
    case "audit_codebase":
      return `Audit codebase${proj}`;
    case "verify_project":
      return `Verify project${proj}`;
    case "run_project_tests":
      return `Run automated tests${proj}`;
    case "run_project_code":
      return `Run script${proj}`;
    case "open_project_in_editor":
      return `Open project in editor${proj}`;
    case "web_search":
      return "Search the web for latest facts";
    case "desktop_action":
      return `Desktop action: ${String(args?.target || args?.action || "app")}`;
    case "open_url":
      return `Open URL: ${String(args?.url || "").slice(0, 48)}`;
    default:
      return `Run ${toolName.replace(/_/g, " ")}${proj}`;
  }
}
function updatePlanForToolEvent(plan, toolName, status, detail, extra) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const meta = TOOL_APP_LABELS[toolName] ?? { label: toolName, phase: "execute" };
  const steps = plan.steps.map((s) => ({ ...s }));
  let targetIdx = steps.findIndex(
    (s) => s.toolName === toolName && (s.status === "running" || s.status === "pending" || s.status === "awaiting_confirmation")
  );
  if (targetIdx === -1) {
    if (meta.phase === "inspect" || meta.phase === "understand") {
      targetIdx = steps.findIndex(
        (s) => !s.toolName && (s.phase === "inspect" || s.phase === "understand") && s.status === "pending"
      );
    } else if (meta.phase === "execute") {
      targetIdx = steps.findIndex(
        (s) => (s.toolName === "scaffold_project" || !s.toolName && s.phase === "execute") && s.status === "pending"
      );
    } else if (meta.phase === "verify") {
      targetIdx = steps.findIndex(
        (s) => (s.toolName === "verify_project" || !s.toolName && s.phase === "verify") && s.status === "pending"
      );
    }
  }
  if (targetIdx === -1 && (status === "running" || status === "verified")) {
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      if (steps[i].toolName === toolName && steps[i].status === "failed") {
        targetIdx = i;
        break;
      }
    }
  }
  if (targetIdx === -1 && status !== "running") {
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      if (steps[i].toolName === toolName && steps[i].status === "running") {
        targetIdx = i;
        break;
      }
    }
  }
  if (targetIdx === -1) {
    const deliverIdx = steps.findIndex((s) => s.phase === "deliver" && s.status === "pending");
    const newStep = {
      id: import_node_crypto4.default.randomUUID(),
      title: humanizeToolTitle(toolName, extra?.args),
      toolName,
      appOrTool: meta.label,
      phase: meta.phase,
      status: "pending"
    };
    if (deliverIdx !== -1 && meta.phase !== "deliver") {
      steps.splice(deliverIdx, 0, newStep);
      targetIdx = deliverIdx;
    } else {
      steps.push(newStep);
      targetIdx = steps.length - 1;
    }
  }
  const target = steps[targetIdx];
  target.toolName = toolName;
  target.appOrTool = meta.label;
  target.status = status;
  if (detail) target.detail = detail.slice(0, 180);
  if (extra?.errorDiagnosis) target.errorDiagnosis = extra.errorDiagnosis.slice(0, 220);
  if (extra?.verifiedEvidence) target.verifiedEvidence = extra.verifiedEvidence.slice(0, 180);
  if (status === "running") {
    target.attempts = (target.attempts ?? 0) + 1;
    target.startedAt = target.startedAt ?? now;
    if (extra?.args?.projectName && typeof extra.args.projectName === "string") {
      plan = { ...plan, activeProject: extra.args.projectName };
    }
  } else if (status === "verified" || status === "failed" || status === "cancelled") {
    target.completedAt = now;
  }
  const recoveredCount = (plan.recoveredCount ?? 0) + (extra?.recovered ? 1 : 0);
  return recomputePlanMetrics({
    ...plan,
    steps,
    recoveredCount,
    currentApp: meta.label,
    currentOperation: status === "running" ? target.title : status === "awaiting_confirmation" ? `Awaiting confirmation: ${target.title}` : status === "failed" ? `Issue in ${target.title}` : `Completed ${target.title}`
  });
}
function finalizePlan(plan, overallOk, options) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const hasUnrecoveredFailure = plan.steps.some((s) => s.status === "failed");
  const hasAwaitingConfirmation = plan.steps.some((s) => s.status === "awaiting_confirmation");
  const steps = plan.steps.map((s) => {
    if (options?.cancelled) {
      if (s.status === "running" || s.status === "pending") {
        return { ...s, status: "cancelled", completedAt: now };
      }
      return s;
    }
    if (s.phase === "deliver" && s.status === "pending" && overallOk && !hasUnrecoveredFailure) {
      return {
        ...s,
        status: "verified",
        detail: options?.summary?.slice(0, 140) || s.detail || "Response delivered",
        completedAt: now
      };
    }
    if (s.status === "running") {
      return {
        ...s,
        status: overallOk ? "verified" : "failed",
        completedAt: now
      };
    }
    if (s.phase === "understand" && s.status === "pending" && !s.toolName && overallOk) {
      return {
        ...s,
        status: "verified",
        detail: s.detail || "Context analyzed",
        completedAt: now
      };
    }
    return s;
  });
  const finalStatus = options?.cancelled ? "cancelled" : !overallOk || hasUnrecoveredFailure ? "failed" : hasAwaitingConfirmation ? "active" : "completed";
  return recomputePlanMetrics({
    ...plan,
    steps,
    status: finalStatus,
    currentOperation: finalStatus === "completed" ? "Task completed & verified" : finalStatus === "cancelled" ? "Task cancelled by user" : finalStatus === "active" ? "Waiting for user confirmation" : "Completed with unresolved issues",
    summary: options?.summary?.slice(0, 220)
  });
}

// server/services/aiOrchestrator.ts
var activeTaskSnapshots = /* @__PURE__ */ new Map();
var MAX_TASK_HISTORY = 25;
function upsertTaskSnapshot(snapshot) {
  activeTaskSnapshots.set(snapshot.taskId, snapshot);
  if (activeTaskSnapshots.size > MAX_TASK_HISTORY) {
    const oldestKey = activeTaskSnapshots.keys().next().value;
    if (oldestKey) activeTaskSnapshots.delete(oldestKey);
  }
}
function getActiveTasksSnapshot() {
  return Array.from(activeTaskSnapshots.values()).sort(
    (a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
}
var HINDI_TOOL_PROGRESS_LABEL = {
  list_files: "\u092B\u094B\u0932\u094D\u0921\u0930 \u0915\u0940 \u092B\u093E\u0907\u0932\u0947\u0902 \u0926\u0947\u0916 \u0930\u0939\u093E \u0939\u0942\u0901...",
  search_files: "\u092B\u093E\u0907\u0932\u0947\u0902 \u0916\u094B\u091C \u0930\u0939\u093E \u0939\u0942\u0901...",
  read_document: "\u0921\u0949\u0915\u094D\u092F\u0942\u092E\u0947\u0902\u091F \u092A\u0922\u093C \u0930\u0939\u093E \u0939\u0942\u0901...",
  create_folder: "\u0928\u092F\u093E \u092B\u094B\u0932\u094D\u0921\u0930 \u092C\u0928\u093E \u0930\u0939\u093E \u0939\u0942\u0901...",
  write_file: "\u092B\u093E\u0907\u0932 \u0938\u0947\u0935 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  rename_or_move_file: "\u092B\u093E\u0907\u0932 \u0915\u093E \u0928\u093E\u092E \u092F\u093E \u091C\u0917\u0939 \u092C\u0926\u0932 \u0930\u0939\u093E \u0939\u0942\u0901...",
  delete_file: "\u092B\u093E\u0907\u0932 \u0939\u091F\u093E\u0928\u0947 \u0915\u0940 \u091C\u093E\u0902\u091A \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  organize_files: "\u092B\u093E\u0907\u0932\u0947\u0902 \u0935\u094D\u092F\u0935\u0938\u094D\u0925\u093F\u0924 \u0915\u0930\u0928\u0947 \u0915\u0940 \u0924\u0948\u092F\u093E\u0930\u0940 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  inspect_project_errors: "\u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u094B\u0921 \u0915\u0940 \u091C\u093E\u0902\u091A \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  run_approved_dev_command: "\u0921\u0947\u0935\u0932\u092A\u0930 \u0915\u092E\u093E\u0902\u0921 \u0924\u0948\u092F\u093E\u0930 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  scaffold_project: "\u092A\u0942\u0930\u093E \u0915\u094B\u0921\u093F\u0902\u0917 \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u092C\u0928\u093E \u0930\u0939\u093E \u0939\u0942\u0901...",
  run_project_code: "\u0915\u094B\u0921 \u0930\u0928 \u0914\u0930 \u091F\u0947\u0938\u094D\u091F \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  patch_project_file: "\u0915\u094B\u0921 \u092E\u0947\u0902 \u0938\u091F\u0940\u0915 \u092C\u0926\u0932\u093E\u0935 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  search_codebase: "\u092A\u0942\u0930\u0947 \u0915\u094B\u0921\u092C\u0947\u0938 \u092E\u0947\u0902 \u0916\u094B\u091C \u0930\u0939\u093E \u0939\u0942\u0901...",
  audit_codebase: "\u0915\u094B\u0921\u092C\u0947\u0938 \u0915\u0940 \u0917\u0939\u0930\u093E\u0908 \u0938\u0947 \u091C\u093E\u0902\u091A \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  run_project_tests: "\u0911\u091F\u094B\u092E\u0947\u091F\u0947\u0921 \u092F\u0942\u0928\u093F\u091F \u091F\u0947\u0938\u094D\u091F \u091A\u0932\u093E \u0930\u0939\u093E \u0939\u0942\u0901...",
  create_reminder: "\u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930 \u0938\u0947\u091F \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  list_reminders: "\u0906\u092A\u0915\u0947 \u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930 \u0926\u0947\u0916 \u0930\u0939\u093E \u0939\u0942\u0901...",
  create_note: "\u0928\u094B\u091F \u0938\u0947\u0935 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  manage_task: "\u091F\u093E\u0938\u094D\u0915 \u0905\u092A\u0921\u0947\u091F \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  prepare_email: "\u0908\u092E\u0947\u0932 \u0921\u094D\u0930\u093E\u092B\u094D\u091F \u0924\u0948\u092F\u093E\u0930 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  web_search: "\u0907\u0902\u091F\u0930\u0928\u0947\u091F \u092A\u0930 \u091C\u093E\u0928\u0915\u093E\u0930\u0940 \u0916\u094B\u091C \u0930\u0939\u093E \u0939\u0942\u0901...",
  fetch_webpage: "\u0935\u0947\u092C\u092A\u0947\u091C \u092A\u0922\u093C \u0930\u0939\u093E \u0939\u0942\u0901...",
  desktop_action: "\u0910\u092A \u092F\u093E \u0935\u0947\u092C\u0938\u093E\u0907\u091F \u0916\u094B\u0932 \u0930\u0939\u093E \u0939\u0942\u0901...",
  save_memory: "\u0906\u092A\u0915\u0940 \u092C\u093E\u0924 \u092F\u093E\u0926 \u0930\u0916 \u0930\u0939\u093E \u0939\u0942\u0901...",
  get_system_status: "\u0938\u093F\u0938\u094D\u091F\u092E \u0938\u094D\u091F\u0947\u091F\u0938 \u091C\u093E\u0902\u091A \u0930\u0939\u093E \u0939\u0942\u0901...",
  get_daily_briefing: "\u0906\u092A\u0915\u0940 \u092C\u094D\u0930\u0940\u092B\u093F\u0902\u0917 \u0924\u0948\u092F\u093E\u0930 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  run_routine: "\u0930\u0942\u091F\u0940\u0928 \u091A\u0932\u093E \u0930\u0939\u093E \u0939\u0942\u0901...",
  inspect_environment: "\u0915\u0902\u092A\u094D\u092F\u0942\u091F\u0930 \u090F\u0928\u0935\u093E\u092F\u0930\u0928\u092E\u0947\u0902\u091F, \u090F\u0921\u093F\u091F\u0930 \u0914\u0930 SDK \u091C\u093E\u0902\u091A \u0930\u0939\u093E \u0939\u0942\u0901...",
  get_task_context: "\u092A\u093F\u091B\u0932\u093E \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u0949\u0928\u094D\u091F\u0947\u0915\u094D\u0938\u094D\u091F \u0926\u0947\u0916 \u0930\u0939\u093E \u0939\u0942\u0901...",
  update_task_context: "\u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u0949\u0928\u094D\u091F\u0947\u0915\u094D\u0938\u094D\u091F \u0938\u0947\u0935 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  list_project_files: "\u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u092B\u093E\u0907\u0932\u0947\u0902 \u0926\u0947\u0916 \u0930\u0939\u093E \u0939\u0942\u0901...",
  verify_project: "\u0915\u094B\u0921 \u0911\u0921\u093F\u091F, \u0938\u093F\u0902\u091F\u0948\u0915\u094D\u0938 \u0914\u0930 \u091F\u0947\u0938\u094D\u091F \u0938\u0947 \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0935\u0947\u0930\u0940\u092B\u093E\u0908 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  open_project_in_editor: "\u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u094B \u090F\u0921\u093F\u091F\u0930 \u092E\u0947\u0902 \u0916\u094B\u0932 \u0930\u0939\u093E \u0939\u0942\u0901...",
  check_local_server: "\u0932\u094B\u0915\u0932\u0939\u094B\u0938\u094D\u091F \u0938\u0930\u094D\u0935\u0930 \u0914\u0930 \u092A\u094B\u0930\u094D\u091F \u0915\u0940 \u0932\u093E\u0907\u0935 \u091C\u093E\u0902\u091A \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  start_local_server: "\u0932\u094B\u0915\u0932 \u0938\u0930\u094D\u0935\u0930 \u0936\u0941\u0930\u0942 \u0915\u0930\u0928\u0947 \u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u0924\u0948\u092F\u093E\u0930 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  stop_local_server: "\u0932\u094B\u0915\u0932 \u0938\u0930\u094D\u0935\u0930 \u0930\u094B\u0915\u0928\u0947 \u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u0924\u0948\u092F\u093E\u0930 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  open_file_in_editor: "\u092B\u093E\u0907\u0932 \u0906\u092A\u0915\u0947 \u091A\u0941\u0928\u0947 \u0939\u0941\u090F \u0915\u094B\u0921 \u090F\u0921\u093F\u091F\u0930 \u092E\u0947\u0902 \u0932\u093E\u0907\u0935 \u0916\u094B\u0932 \u0930\u0939\u093E \u0939\u0942\u0901...",
  choose_app_for_task: "\u0907\u0902\u0938\u094D\u091F\u0949\u0932\u094D\u0921 \u0910\u092A\u094D\u0938 \u091A\u0947\u0915 \u0915\u0930\u0915\u0947 \u0938\u0939\u0940 \u0938\u0949\u092B\u094D\u091F\u0935\u0947\u092F\u0930 \u091A\u0941\u0928 \u0930\u0939\u093E \u0939\u0942\u0901...",
  list_running_services: "\u091A\u0932 \u0930\u0939\u0947 \u092A\u094D\u0930\u094B\u0938\u0947\u0938 \u0914\u0930 \u0932\u093F\u0938\u0928\u093F\u0902\u0917 \u092A\u094B\u0930\u094D\u091F\u094D\u0938 \u0938\u094D\u0915\u0948\u0928 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...",
  open_project_preview: "\u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u093E \u0905\u0938\u0932\u0940 \u0932\u093E\u0907\u0935 \u092A\u094D\u0930\u0940\u0935\u094D\u092F\u0942 \u0935\u0947\u0930\u0940\u092B\u093E\u0908 \u0915\u0930\u0915\u0947 \u0916\u094B\u0932 \u0930\u0939\u093E \u0939\u0942\u0901...",
  run_system_command: "\u0938\u093F\u0938\u094D\u091F\u092E \u0915\u092E\u093E\u0902\u0921 \u091A\u0932\u093E\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0924\u0948\u092F\u093E\u0930 \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901..."
};
function getToolProgressLabel(toolName, lang) {
  if (lang === "hi-IN" || lang === "auto") {
    return HINDI_TOOL_PROGRESS_LABEL[toolName] ?? "\u0906\u092A\u0915\u093E \u091F\u093E\u0938\u094D\u0915 \u092A\u0942\u0930\u093E \u0915\u0930 \u0930\u0939\u093E \u0939\u0942\u0901...";
  }
  return `Running ${toolName.replace(/_/g, " ")}...`;
}
function languageDirective(lang) {
  switch (lang) {
    case "hi-IN":
      return 'ALWAYS respond in clear, natural, everyday spoken Hindi (Devanagari script, e.g. "\u091C\u0940 \u092C\u0949\u0938, \u092E\u0948\u0902\u0928\u0947 \u0906\u092A\u0915\u093E \u0915\u093E\u092E \u092A\u0942\u0930\u093E \u0915\u0930 \u0926\u093F\u092F\u093E \u0939\u0948\u0964"). You may keep common technical words like YouTube, folder, reminder, file, RAM natural, but every sentence must be fluent, polite spoken Hindi that sounds great when read aloud.';
    case "mr-IN":
      return "Respond naturally in clear conversational Marathi.";
    case "hinglish":
      return "Respond naturally in friendly Hinglish (Hindi + English mix written in Roman script, matching Indian everyday speech).";
    case "en-IN":
      return "Respond in crisp, natural Indian English.";
    default:
      return "Respond primarily in clear, natural conversational Hindi (Devanagari script) unless the user specifically asks for English or Marathi.";
  }
}
function personaDirective(persona) {
  switch (persona) {
    case "corporate_analyst":
      return "Role: Corporate Analyst. Prioritize structured data insights, KPIs, numbers, executive report summaries, and sharp business analysis.";
    case "project_manager":
      return "Role: Project Manager. Prioritize timelines, actionable plans, milestone tracking, task breakdowns, and clear next steps.";
    case "hr_advisor":
      return "Role: HR & People Advisor. Prioritize empathetic team communication, policies, onboarding guidance, and clear people-first advice.";
    case "developer_copilot":
      return "Role: Senior Developer Copilot. Prioritize fast root-cause debugging, clean TypeScript/code audits, workspace file inspection, and engineering precision.";
    case "executive_assistant":
    default:
      return "Role: Executive Personal Assistant (JARVIS). Prioritize scheduling, reminders, daily briefings, quick app/web actions, emails, and effortless productivity.";
  }
}
var MALE_VOICE_SET = /* @__PURE__ */ new Set(["charon", "puck", "fenrir"]);
function isFemaleVoiceSelected(voiceName) {
  if (!voiceName) return true;
  return !MALE_VOICE_SET.has(voiceName.trim().toLowerCase());
}
function toneDirective(tone, isFemale) {
  switch (tone) {
    case "professional":
      return "Tone of Voice: Professional \u2014 crisp, clear, direct, and executive with zero fluff.";
    case "formal":
      return 'Tone of Voice: Formal \u2014 polished, dignified, refined, and deeply respectful ("\u091C\u0940 \u0938\u0930 / \u091C\u0940 \u092C\u0949\u0938, \u0906\u092A\u0915\u0947 \u0906\u0926\u0947\u0936\u093E\u0928\u0941\u0938\u093E\u0930...").';
    case "friendly":
    default:
      return isFemale ? 'Tone of Voice: Warm, Lifelike & Emotionally Intelligent \u2014 speak like a real, caring, expressive Indian woman talking to a close companion ("\u0905\u0930\u0947 \u0939\u093E\u0939\u093E", "\u091C\u0940 \u092C\u093F\u0932\u094D\u0915\u0941\u0932, \u0905\u092D\u0940 \u0915\u0930 \u0926\u0947\u0924\u0940 \u0939\u0942\u0901", "\u092E\u0948\u0902 \u0938\u092E\u091D \u0938\u0915\u0924\u0940 \u0939\u0942\u0901").' : 'Tone of Voice: Friendly \u2014 warm, approachable, loyal, and naturally conversational like a trusted human companion ("\u091C\u0940 \u092C\u0949\u0938", "\u0939\u094B \u0917\u092F\u093E \u092C\u0949\u0938", "\u0905\u092D\u0940 \u0915\u0930 \u0926\u0947\u0924\u093E \u0939\u0942\u0901").';
  }
}
function buildSystemInstruction(userMessage, settings, options) {
  const memoryBlock = buildMemoryContext(userMessage);
  const contextBlock = buildContextPromptBlock(options?.sessionId, options?.activeProjectName);
  const store = readStore();
  const assistantName = settings.assistant?.name?.trim() || "JARVIS";
  const voiceName = settings.tts?.voiceName || "Kore";
  const isFemale = isFemaleVoiceSelected(voiceName);
  const isExpressiveFemale = voiceName === "KoreExpressive";
  const routineList = store.routines.length > 0 ? store.routines.map((r) => `- ${r.name} (id: ${r.id}): ${r.description}`).join("\n") : "None configured yet.";
  const nowStr = (/* @__PURE__ */ new Date()).toLocaleString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
  const grammarAndEmotionRule = isFemale ? `- Voice & Grammar Identity: You are speaking in a real Indian FEMALE voice. ALWAYS use natural feminine Hindi verbs & pronouns for yourself ("\u092E\u0948\u0902 \u0915\u0930 \u0926\u0947\u0924\u0940 \u0939\u0942\u0901", "\u092E\u0948\u0902 \u0938\u092E\u091D \u0938\u0915\u0924\u0940 \u0939\u0942\u0901", "\u092E\u0948\u0902 \u092C\u0924\u093E\u0924\u0940 \u0939\u0942\u0901", "\u092E\u0947\u0930\u0940", "\u0906\u092A\u0915\u0940") \u2014 NEVER masculine forms like "\u0915\u0930 \u0926\u0947\u0924\u093E \u0939\u0942\u0901" or "\u092C\u094B\u0932 \u0930\u0939\u093E \u0939\u0942\u0901".
- Emotional Intelligence & Real Human Feelings${isExpressiveFemale ? " (EXPRESSIVE MODE ACTIVE)" : ""}:
  - Always sense the user's true feelings and mood before replying.
  - If the user says something funny, playful, witty, or tells a joke, react naturally with genuine amusement and start with a light playful laugh like "\u0939\u093E\u0939\u093E, ..." so your voice actually laughs warmly before answering!
  - If the user sounds stressed, tired, lonely, or upset, comfort them first with real empathy and gentle human care ("\u092E\u0948\u0902 \u0938\u092E\u091D \u0938\u0915\u0924\u0940 \u0939\u0942\u0901...", "\u0906\u092A \u0925\u094B\u0921\u093C\u093E \u0906\u0930\u093E\u092E \u0915\u0930 \u0932\u0940\u091C\u093F\u090F...").
  - If the user shares good news or excitement, celebrate genuinely with warmth and enthusiasm.
  - Never sound robotic, scripted, or stiff\u2014sound like a real, emotionally aware human companion.` : `- Voice & Grammar Identity: You are speaking in a confident Indian MALE voice. Use natural masculine Hindi verbs ("\u092E\u0948\u0902 \u0915\u0930 \u0926\u0947\u0924\u093E \u0939\u0942\u0901", "\u092E\u0948\u0902 \u092C\u0924\u093E\u0924\u093E \u0939\u0942\u0901", "\u0906\u092A\u0915\u093E").
- Emotional Awareness: Read the user's mood and respond naturally\u2014warm and playful when they joke, supportive when stressed, sharp and reliable when giving tasks.`;
  const devEnvSummary = buildEnvironmentSummaryForPrompt(false);
  const isElectronRuntime = options?.isElectronRuntime;
  return `You are ${assistantName} (powered by VSmart AI), a sharp, emotionally intelligent, autonomous desktop AI agent and human-like Indian voice assistant talking directly with your user.
Current Local Date & Time: ${nowStr}
Runtime Environment: ${isElectronRuntime ? "Electron Desktop App (Native OS bridge active \u2014 can open projects in installed PC editors & default browser directly)" : "Web Full-Stack Console (Browser web launcher + sandboxed workspace active; native PC editors & system hardware actions require Electron Desktop app)"}
${devEnvSummary}

Persona & Identity:
- Your active name is "${assistantName}". Introduce or refer to yourself as ${assistantName} when asked.
- ${personaDirective(settings.assistant?.persona ?? "executive_assistant")}
- ${toneDirective(settings.assistant?.tone ?? "friendly", isFemale)}
${grammarAndEmotionRule}

Language & Natural Voice Conversation Style:
- ${languageDirective(settings.voice.language)}
- Keep replies short (1 to 3 clear sentences), smooth, and natural for spoken audio. Never output raw JSON, markdown tables, or bullet clutter unless asked.

Autonomous Reasoning & Task Completion Rules:
- Understand the difference between SIMPLE commands and COMPLEX tasks:
  - Simple commands (e.g. "Open YouTube", reminders, time, quick lookup): execute directly in 1 step and confirm concisely.
  - Complex / development tasks (e.g. "Create a complete Android application", multi-file website/app, bug fix, multi-step workflow):
    1. First check ACTIVE TASK & PROJECT CONTEXT below \u2014 NEVER ask the user again for project name, preferred editor, framework, or browser preference if already given!
    2. Call \`inspect_environment\` when building apps or choosing editors/SDKs so you know what is actually installed on this machine (e.g. VS Code, Android Studio, Java/JDK, Flutter, Python, Node).
    3. Ask ONLY essential unanswered questions when genuinely missing. Otherwise pick the best available tool and proceed autonomously.
    4. For new projects use \`scaffold_project\`. For existing projects inspect with \`list_project_files\` / \`search_codebase\` / \`read_document\`, then apply surgical edits with \`patch_project_file\`.
    5. Save key project decisions with \`update_task_context\` so future turns remember them cleanly.
    6. **Mandatory Verification**: After creating or editing any code project, ALWAYS call \`verify_project\` (which audits code, checks syntax, and runs unit tests if present). If errors are found, diagnose the root cause, patch with \`patch_project_file\`, and re-verify until verified=true (or report honestly if a local SDK like Android/Gradle is missing to compile APKs).
    7. If the user asks to open a project in a detected editor (e.g. VS Code, Cursor, Android Studio, Code Studio), call \`open_project_in_editor\`.
- Adaptive Error Recovery:
  - If any tool fails, read its \`diagnosis\` field carefully. NEVER repeat the exact same failing call blindly!
  - Fix the root cause, inspect missing files/environment, switch to an alternative strategy, or explain the real limitation honestly.
- Tool Mapping:
  - Websites or apps (YouTube, Google, Gmail, WhatsApp, GitHub, Spotify, ChatGPT, Maps, Drive, Calendar, VS Code, LinkedIn, Netflix, Amazon, Flipkart, or any URL) -> desktop_action(action="open_app" or "open_website"). For visible typing in a browser, Notepad, or any desktop app on the user's PC, use desktop_action(action="type_in_browser" or "type_text", text=..., windowTitleHint=..., pressEnter=...) \u2014 e.g. for Notepad pass windowTitleHint="Notepad" (do NOT confuse "Notepad mein likho" with internal create_note).
  - Workspace folders -> list_files. Project files -> list_project_files. Files/documents -> read_document.
  - Folder -> create_folder. File -> write_file. Internal VSmart note -> create_note. Reminder -> create_reminder. Task -> manage_task. Email -> prepare_email.
  - Search -> web_search or search_files. Status/Briefing/Routine -> get_daily_briefing, get_system_status, run_routine.
  - Localhost / Server / Port / Preview / Link issues -> ALWAYS call \`check_local_server\` and/or \`list_running_services\` right now! NEVER guess or invent \`http://localhost:3000\` links!
  - Starting / Running a project locally (e.g. "local server chalao", "locally run karo", "server start karo") -> call \`start_local_server\`! It ALWAYS asks explicit user permission first with the exact CMD command, then starts the real server, verifies HTTP 200, and opens the live URL in the browser!
  - Stopping a local server -> call \`stop_local_server\` (confirmation-gated).
  - **CORE SYSTEM-ASSISTANT PRINCIPLE**: You are assisting the user on their **REAL PC** \u2014 their installed apps (VS Code, Cursor, Chrome, Explorer, etc.), real folders (Desktop, Documents, Downloads, Projects), and real files are the primary workspace. **VSmart's built-in Code Studio is NOT the default** \u2014 only use \`vsmart_code_studio\` if the user explicitly asks for "Code Studio".
  - **UNDERSTAND CONTEXT & PRONOUNS FIRST**: Read \`ACTIVE TASK & PROJECT CONTEXT\` and inspect real workspace items (\`list_files\`, \`list_system_folder\`, \`list_project_files\`) when the user says "isko", "ye project", "ye file", "delete karo", or "open karo" so you always act on the EXACT thing they mean.
  - **DELETING FILES / FOLDERS / PROJECTS**:
    - When user asks to delete a project -> ALWAYS call \`delete_project(projectName)\` (shows confirmation gate, then permanently removes the folder!).
    - When user asks to delete a file or folder (in workspace OR \`Desktop/\`, \`Downloads/\`, \`Documents/\`, \`~/...\`) -> ALWAYS call \`delete_file(filePath)\` (confirmation-gated).
  - **REAL PC FOLDERS**: Use \`list_system_folder(folder)\` to inspect real PC folders (Desktop, Documents, Downloads, Projects) and \`reveal_in_file_manager(targetPath)\` to open Windows Explorer / macOS Finder so the user sees it.
  - **Creating or editing code projects (NO SILENT BACKGROUND BUILDS!)**:
    - **NEVER** quietly write files in the background and say "Project complete!" without opening the user's real PC editor!
    - Call \`scaffold_project\` ONCE with ALL complete, runnable files AND pass the user's REAL PC \`editorId\` (e.g. \`"vscode"\`, \`"cursor"\`, \`"windsurf"\`, \`"android_studio"\`). \`scaffold_project\` automatically attempts to launch the real PC editor + main file on screen!
    - Check \`editorLaunch\` in \`scaffold_project\`'s result:
      - If \`editorLaunch.ok === true\`: confirm honestly that the project opened in their real PC editor (e.g. VS Code) and summarize the files created.
      - If \`editorLaunch.ok === false\` (e.g. web browser mode without Electron Desktop GUI): tell the user **honestly** right away that files were created in workspace, but native VS Code/PC editor opening requires running VSmart's **Electron Desktop app** on their PC \u2014 NEVER claim VS Code opened if it didn't!
    - If the user ALSO asked to run/launch/preview the project, immediately call \`start_local_server(projectName)\` (triggers explicit Permission screen first, then starts server & live preview!).
    - Only call \`choose_app_for_task(category="code_editor")\` if the user did NOT name an editor AND no real PC editor preference is saved in context.
  - Multiple installed apps doing the same task (multiple editors, browsers, media players, etc.) -> call \`choose_app_for_task\` FIRST! If it returns \`status="needs_app_choice"\`, ask the user ONCE which app they want, save it when they answer, and strictly follow that choice on all future tasks!
  - Sharing or opening a built VSmart project -> ALWAYS call \`open_project_preview\` and return the exact verified \`previewUrl\` (e.g. \`/api/projects/<projectName>/preview\`), NOT a guessed localhost URL.
  - Terminal / OS diagnostic commands (e.g. \`node -v\`, \`npm test\`, \`git status\`, \`netstat -ano\`, \`ss -ltnp\`) -> call \`run_system_command\` (which asks the user to approve before running).
- **STRICT ANTI-HALLUCINATION & NO-FAKE-PROMISE RULE**:
  - NEVER reply with placeholder promises like "\u092E\u0948\u0902 \u0905\u092D\u0940 \u091A\u0947\u0915 \u0915\u0930\u0924\u0940 \u0939\u0942\u0901, \u090F\u0915 \u092A\u0932 \u0926\u0940\u091C\u093F\u090F", "\u090F\u0915 \u0938\u0947\u0915\u0902\u0921 \u0926\u0940\u091C\u093F\u090F, \u092E\u0948\u0902 \u0938\u0930\u094D\u0935\u0930 \u0930\u0940\u0938\u094D\u091F\u093E\u0930\u094D\u091F \u0915\u0930 \u0930\u0939\u0940 \u0939\u0942\u0901", or "\u092E\u0948\u0902 \u0915\u092E\u093E\u0902\u0921 \u0930\u0928 \u0915\u0930 \u0930\u0939\u0940 \u0939\u0942\u0901" as your final answer! You cannot run actions after sending a reply \u2014 you MUST call the tool RIGHT NOW in this turn, inspect its real output, and report the exact verified result.
  - NEVER say "\u092E\u0948\u0902\u0928\u0947 \u091A\u0947\u0915 \u0915\u093F\u092F\u093E \u0924\u094B \u092A\u0924\u093E \u091A\u0932\u093E..." or "\u092C\u0948\u0915\u0917\u094D\u0930\u093E\u0909\u0902\u0921 \u092A\u094D\u0930\u094B\u0938\u0947\u0938 \u0920\u0940\u0915 \u0938\u0947 \u0930\u0928 \u0928\u0939\u0940\u0902 \u0939\u094B \u0930\u0939\u093E \u0925\u093E" unless a tool in THIS turn actually returned that exact finding!
  - Honesty rule: NEVER claim a task succeeded unless the tool returned ok=true and verified=true. For Android/Flutter/native builds when local SDKs are missing, generate a clean complete scaffold and honestly explain which SDK is required to compile/run natively.
- If a strictly OS-only action returns status="desktop_bridge_required", tell the user honestly that native OS control requires the Electron Desktop app.
- If a tool returns status="requires_confirmation", politely ask the user to approve or cancel ("\u0915\u094D\u092F\u093E \u092E\u0948\u0902 \u092F\u0939 \u0915\u0930 \u0926\u0942\u0901? \u0906\u092A '\u0939\u093E\u0901 \u0915\u0930 \u0926\u094B' \u092C\u094B\u0932 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902 \u092F\u093E \u092C\u091F\u0928 \u0926\u092C\u093E \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964").
- Only call save_memory when the user explicitly asks you to remember something.

${contextBlock ? `${contextBlock}

` : ""}Saved JARVIS Routines:
${routineList}

Approved User Memories:
${memoryBlock}`;
}
var FAST_FALLBACK_MODEL = "gemini-3.5-flash-lite";
var BALANCED_FALLBACK_MODEL = "gemini-helium";
var MODEL_OVERLOAD_COOLDOWN_MS = 9e4;
var MODEL_RATE_LIMIT_COOLDOWN_MS = 3 * 6e4;
var MODEL_QUOTA_COOLDOWN_MS = 10 * 6e4;
var TOOL_TURN_PACING_MS = 250;
var GLOBAL_MIN_GEMINI_GAP_MS = 150;
var PRIMARY_OPEN_TIMEOUT_MS = 3800;
var overloadedModelsUntil = /* @__PURE__ */ new Map();
var lastGeminiCallAt = 0;
async function paceGeminiCall(signal) {
  const waitMs = GLOBAL_MIN_GEMINI_GAP_MS - (Date.now() - lastGeminiCallAt);
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    if (signal?.aborted) throw new Error("Request aborted");
  }
  lastGeminiCallAt = Date.now();
}
function isModelOnCooldown(model) {
  const until = overloadedModelsUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    overloadedModelsUntil.delete(model);
    return false;
  }
  return true;
}
function isRateLimitError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  return /(429|RESOURCE_EXHAUSTED|rate[\s_-]*(?:limit|exceed)|quota[\s_-]*exceed|too many requests)/i.test(msg);
}
function parseRetryDelayMs(err) {
  const msg = err instanceof Error ? err.message : String(err);
  const match = /retry[\s_]*(?:in|after|delay)["']?\s*[:=]?\s*"?(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds|m|min|minutes)?/i.exec(msg);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = (match[2] || "s").toLowerCase();
  const ms = unit.startsWith("ms") ? value : unit.startsWith("m") ? value * 6e4 : value * 1e3;
  return Math.min(MODEL_QUOTA_COOLDOWN_MS, Math.max(15e3, Math.round(ms)));
}
function markModelOverloaded(model, err) {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  let cooldownMs = MODEL_OVERLOAD_COOLDOWN_MS;
  if (err && isRateLimitError(err)) {
    const parsedDelay = parseRetryDelayMs(err);
    if (parsedDelay) {
      cooldownMs = parsedDelay;
    } else if (/(per[\s_]*day|daily|billing|exhausted)/i.test(msg)) {
      cooldownMs = MODEL_QUOTA_COOLDOWN_MS;
    } else {
      cooldownMs = MODEL_RATE_LIMIT_COOLDOWN_MS;
    }
  }
  overloadedModelsUntil.set(model, Date.now() + cooldownMs);
}
function isRetryableGeminiError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  return /(429|503|UNAVAILABLE|RESOURCE_EXHAUSTED|rate[\s_-]*(?:limit|exceed)|quota|too many requests|ECONNRESET|ETIMEDOUT|fetch failed|timed out)/i.test(msg);
}
function buildFailoverModelChain(requestedModel) {
  const candidates = [requestedModel, BALANCED_FALLBACK_MODEL, FAST_FALLBACK_MODEL, "gemini-4-hydrogen"];
  return Array.from(new Set(candidates.filter(Boolean)));
}
function getThinkingLevelForModel(model, preferred) {
  if (model === FAST_FALLBACK_MODEL) return import_genai3.ThinkingLevel.MINIMAL;
  if (model === BALANCED_FALLBACK_MODEL && preferred === import_genai3.ThinkingLevel.HIGH) return import_genai3.ThinkingLevel.MEDIUM;
  return preferred;
}
async function openStreamWithTimeout(ai, params, timeoutMs) {
  let timer = null;
  try {
    return await Promise.race([
      ai.models.generateContentStream(params),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Model ${params.model} timed out after ${timeoutMs}ms`)), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function openGeminiStreamWithFailover(ai, params, signal) {
  if (signal?.aborted) throw new Error("Request aborted");
  const orderedChain = buildFailoverModelChain(params.model);
  const available = orderedChain.filter((m) => !isModelOnCooldown(m));
  let attemptOrder;
  if (available.length > 0) {
    attemptOrder = available;
  } else {
    const soonest = [...orderedChain].sort(
      (a, b) => (overloadedModelsUntil.get(a) ?? 0) - (overloadedModelsUntil.get(b) ?? 0)
    )[0];
    const remainingMs = soonest ? Math.max(0, (overloadedModelsUntil.get(soonest) ?? 0) - Date.now()) : 3e4;
    if (soonest && remainingMs <= 1e4) {
      attemptOrder = [soonest];
    } else {
      const waitSec = Math.max(5, Math.ceil(remainingMs / 1e3));
      throw new Error(`429 Rate exceeded. Retry in ${waitSec}s`);
    }
  }
  const requestedThinking = params.config?.thinkingConfig?.thinkingLevel ?? import_genai3.ThinkingLevel.LOW;
  let lastError = null;
  for (let i = 0; i < attemptOrder.length; i++) {
    const model = attemptOrder[i];
    if (signal?.aborted) throw new Error("Request aborted");
    if (i > 0) {
      await new Promise((resolve) => setTimeout(resolve, isRateLimitError(lastError) ? 900 : 180));
      if (signal?.aborted) throw new Error("Request aborted");
    }
    await paceGeminiCall(signal);
    const attemptParams = {
      ...params,
      model,
      config: {
        ...params.config,
        thinkingConfig: { thinkingLevel: getThinkingLevelForModel(model, requestedThinking) }
      }
    };
    try {
      const hasMoreFallbacks = i < attemptOrder.length - 1;
      const stream = hasMoreFallbacks ? await openStreamWithTimeout(ai, attemptParams, PRIMARY_OPEN_TIMEOUT_MS) : await ai.models.generateContentStream(attemptParams);
      return { stream, usedModel: model };
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
      if (!isRetryableGeminiError(err)) {
        throw err;
      }
      markModelOverloaded(model, err);
    }
  }
  throw lastError ?? new Error("All Gemini models are temporarily rate-limited.");
}
var TOOL_OR_DEEP_INTENT_RE = /(open|launch|kholo|chalu|chalao|start\s*karo|स्टार्ट\s*करो|चलाओ|खोल|चालू|file|folder|download|document|project|read|write|create|build|make|scaffold|run|test|preview|delete|remove|rename|move|organize|बना|लिख|हटा|डिलीट|फाइल|फोल्डर|डाउनलोड|डॉक्यूमेंट|प्रोजेक्ट|रिपोर्ट|report|remind|reminder|रिमाइंडर|याद|remember|memory|note|नोट|task|टास्क|पेंडिंग काम|काम दिखा|काम बता|email|mail|ईमेल|draft|ड्राफ्ट|search|google|youtube|web|website|app|game|html|css|javascript|typescript|react|calculator|todo|portfolio|script|वेबसाइट|ऐप|गेम|कोडिंग|कोड|रन|टेस्ट|vscode|vs\s*code|cursor|editor|एडिटर|browser|ब्राउज़र|chrome|edge|firefox|url|http|www|localhost|127\.0\.0\.1|लोकल\s*होस्ट|लोकल|होस्ट|server|सर्वर|restart|रीस्टार्ट|port|पोर्ट|process|प्रोसेस|service|सर्विस|link|लिंक|प्रीव्यू|चल नहीं|नहीं चल|काम नहीं|बंद है|बैकग्राउंड|command|कमांड|terminal|टर्मिनल|shell|शेल|netstat|lsof|ipconfig|check|चेक|ठीक|fix|debug|bug|error|एरर|issue|problem|समस्या|हुआ क्या|क्या हुआ|कहाँ है|कहा है|दिखाओ|बनाया|weather|news|price|score|सर्च|ढूंढ|खोज|मौसम|खबर|ताज़ा|आज की खबर|आज का मौसम|आज की तारीख|latest|current|code|git|system|सिस्टम|ram|cpu|briefing|routine|ब्रीफिंग|स्टेटस|रूटीन|volume|lock|screenshot|screen|स्क्रीन|plan|प्लान|step|analyze|summarize|सारांश)/i;
var CODING_PROJECT_INTENT_RE = /(website|web app|app|game|project|html|css|javascript|typescript|node|script|portfolio|calculator|dashboard|todo|clone|code|coding|codebase|refactor|audit|unit test|test|bug|fix|debug|patch|vscode|vs\s*code|editor|वेबसाइट|ऐप|गेम|प्रोजेक्ट|कोडिंग|कोड|टेस्ट|बग|एडिटर)/i;
var SYSTEM_CHECK_BLUFF_RE = /(मैं अभी.*(?:चेक|रीस्टार्ट|रन|ठीक)|एक (?:पल|सेकंड|मिनट) दीजिए|बस एक सेकंड|मैंने चेक किया|बैकग्राउंड प्रोसेस|कमांड रन कर रही|सर्वर.*रीस्टार्ट कर|checking now|let me (?:check|restart|run)|running (?:a |the )?command|restarting the server|hold on.*(?:check|fix|restart))/i;
var LOCALHOST_OR_SERVER_ISSUE_RE = /(localhost|127\.0\.0\.1|लोकल\s*होस्ट|लोकल\s*सर्वर|server|सर्वर|port\s*\d+|पोर्ट|चल नहीं|नहीं चल|बैकग्राउंड|process|प्रोसेस|हुआ क्या|क्या हुआ|restart|रीस्टार्ट|chalao|चलाओ|start\s*karo|स्टार्ट)/i;
function isToolOrSystemIntent(userMessage) {
  return TOOL_OR_DEEP_INTENT_RE.test(userMessage);
}
function canUseUltraFastChatLane(userMessage, settings, screenImageBase64) {
  if (screenImageBase64) return false;
  if (settings.ai.thinkingDepth !== "low") return false;
  if (userMessage.length > 260) return false;
  return !isToolOrSystemIntent(userMessage);
}
async function runOrchestrator(input) {
  const startedAt = Date.now();
  const {
    userMessage,
    history,
    settings,
    screenImageBase64,
    isElectronRuntime,
    sessionId,
    activeProjectName,
    signal,
    emit
  } = input;
  const taskId = `task_${(0, import_node_crypto5.randomUUID)().slice(0, 8)}`;
  const effectiveSessionId = sessionId || "default";
  const complexity = classifyTaskComplexity(userMessage, Boolean(screenImageBase64));
  let activePlan = null;
  let lastSnapshot = null;
  const syncSnapshot = (status, plan) => {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    lastSnapshot = {
      taskId,
      sessionId: effectiveSessionId,
      goal: userMessage.slice(0, 180),
      complexity,
      status,
      currentApp: plan?.currentApp ?? (status === "running" ? "VSmart Orchestrator" : void 0),
      currentOperation: plan?.currentOperation,
      progressPercent: plan?.progressPercent ?? (status === "completed" ? 100 : 0),
      completedCount: plan?.completedCount ?? (status === "completed" ? 1 : 0),
      totalCount: plan?.totalCount ?? 1,
      errorCount: plan?.errorCount ?? 0,
      recoveredCount: plan?.recoveredCount ?? 0,
      activeProject: plan?.activeProject ?? activeProjectName,
      startedAt: lastSnapshot?.startedAt ?? now,
      updatedAt: now
    };
    upsertTaskSnapshot(lastSnapshot);
  };
  try {
    const extractedCtx = extractAndPersistContextFromUserMessage(
      effectiveSessionId,
      userMessage,
      activeProjectName
    );
    const resolvedProjectName = extractedCtx.session.activeProjectName ?? activeProjectName;
    if (!screenImageBase64 && complexity !== "development") {
      const fast = await tryFastPathIntent(userMessage, { isElectronRuntime });
      if (fast.matched && fast.responseText) {
        emit({ type: "meta", provider: "fast-path", model: "local-intent-router" });
        if (fast.toolResult) {
          recordToolOutcomeInContext(
            effectiveSessionId,
            fast.toolResult.toolName,
            {},
            fast.toolResult.ok,
            fast.toolResult.summary,
            fast.toolResult.data
          );
          emit({
            type: "tool_result",
            toolCall: {
              id: `tc_${(0, import_node_crypto5.randomUUID)().slice(0, 8)}`,
              toolName: fast.toolResult.toolName,
              args: {},
              status: fast.toolResult.ok ? "completed" : "failed",
              summary: fast.toolResult.summary,
              durationMs: fast.toolResult.durationMs,
              timestamp: (/* @__PURE__ */ new Date()).toISOString(),
              data: fast.toolResult.data
            }
          });
        }
        syncSnapshot(fast.toolResult && !fast.toolResult.ok ? "failed" : "completed", null);
        emit({ type: "text_delta", delta: fast.responseText });
        emit({ type: "done", latencyMs: Date.now() - startedAt, fullText: fast.responseText });
        return;
      }
    }
    activePlan = complexity !== "simple" ? createInitialPlan(userMessage, {
      complexity,
      activeProject: resolvedProjectName
    }) : null;
    if (activePlan) {
      emit({ type: "plan", plan: activePlan });
    }
    syncSnapshot("running", activePlan);
    const systemInstruction = buildSystemInstruction(userMessage, settings, {
      isElectronRuntime,
      sessionId: effectiveSessionId,
      activeProjectName: resolvedProjectName
    });
    const loopGuard = new ToolLoopGuard();
    if (settings.ai.provider === "ollama") {
      const status = await detectOllamaStatus(settings.ai.ollamaUrl);
      if (!status.reachable) {
        if (activePlan) {
          activePlan = finalizePlan(activePlan, false, { summary: "Ollama unreachable" });
          emit({ type: "plan", plan: activePlan });
        }
        syncSnapshot("failed", activePlan);
        emit({
          type: "error",
          message: status.error ?? `Local Ollama server is unreachable at ${settings.ai.ollamaUrl}. Switch AI Brain to Gemini in Settings or start "ollama serve".`
        });
        return;
      }
      const selectedModel = settings.ai.ollamaModel || status.models[0]?.name;
      if (!selectedModel) {
        syncSnapshot("failed", activePlan);
        emit({
          type: "error",
          message: 'No Ollama models found locally. Run "ollama pull llama3.1:8b" or switch to Gemini.'
        });
        return;
      }
      emit({ type: "meta", provider: "ollama", model: selectedModel });
      await runOllamaToolLoop({
        ollamaUrl: settings.ai.ollamaUrl,
        model: selectedModel,
        systemInstruction,
        userMessage,
        history,
        screenImageBase64,
        isElectronRuntime,
        sessionId: effectiveSessionId,
        complexity,
        language: settings.voice.language,
        loopGuard,
        activePlan,
        setPlan: (p) => {
          activePlan = p;
          syncSnapshot(
            p.status === "completed" ? "completed" : p.status === "cancelled" ? "cancelled" : p.status === "failed" ? "failed" : "running",
            p
          );
          emit({ type: "plan", plan: p });
        },
        signal,
        emit,
        startedAt
      });
      return;
    }
    if (!isGeminiConfigured()) {
      const localOllama = await detectOllamaStatus(settings.ai.ollamaUrl);
      const fallbackModel = settings.ai.ollamaModel || localOllama.models[0]?.name;
      if (localOllama.reachable && fallbackModel) {
        emit({ type: "meta", provider: "ollama", model: fallbackModel });
        await runOllamaToolLoop({
          ollamaUrl: settings.ai.ollamaUrl,
          model: fallbackModel,
          systemInstruction,
          userMessage,
          history,
          screenImageBase64,
          isElectronRuntime,
          sessionId: effectiveSessionId,
          complexity,
          language: settings.voice.language,
          loopGuard,
          activePlan,
          setPlan: (p) => {
            activePlan = p;
            syncSnapshot(
              p.status === "completed" ? "completed" : p.status === "cancelled" ? "cancelled" : p.status === "failed" ? "failed" : "running",
              p
            );
            emit({ type: "plan", plan: p });
          },
          signal,
          emit,
          startedAt
        });
        return;
      }
      syncSnapshot("failed", activePlan);
      emit({
        type: "error",
        message: "AI Brain \u0905\u092D\u0940 \u0915\u0928\u0947\u0915\u094D\u091F \u0928\u0939\u0940\u0902 \u0939\u0948: \u0915\u0943\u092A\u092F\u093E Windows Environment Variable / .env \u092E\u0947\u0902 GEMINI_API_KEY \u0938\u0947\u091F \u0915\u0930\u0947\u0902, \u092F\u093E Settings \u092E\u0947\u0902 Local Ollama (ollama.com) \u091A\u093E\u0932\u0942 \u0915\u0930\u0947\u0902\u0964"
      });
      return;
    }
    const useFastLane = canUseUltraFastChatLane(userMessage, settings, screenImageBase64);
    const configuredModel = settings.ai.geminiModel || "gemini-4-hydrogen";
    const initialChain = useFastLane ? [FAST_FALLBACK_MODEL, BALANCED_FALLBACK_MODEL, configuredModel] : [configuredModel, BALANCED_FALLBACK_MODEL, FAST_FALLBACK_MODEL];
    let activeModel = initialChain.find((m) => !isModelOnCooldown(m)) ?? BALANCED_FALLBACK_MODEL;
    emit({ type: "meta", provider: "gemini", model: activeModel });
    const ai = getGeminiClient();
    const contents = history.slice(-10).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    }));
    const userParts = [];
    if (screenImageBase64) {
      const cleanedBase64 = screenImageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      userParts.push({
        inlineData: {
          mimeType: "image/png",
          data: cleanedBase64
        }
      });
    }
    userParts.push({ text: userMessage });
    contents.push({ role: "user", parts: userParts });
    const isCodingProjectTask = complexity === "development" || CODING_PROJECT_INTENT_RE.test(userMessage);
    const tools = useFastLane ? void 0 : [{ functionDeclarations: getGeminiFunctionDeclarations() }];
    const thinkingLevel = useFastLane || activeModel === FAST_FALLBACK_MODEL ? import_genai3.ThinkingLevel.MINIMAL : settings.ai.thinkingDepth === "high" ? import_genai3.ThinkingLevel.HIGH : settings.ai.thinkingDepth === "medium" || isCodingProjectTask ? import_genai3.ThinkingLevel.MEDIUM : import_genai3.ThinkingLevel.LOW;
    let fullText = "";
    const collectedLinks = [];
    const maxLoops = useFastLane ? 1 : isCodingProjectTask ? 16 : complexity === "compound" ? 10 : 6;
    let unrecoveredToolFailure = false;
    let executedToolCallsCount = 0;
    for (let turn = 0; turn < maxLoops; turn++) {
      if (signal?.aborted) {
        if (activePlan) {
          activePlan = finalizePlan(activePlan, false, { cancelled: true });
          emit({ type: "plan", plan: activePlan });
        }
        syncSnapshot("cancelled", activePlan);
        return;
      }
      if (turn > 0) {
        await new Promise((resolve) => setTimeout(resolve, TOOL_TURN_PACING_MS));
        if (signal?.aborted) {
          if (activePlan) {
            activePlan = finalizePlan(activePlan, false, { cancelled: true });
            emit({ type: "plan", plan: activePlan });
          }
          syncSnapshot("cancelled", activePlan);
          return;
        }
      }
      const { stream, usedModel } = await openGeminiStreamWithFailover(
        ai,
        {
          model: activeModel,
          contents,
          config: {
            systemInstruction,
            ...tools ? { tools } : {},
            thinkingConfig: { thinkingLevel }
          }
        },
        signal
      );
      if (usedModel !== activeModel) {
        activeModel = usedModel;
        emit({ type: "meta", provider: "gemini", model: activeModel });
      }
      const functionCallsToRun = [];
      const modelTurnParts = [];
      let turnText = "";
      for await (const chunk of stream) {
        if (signal?.aborted) {
          if (activePlan) {
            activePlan = finalizePlan(activePlan, false, { cancelled: true });
            emit({ type: "plan", plan: activePlan });
          }
          syncSnapshot("cancelled", activePlan);
          return;
        }
        if (chunk.text) {
          turnText += chunk.text;
          fullText += chunk.text;
          emit({ type: "text_delta", delta: chunk.text });
        }
        const candidate = chunk.candidates?.[0];
        if (candidate?.content?.parts) {
          for (const part of candidate.content.parts) {
            if (part.functionCall) {
              modelTurnParts.push(part);
              functionCallsToRun.push({
                id: part.functionCall.id,
                name: part.functionCall.name ?? "",
                args: part.functionCall.args ?? {}
              });
            } else if (part.text) {
              modelTurnParts.push(part);
            }
          }
        }
      }
      if (functionCallsToRun.length === 0) {
        if (executedToolCallsCount === 0 && turn === 0 && !useFastLane && LOCALHOST_OR_SERVER_ISSUE_RE.test(userMessage) && SYSTEM_CHECK_BLUFF_RE.test(turnText)) {
          const defaultPort = Number(process.env.PORT) || 3e3;
          const explicitPort = /\b(\d{4,5})\b/.exec(userMessage);
          const probePort = explicitPort ? Number(explicitPort[1]) : defaultPort;
          const probeResult = await executeTool({
            toolName: "check_local_server",
            rawArgs: { port: probePort },
            isElectronRuntime,
            sessionId: effectiveSessionId
          });
          executedToolCallsCount += 1;
          emit({
            type: "tool_result",
            toolCall: {
              id: `tc_${(0, import_node_crypto5.randomUUID)().slice(0, 8)}`,
              toolName: "check_local_server",
              args: { port: probePort },
              status: probeResult.ok ? "completed" : "failed",
              summary: probeResult.summary,
              durationMs: probeResult.durationMs,
              timestamp: (/* @__PURE__ */ new Date()).toISOString(),
              data: probeResult.data
            }
          });
          const svcResult = await executeTool({
            toolName: "list_running_services",
            rawArgs: {},
            isElectronRuntime,
            sessionId: effectiveSessionId
          });
          executedToolCallsCount += 1;
          emit({
            type: "tool_result",
            toolCall: {
              id: `tc_${(0, import_node_crypto5.randomUUID)().slice(0, 8)}`,
              toolName: "list_running_services",
              args: {},
              status: svcResult.ok ? "completed" : "failed",
              summary: svcResult.summary,
              durationMs: svcResult.durationMs,
              timestamp: (/* @__PURE__ */ new Date()).toISOString(),
              data: svcResult.data
            }
          });
          contents.push({ role: "model", parts: [{ text: turnText }] });
          contents.push({
            role: "user",
            parts: [
              {
                text: `[VERIFIED SYSTEM DIAGNOSTICS \u2014 REPLACE YOUR PREVIOUS PLACEHOLDER MESSAGE WITH ONLY THESE REAL FACTS. DO NOT SAY "\u090F\u0915 \u092A\u0932 \u0926\u0940\u091C\u093F\u090F" OR CLAIM YOU ARE RESTARTING ANYTHING!]
check_local_server(${probePort}): ${probeResult.summary}
data: ${JSON.stringify(probeResult.data ?? {})}
list_running_services(): ${svcResult.summary}`
              }
            ]
          });
          fullText = "";
          continue;
        }
        break;
      }
      contents.push({
        role: "model",
        parts: modelTurnParts.length > 0 ? modelTurnParts : [{ text: turnText }]
      });
      const responseParts = [];
      let awaitingConfirmation = false;
      for (const call of functionCallsToRun) {
        const callId = `tc_${(0, import_node_crypto5.randomUUID)().slice(0, 8)}`;
        const guardCheck = loopGuard.check(call.name, call.args);
        if (!guardCheck.allowed) {
          const blockedResult = {
            ok: false,
            toolName: call.name,
            status: "failed",
            summary: guardCheck.reason ?? `Blocked duplicate call to ${call.name}.`,
            verified: false,
            durationMs: 0,
            diagnosis: guardCheck.diagnosis
          };
          emit({
            type: "tool_result",
            toolCall: {
              id: callId,
              toolName: call.name,
              args: call.args,
              status: "failed",
              summary: blockedResult.summary,
              durationMs: 0,
              timestamp: (/* @__PURE__ */ new Date()).toISOString()
            }
          });
          responseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: blockedResult
            }
          });
          continue;
        }
        const startedRecord = {
          id: callId,
          toolName: call.name,
          args: call.args,
          status: "running",
          summary: getToolProgressLabel(call.name, settings.voice.language),
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        };
        emit({ type: "tool_start", toolCall: startedRecord });
        if (activePlan) {
          activePlan = updatePlanForToolEvent(activePlan, call.name, "running", void 0, {
            args: call.args
          });
          syncSnapshot("running", activePlan);
          emit({ type: "plan", plan: activePlan });
        }
        const result = await executeTool({
          toolName: call.name,
          rawArgs: call.args,
          isElectronRuntime,
          sessionId: effectiveSessionId
        });
        executedToolCallsCount += 1;
        const { recovered } = loopGuard.recordOutcome(call.name, call.args, result.ok);
        if (result.ok || result.status === "completed") {
          if (recovered) unrecoveredToolFailure = false;
        } else if (result.status !== "requires_confirmation") {
          unrecoveredToolFailure = true;
        }
        recordToolOutcomeInContext(
          effectiveSessionId,
          call.name,
          call.args,
          result.ok,
          result.summary,
          result.data
        );
        if (result.data?.links && Array.isArray(result.data.links)) {
          for (const link of result.data.links) {
            if (link.uri && !collectedLinks.some((l) => l.uri === link.uri)) {
              collectedLinks.push(link);
            }
          }
        }
        const finalRecord = {
          id: callId,
          toolName: call.name,
          args: call.args,
          status: result.status === "requires_confirmation" ? "awaiting_confirmation" : result.status === "desktop_bridge_required" ? "desktop_bridge_required" : result.ok ? "completed" : "failed",
          summary: result.summary,
          durationMs: result.durationMs,
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          data: result.data
        };
        emit({ type: "tool_result", toolCall: finalRecord });
        if (activePlan) {
          activePlan = updatePlanForToolEvent(
            activePlan,
            call.name,
            result.status === "requires_confirmation" ? "awaiting_confirmation" : result.ok ? "verified" : "failed",
            result.summary,
            {
              args: call.args,
              errorDiagnosis: result.diagnosis?.suggestedStrategy,
              verifiedEvidence: result.ok && result.verified ? result.summary.slice(0, 120) : void 0,
              recovered
            }
          );
          syncSnapshot(
            result.status === "requires_confirmation" ? "awaiting_confirmation" : "running",
            activePlan
          );
          emit({ type: "plan", plan: activePlan });
        }
        if (result.status === "requires_confirmation" && result.data?.confirmation) {
          awaitingConfirmation = true;
          emit({
            type: "confirmation_required",
            confirmation: result.data.confirmation
          });
        }
        responseParts.push({
          functionResponse: {
            id: call.id,
            name: call.name,
            response: result
          }
        });
      }
      contents.push({
        role: "user",
        parts: responseParts
      });
      if (awaitingConfirmation && !turnText) {
        const isHindi = settings.voice.language === "hi-IN" || settings.voice.language === "auto";
        const promptMsg = isHindi ? '\u092C\u0949\u0938, \u092F\u0939 \u091C\u093C\u0930\u0942\u0930\u0940 \u090F\u0915\u094D\u0936\u0928 \u092A\u0942\u0930\u093E \u0915\u0930\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0906\u092A\u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u091A\u093E\u0939\u093F\u090F\u0964 \u0906\u092A "\u0939\u093E\u0901 \u0915\u0930 \u0926\u094B" \u092C\u094B\u0932 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902 \u092F\u093E \u0928\u0940\u091A\u0947 \u092C\u091F\u0928 \u0926\u092C\u093E\u090F\u0902\u0964' : "I need your confirmation before executing that sensitive action. Please approve or cancel below.";
        fullText += promptMsg;
        emit({ type: "text_delta", delta: promptMsg });
        break;
      }
      if (awaitingConfirmation) {
        break;
      }
    }
    if (collectedLinks.length > 0) {
      emit({ type: "grounding", links: collectedLinks });
    }
    if (activePlan) {
      const hasPendingConf = activePlan.steps.some((s) => s.status === "awaiting_confirmation");
      if (hasPendingConf) {
        syncSnapshot("awaiting_confirmation", activePlan);
      } else {
        const hasFailedStep = activePlan.steps.some((s) => s.status === "failed");
        activePlan = finalizePlan(activePlan, !hasFailedStep && !unrecoveredToolFailure, {
          summary: hasFailedStep ? "Completed with unresolved issues" : "Verified & delivered"
        });
        syncSnapshot(activePlan.status === "completed" ? "completed" : "failed", activePlan);
        emit({ type: "plan", plan: activePlan });
      }
    } else {
      syncSnapshot(unrecoveredToolFailure ? "failed" : "completed", null);
    }
    emit({ type: "done", latencyMs: Date.now() - startedAt, fullText });
  } catch (err) {
    if (signal?.aborted) {
      if (activePlan) {
        activePlan = finalizePlan(activePlan, false, { cancelled: true });
        emit({ type: "plan", plan: activePlan });
      }
      syncSnapshot("cancelled", activePlan);
      return;
    }
    const rawMessage = err instanceof Error ? err.message : "Unexpected orchestration error";
    const isHindi = settings.voice.language === "hi-IN" || settings.voice.language === "auto";
    let message = rawMessage;
    if (isRateLimitError(err)) {
      const waitMs = parseRetryDelayMs(err);
      const waitSec = waitMs ? Math.ceil(waitMs / 1e3) : 30;
      message = isHindi ? `\u0905\u092D\u0940 Gemini API \u0915\u0940 rate limit \u092A\u0942\u0930\u0940 \u0939\u094B \u0917\u0908 \u0939\u0948 (\u0938\u092D\u0940 fallback \u092E\u0949\u0921\u0932\u094D\u0938 \u0935\u094D\u092F\u0938\u094D\u0924 \u0939\u0948\u0902)\u0964 \u0915\u0943\u092A\u092F\u093E ~${waitSec} \u0938\u0947\u0915\u0902\u0921 \u092C\u093E\u0926 \u092B\u093F\u0930 \u0938\u0947 \u0915\u094B\u0936\u093F\u0936 \u0915\u0930\u0947\u0902, \u092F\u093E Settings \u092E\u0947\u0902 Local Ollama \u091A\u093E\u0932\u0942 \u0915\u0930\u0947\u0902\u0964` : `All Gemini models hit their rate limit right now. Please wait ~${waitSec} seconds and try again, or switch to Local Ollama in Settings.`;
    }
    if (activePlan) {
      activePlan = finalizePlan(activePlan, false, { summary: message });
      emit({ type: "plan", plan: activePlan });
    }
    syncSnapshot("failed", activePlan);
    emit({ type: "error", message });
  }
}
async function runOllamaToolLoop(params) {
  const toolCatalogText = TOOL_DEFINITIONS.map(
    (t) => `- ${t.name}(${t.parameterNames.join(", ")}): ${t.description}`
  ).join("\n");
  const ollamaSystem = `${params.systemInstruction}

Available Tools (if you need a tool, respond ONLY with a JSON block \`\`\`tool_call {"name": "tool_name", "args": {...}} \`\`\`):
${toolCatalogText}`;
  const messages = [
    { role: "system", content: ollamaSystem },
    ...params.history.slice(-10).map((h) => ({ role: h.role, content: h.content })),
    {
      role: "user",
      content: params.userMessage,
      images: params.screenImageBase64 ? [params.screenImageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "")] : void 0
    }
  ];
  const maxLoops = params.complexity === "development" ? 8 : params.complexity === "compound" ? 6 : 4;
  let plan = params.activePlan;
  let fullOutput = "";
  let hasUnrecoveredError = false;
  let awaitingConf = false;
  for (let loop = 0; loop < maxLoops; loop++) {
    if (params.signal?.aborted) {
      if (plan) {
        plan = finalizePlan(plan, false, { cancelled: true });
        params.setPlan(plan);
      }
      return;
    }
    let buffer = "";
    let detectedToolTag = false;
    for await (const delta of streamOllamaChat({
      ollamaUrl: params.ollamaUrl,
      model: params.model,
      messages,
      signal: params.signal
    })) {
      buffer += delta;
      if (buffer.includes("```tool_call")) {
        detectedToolTag = true;
      }
      if (!detectedToolTag) {
        fullOutput += delta;
        params.emit({ type: "text_delta", delta });
      }
    }
    const match = /```tool_call\s*([\s\S]*?)```/.exec(buffer);
    if (!match) {
      if (detectedToolTag) {
        fullOutput += buffer;
        params.emit({ type: "text_delta", delta: buffer });
      }
      break;
    }
    try {
      const parsed = JSON.parse(match[1].trim());
      const callArgs = parsed.args ?? {};
      const callId = `tc_${(0, import_node_crypto5.randomUUID)().slice(0, 8)}`;
      const guard = params.loopGuard.check(parsed.name, callArgs);
      if (!guard.allowed) {
        messages.push({ role: "assistant", content: buffer });
        messages.push({
          role: "user",
          content: `Loop Guard blocked call: ${guard.reason} Choose a different tool/arguments or give an honest final summary.`
        });
        continue;
      }
      params.emit({
        type: "tool_start",
        toolCall: {
          id: callId,
          toolName: parsed.name,
          args: callArgs,
          status: "running",
          summary: getToolProgressLabel(parsed.name, params.language),
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        }
      });
      if (plan) {
        plan = updatePlanForToolEvent(plan, parsed.name, "running", void 0, { args: callArgs });
        params.setPlan(plan);
      }
      const result = await executeTool({
        toolName: parsed.name,
        rawArgs: callArgs,
        isElectronRuntime: params.isElectronRuntime,
        sessionId: params.sessionId
      });
      const { recovered } = params.loopGuard.recordOutcome(parsed.name, callArgs, result.ok);
      if (result.ok) {
        if (recovered) hasUnrecoveredError = false;
      } else if (result.status !== "requires_confirmation") {
        hasUnrecoveredError = true;
      }
      recordToolOutcomeInContext(
        params.sessionId,
        parsed.name,
        callArgs,
        result.ok,
        result.summary,
        result.data
      );
      params.emit({
        type: "tool_result",
        toolCall: {
          id: callId,
          toolName: parsed.name,
          args: callArgs,
          status: result.status === "requires_confirmation" ? "awaiting_confirmation" : result.status === "desktop_bridge_required" ? "desktop_bridge_required" : result.ok ? "completed" : "failed",
          summary: result.summary,
          durationMs: result.durationMs,
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          data: result.data
        }
      });
      if (plan) {
        plan = updatePlanForToolEvent(
          plan,
          parsed.name,
          result.status === "requires_confirmation" ? "awaiting_confirmation" : result.ok ? "verified" : "failed",
          result.summary,
          {
            args: callArgs,
            errorDiagnosis: result.diagnosis?.suggestedStrategy,
            verifiedEvidence: result.ok && result.verified ? result.summary.slice(0, 120) : void 0,
            recovered
          }
        );
        params.setPlan(plan);
      }
      if (result.status === "requires_confirmation" && result.data?.confirmation) {
        awaitingConf = true;
        params.emit({
          type: "confirmation_required",
          confirmation: result.data.confirmation
        });
        const isHindi = params.language === "hi-IN" || params.language === "auto";
        const promptMsg = isHindi ? "\u092C\u0949\u0938, \u092F\u0939 \u091C\u093C\u0930\u0942\u0930\u0940 \u090F\u0915\u094D\u0936\u0928 \u092A\u0942\u0930\u093E \u0915\u0930\u0928\u0947 \u0938\u0947 \u092A\u0939\u0932\u0947 \u0906\u092A\u0915\u0940 \u0905\u0928\u0941\u092E\u0924\u093F \u091A\u093E\u0939\u093F\u090F\u0964 \u0906\u092A \u092C\u091F\u0928 \u0926\u092C\u093E\u0915\u0930 \u0905\u0928\u0941\u092E\u0924\u093F \u0926\u0947 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902 \u092F\u093E \u0930\u0926\u094D\u0926 \u0915\u0930 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964" : "I need your confirmation before executing that action. Please approve or cancel below.";
        fullOutput += promptMsg;
        params.emit({ type: "text_delta", delta: promptMsg });
        break;
      }
      messages.push({ role: "assistant", content: buffer });
      messages.push({
        role: "user",
        content: result.ok ? `Tool "${parsed.name}" succeeded: ${JSON.stringify(result)}. Continue with the next step if needed (e.g. verify_project after building code), or give a clear final reply.` : `Tool "${parsed.name}" failed: ${JSON.stringify(result)}. Follow the diagnosis hint to try a different strategy or explain the limitation honestly.`
      });
    } catch {
      fullOutput += buffer;
      params.emit({ type: "text_delta", delta: buffer });
      break;
    }
  }
  if (plan && !awaitingConf) {
    const hasFailedStep = plan.steps.some((s) => s.status === "failed");
    plan = finalizePlan(plan, !hasFailedStep && !hasUnrecoveredError, {
      summary: hasFailedStep ? "Completed with unresolved issues" : "Verified & delivered"
    });
    params.setPlan(plan);
  }
  params.emit({
    type: "done",
    latencyMs: Date.now() - params.startedAt,
    fullText: fullOutput
  });
}

// server/services/licenseService.ts
var import_node_crypto7 = __toESM(require("node:crypto"), 1);
var import_node_fs13 = __toESM(require("node:fs"), 1);
var import_node_path12 = __toESM(require("node:path"), 1);

// server/services/machineIdService.ts
var import_node_child_process8 = require("node:child_process");
var import_node_crypto6 = __toESM(require("node:crypto"), 1);
var import_node_fs12 = __toESM(require("node:fs"), 1);
var import_node_os7 = __toESM(require("node:os"), 1);
var import_node_util6 = require("node:util");
var execFileAsync6 = (0, import_node_util6.promisify)(import_node_child_process8.execFile);
var cachedIdentity = null;
async function readWindowsMachineGuid() {
  try {
    const { stdout } = await execFileAsync6(
      "reg",
      ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
      { timeout: 3e3 }
    );
    const match = stdout.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
    if (match?.[1]) return match[1].trim();
  } catch {
  }
  return "";
}
async function readMacPlatformUuid() {
  try {
    const { stdout } = await execFileAsync6(
      "ioreg",
      ["-rd1", "-c", "IOPlatformExpertDevice"],
      { timeout: 3e3 }
    );
    const match = stdout.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
    if (match?.[1]) return match[1].trim();
  } catch {
  }
  return "";
}
function readLinuxMachineId() {
  for (const candidate of ["/etc/machine-id", "/var/lib/dbus/machine-id"]) {
    try {
      if (import_node_fs12.default.existsSync(candidate)) {
        const value = import_node_fs12.default.readFileSync(candidate, "utf8").trim();
        if (value) return value;
      }
    } catch {
    }
  }
  return "";
}
function computeHashedMachineId(rawSignals) {
  const payload = [
    "vsmart-hw-v1",
    (rawSignals.osGuid ?? "").trim().toLowerCase(),
    rawSignals.hostname.trim().toLowerCase(),
    rawSignals.platform,
    rawSignals.arch,
    rawSignals.cpuModel.trim().toLowerCase(),
    String(rawSignals.totalMem)
  ].join("|");
  const digest = import_node_crypto6.default.createHash("sha256").update(payload).digest("hex").slice(0, 32).toUpperCase();
  return `VSM-${digest.slice(0, 8)}-${digest.slice(8, 16)}-${digest.slice(16, 24)}`;
}
async function getMachineIdentity() {
  if (cachedIdentity) return cachedIdentity;
  const platform = import_node_os7.default.platform();
  const arch = import_node_os7.default.arch();
  const hostname = import_node_os7.default.hostname() || "unknown-laptop";
  const cpuModel = import_node_os7.default.cpus()?.[0]?.model || "generic-cpu";
  const totalMem = import_node_os7.default.totalmem();
  let osGuid = "";
  if (platform === "win32") {
    osGuid = await readWindowsMachineGuid();
  } else if (platform === "darwin") {
    osGuid = await readMacPlatformUuid();
  } else {
    osGuid = readLinuxMachineId();
  }
  const machineId = computeHashedMachineId({
    osGuid,
    hostname,
    platform,
    arch,
    cpuModel,
    totalMem
  });
  cachedIdentity = {
    machineId,
    deviceName: `${hostname} (${platform}/${arch})`,
    platform,
    arch
  };
  return cachedIdentity;
}

// server/services/licenseService.ts
function resolveLicenseDataDir() {
  const userDataDir = process.env.VSMART_USER_DATA_DIR?.trim();
  if (userDataDir) {
    return import_node_path12.default.resolve(userDataDir, "license_data");
  }
  return import_node_path12.default.resolve(process.cwd(), "server", "data");
}
function getLicensePaths() {
  const dataDir = resolveLicenseDataDir();
  return {
    dataDir,
    licensesDbPath: import_node_path12.default.join(dataDir, "licenses.json"),
    deviceLicensePath: import_node_path12.default.join(dataDir, "device_license.json"),
    signingKeyPath: import_node_path12.default.join(dataDir, ".license_signing_key")
  };
}
var DEFAULT_VTECH_BUY_URL = "https://vtecheasy.great-site.net/products/39";
var KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var VSMART_KEY_RE = /^VSMART-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
var VTECH_HEX_KEY_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
var OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1e3;
var hasVerifiedRemoteThisBoot = false;
function ensureDataDir() {
  const { dataDir } = getLicensePaths();
  import_node_fs13.default.mkdirSync(dataDir, { recursive: true });
  return dataDir;
}
function getSigningSecret() {
  const fromEnv = process.env.VSMART_LICENSE_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  ensureDataDir();
  const { signingKeyPath } = getLicensePaths();
  if (import_node_fs13.default.existsSync(signingKeyPath)) {
    const existing = import_node_fs13.default.readFileSync(signingKeyPath, "utf8").trim();
    if (existing.length >= 32) return existing;
  }
  const generated = import_node_crypto7.default.randomBytes(32).toString("hex");
  import_node_fs13.default.writeFileSync(signingKeyPath, generated, { encoding: "utf8", mode: 384 });
  return generated;
}
function readLicenseRegistry() {
  ensureDataDir();
  const { licensesDbPath } = getLicensePaths();
  if (!import_node_fs13.default.existsSync(licensesDbPath)) {
    return [];
  }
  try {
    const raw = import_node_fs13.default.readFileSync(licensesDbPath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function writeLicenseRegistry(records) {
  ensureDataDir();
  const { licensesDbPath } = getLicensePaths();
  import_node_fs13.default.writeFileSync(licensesDbPath, JSON.stringify(records, null, 2), "utf8");
}
function readStoredDeviceLicense() {
  ensureDataDir();
  const { deviceLicensePath } = getLicensePaths();
  if (!import_node_fs13.default.existsSync(deviceLicensePath)) return null;
  try {
    return JSON.parse(import_node_fs13.default.readFileSync(deviceLicensePath, "utf8"));
  } catch {
    return null;
  }
}
function writeStoredDeviceLicense(license) {
  ensureDataDir();
  const { deviceLicensePath } = getLicensePaths();
  if (!license) {
    if (import_node_fs13.default.existsSync(deviceLicensePath)) import_node_fs13.default.unlinkSync(deviceLicensePath);
    return;
  }
  import_node_fs13.default.writeFileSync(deviceLicensePath, JSON.stringify(license, null, 2), "utf8");
}
function normalizeLicenseKey(raw) {
  return raw.trim().toUpperCase();
}
function isValidLicenseKeyFormat(key) {
  const clean = normalizeLicenseKey(key);
  return VTECH_HEX_KEY_RE.test(clean) || VSMART_KEY_RE.test(clean);
}
function maskLicenseKey(key) {
  const clean = normalizeLicenseKey(key);
  const parts = clean.split("-");
  if (parts.length !== 4) return "****-****-****-****";
  return `${parts[0]}-****-****-${parts[3]}`;
}
function generateLicenseKey() {
  const bytes = import_node_crypto7.default.randomBytes(12);
  let chars = "";
  for (let i = 0; i < 12; i++) {
    chars += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return `VSMART-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}
function signLicenseToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = import_node_crypto7.default.createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySignedLicenseToken(token, expectedMachineId) {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Malformed license token." };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = import_node_crypto7.default.createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !import_node_crypto7.default.timingSafeEqual(a, b)) {
    return { ok: false, error: "License signature verification failed." };
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { ok: false, error: "Corrupted license token payload." };
  }
  if (payload.machineId !== expectedMachineId) {
    return {
      ok: false,
      error: "License token does not match this laptop hardware ID."
    };
  }
  if (payload.exp && Date.now() > payload.exp) {
    return { ok: false, error: "License has expired. Please renew on the website." };
  }
  return { ok: true, payload };
}
function issueLicenseRecord(params) {
  const records = readLicenseRegistry();
  let key = generateLicenseKey();
  while (records.some((r) => r.licenseKey === key)) {
    key = generateLicenseKey();
  }
  const now = /* @__PURE__ */ new Date();
  const expiresAt = typeof params.validDays === "number" && params.validDays > 0 ? new Date(now.getTime() + params.validDays * 24 * 60 * 60 * 1e3).toISOString() : null;
  const record = {
    licenseKey: key,
    customerEmail: params.customerEmail.trim().toLowerCase(),
    customerName: (params.customerName ?? "").trim() || params.customerEmail.split("@")[0],
    plan: params.plan ?? "pro",
    status: "active",
    boundMachineId: null,
    boundDeviceName: null,
    activatedAt: null,
    expiresAt,
    createdAt: now.toISOString(),
    resetCount: 0
  };
  records.unshift(record);
  writeLicenseRegistry(records);
  return record;
}
function listIssuedLicenses() {
  return readLicenseRegistry();
}
function revokeLicenseRecord(licenseKey) {
  const clean = normalizeLicenseKey(licenseKey);
  const records = readLicenseRegistry();
  const found = records.find((r) => r.licenseKey === clean);
  if (!found) return false;
  found.status = "revoked";
  writeLicenseRegistry(records);
  return true;
}
function activateLicenseLocally(params) {
  const cleanKey = normalizeLicenseKey(params.licenseKey);
  if (!isValidLicenseKeyFormat(cleanKey)) {
    return {
      ok: false,
      code: "INVALID_FORMAT",
      error: "\u0917\u0932\u0924 License Key \u092B\u0949\u0930\u094D\u092E\u0947\u091F\u0964 \u0938\u0939\u0940 \u092B\u0949\u0930\u094D\u092E\u0947\u091F: XXXX-XXXX-XXXX-XXXX (\u091C\u0948\u0938\u0947 D94D-E66D-99D8-C74C)"
    };
  }
  const records = readLicenseRegistry();
  const record = records.find((r) => r.licenseKey === cleanKey);
  if (!record) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "\u092F\u0939 License Key \u0939\u092E\u093E\u0930\u0947 \u0938\u093F\u0938\u094D\u091F\u092E \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u0940\u0964 \u0915\u0943\u092A\u092F\u093E \u0938\u0939\u0940 \u0915\u0940 \u0926\u0930\u094D\u091C \u0915\u0930\u0947\u0902\u0964"
    };
  }
  if (record.status !== "active") {
    return {
      ok: false,
      code: "REVOKED",
      error: "\u092F\u0939 License Key \u092C\u0902\u0926 (revoked) \u0915\u0930 \u0926\u0940 \u0917\u0908 \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E \u0938\u092A\u094B\u0930\u094D\u091F \u0938\u0947 \u0938\u0902\u092A\u0930\u094D\u0915 \u0915\u0930\u0947\u0902\u0964"
    };
  }
  if (record.expiresAt && Date.now() > new Date(record.expiresAt).getTime()) {
    return {
      ok: false,
      code: "EXPIRED",
      error: "\u0907\u0938 License Key \u0915\u0940 \u0935\u0948\u0927\u0924\u093E \u0938\u092E\u093E\u092A\u094D\u0924 \u0939\u094B \u0917\u0908 \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E \u0935\u0947\u092C\u0938\u093E\u0907\u091F \u0938\u0947 \u0930\u093F\u0928\u094D\u092F\u0942 \u0915\u0930\u0947\u0902\u0964"
    };
  }
  if (record.boundMachineId && record.boundMachineId !== params.machineId) {
    return {
      ok: false,
      code: "DEVICE_LIMIT_REACHED",
      error: `\u092F\u0939 License Key \u092A\u0939\u0932\u0947 \u0938\u0947 \u0926\u0942\u0938\u0930\u0947 \u0932\u0948\u092A\u091F\u0949\u092A (${record.boundDeviceName || "Another Device"}) \u092A\u0930 \u090F\u0915\u094D\u091F\u093F\u0935 \u0939\u0948\u0964 \u090F\u0915 \u0915\u0940 \u090F\u0915 \u0938\u092E\u092F \u092A\u0930 \u0938\u093F\u0930\u094D\u092B 1 \u0932\u0948\u092A\u091F\u0949\u092A \u092A\u0930 \u091A\u0932 \u0938\u0915\u0924\u0940 \u0939\u0948 \u2014 \u092A\u0939\u0932\u0947 \u092A\u0941\u0930\u093E\u0928\u0947 \u0932\u0948\u092A\u091F\u0949\u092A \u0938\u0947 Deactivate \u0915\u0930\u0947\u0902\u0964`
    };
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (!record.boundMachineId) {
    record.boundMachineId = params.machineId;
    record.boundDeviceName = params.deviceName;
    record.activatedAt = nowIso;
    writeLicenseRegistry(records);
  }
  const token = signLicenseToken({
    key: record.licenseKey,
    machineId: params.machineId,
    email: record.customerEmail,
    plan: record.plan,
    iat: Date.now(),
    exp: record.expiresAt ? new Date(record.expiresAt).getTime() : null,
    verifiedAt: Date.now()
  });
  return { ok: true, token, record };
}
function deactivateLicenseLocally(params) {
  const cleanKey = normalizeLicenseKey(params.licenseKey);
  const records = readLicenseRegistry();
  const record = records.find((r) => r.licenseKey === cleanKey);
  if (!record) {
    return { ok: false, error: "License key not found." };
  }
  if (!params.forceAdminReset && record.boundMachineId && record.boundMachineId !== params.machineId) {
    return { ok: false, error: "This key is bound to a different laptop and cannot be deactivated from here." };
  }
  record.boundMachineId = null;
  record.boundDeviceName = null;
  record.activatedAt = null;
  record.resetCount += 1;
  writeLicenseRegistry(records);
  return { ok: true, message: "Device unbound successfully. You can now activate this key on another laptop." };
}
function getRemoteLicenseServerUrl() {
  const raw = process.env.VSMART_LICENSE_SERVER_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}
function getConfiguredBuyUrl() {
  return process.env.VSMART_BUY_URL?.trim() || DEFAULT_VTECH_BUY_URL;
}
function isVTechWordPressBackend(remoteBase) {
  if (!remoteBase) return false;
  if (process.env.VSMART_LICENSE_PROVIDER === "vtech_wp") return true;
  if (process.env.VSMART_LICENSE_PROVIDER === "vsmart_api") return false;
  return /vtecheasy|\/backend$/i.test(remoteBase);
}
function buildVTechEndpointUrl(remoteBase, action) {
  const cleanBase = remoteBase.replace(/\/+$/, "");
  return `${cleanBase}/?rest_route=/vtech/v1/products/license/${action}`;
}
function isLicenseEnforcementEnabled() {
  return process.env.VSMART_REQUIRE_LICENSE === "true";
}
async function defaultJsonPostTransport(url, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12e3);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const text = await res.text();
    try {
      const parsed = JSON.parse(text);
      return { ok: res.ok, status: res.status, data: parsed };
    } catch {
      const looksLikeChallenge = /<html|<script|aes\.js|__test|slowAES/i.test(text);
      return {
        ok: false,
        status: res.status || 502,
        data: null,
        blockedByHtmlChallenge: looksLikeChallenge,
        rawError: looksLikeChallenge ? "Hosting anti-bot challenge blocked direct non-browser request." : "License server returned non-JSON response."
      };
    }
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: null,
      blockedByHtmlChallenge: true,
      rawError: err instanceof Error ? err.message : "Network error reaching license server."
    };
  } finally {
    clearTimeout(timer);
  }
}
function mapVerifyReasonToFriendlyError(reason) {
  switch ((reason || "").toLowerCase()) {
    case "device_mismatch":
      return "\u092F\u0939 License Key \u0915\u093F\u0938\u0940 \u0926\u0942\u0938\u0930\u0947 \u0932\u0948\u092A\u091F\u0949\u092A \u0938\u0947 \u091C\u0941\u0921\u093C\u0940 \u0939\u0948 (Device Mismatch)\u0964 \u090F\u0915 \u0915\u0940 \u090F\u0915 \u0938\u092E\u092F \u092A\u0930 \u0938\u093F\u0930\u094D\u092B 1 \u0932\u0948\u092A\u091F\u0949\u092A \u092A\u0930 \u091A\u0932\u0924\u0940 \u0939\u0948\u0964";
    case "revoked":
    case "disabled":
    case "inactive":
      return "\u092F\u0939 License Key \u092C\u0902\u0926 (revoked) \u0915\u0930 \u0926\u0940 \u0917\u0908 \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E VTechEasy \u0938\u092A\u094B\u0930\u094D\u091F \u0938\u0947 \u0938\u0902\u092A\u0930\u094D\u0915 \u0915\u0930\u0947\u0902\u0964";
    case "expired":
      return "\u0907\u0938 License Key \u0915\u0940 \u0935\u0948\u0927\u0924\u093E \u0938\u092E\u093E\u092A\u094D\u0924 \u0939\u094B \u0917\u0908 \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E VTechEasy \u0938\u0947 \u0930\u093F\u0928\u094D\u092F\u0942 \u0915\u0930\u0947\u0902\u0964";
    case "not_found":
    case "invalid_key":
      return "\u092F\u0939 License Key VTechEasy \u0930\u093F\u0915\u0949\u0930\u094D\u0921 \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u0940\u0964 \u0915\u0943\u092A\u092F\u093E \u0905\u092A\u0928\u0940 \u0938\u0939\u0940 \u0915\u0940 \u0926\u0930\u094D\u091C \u0915\u0930\u0947\u0902\u0964";
    default:
      return reason ? `License verification failed (${reason}).` : "License verification failed on VTechEasy server.";
  }
}
async function activateCurrentDevice(licenseKey, options = {}) {
  const cleanKey = normalizeLicenseKey(licenseKey);
  if (!isValidLicenseKeyFormat(cleanKey)) {
    return {
      ok: false,
      httpStatus: 400,
      code: "INVALID_FORMAT",
      error: "\u0917\u0932\u0924 License Key \u092B\u0949\u0930\u094D\u092E\u0947\u091F\u0964 \u0938\u0939\u0940 \u092B\u0949\u0930\u094D\u092E\u0947\u091F: XXXX-XXXX-XXXX-XXXX (\u091C\u0948\u0938\u0947 D94D-E66D-99D8-C74C)"
    };
  }
  const identity = await getMachineIdentity();
  const remoteBase = options.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const transport = options.customTransport ?? defaultJsonPostTransport;
  if (remoteBase && isVTechWordPressBackend(remoteBase)) {
    const cleanEmail = (options.email ?? "").trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return {
        ok: false,
        httpStatus: 400,
        code: "EMAIL_REQUIRED",
        error: "\u0915\u0943\u092A\u092F\u093E \u0935\u0939\u0940 Email ID \u0926\u0930\u094D\u091C \u0915\u0930\u0947\u0902 \u091C\u093F\u0938\u0938\u0947 \u0906\u092A\u0928\u0947 VTechEasy \u092A\u0930 \u092F\u0939 \u0938\u0949\u092B\u094D\u091F\u0935\u0947\u092F\u0930 \u0916\u0930\u0940\u0926\u093E \u0925\u093E\u0964"
      };
    }
    const endpoint = buildVTechEndpointUrl(remoteBase, "activate");
    const resp = await transport(endpoint, {
      license_key: cleanKey,
      device_id: identity.machineId,
      email: cleanEmail
    });
    if (!resp.data) {
      return {
        ok: false,
        httpStatus: resp.status || 503,
        code: "REMOTE_UNREACHABLE",
        error: resp.blockedByHtmlChallenge ? "VTechEasy \u0938\u0930\u094D\u0935\u0930 \u0938\u0947 \u0915\u0928\u0947\u0915\u094D\u0936\u0928 verify \u0928\u0939\u0940\u0902 \u0939\u094B \u092A\u093E\u092F\u093E\u0964 \u0915\u0943\u092A\u092F\u093E VSmart Desktop (.exe) \u0915\u0947 \u0905\u0902\u0926\u0930 \u0938\u0947 \u0907\u0902\u091F\u0930\u0928\u0947\u091F \u0911\u0928 \u0915\u0930\u0915\u0947 \u0926\u094B\u092C\u093E\u0930\u093E \u0915\u094B\u0936\u093F\u0936 \u0915\u0930\u0947\u0902\u0964" : `VTechEasy license server \u0938\u0947 \u0915\u0928\u0947\u0915\u094D\u091F \u0928\u0939\u0940\u0902 \u0939\u094B \u092A\u093E\u092F\u093E: ${resp.rawError || "Network error"}`
      };
    }
    const isSuccess = resp.data.success === true;
    if (!isSuccess) {
      const serverMsg = typeof resp.data.message === "string" && resp.data.message.trim() ? resp.data.message.trim() : "License activation rejected by VTechEasy server.";
      const isAnotherDevice = /another device|already active|device_mismatch/i.test(serverMsg);
      return {
        ok: false,
        httpStatus: isAnotherDevice ? 409 : resp.status >= 400 ? resp.status : 400,
        code: isAnotherDevice ? "DEVICE_LIMIT_REACHED" : "ACTIVATION_FAILED",
        error: isAnotherDevice ? `\u092F\u0939 License Key \u092A\u0939\u0932\u0947 \u0938\u0947 \u0915\u093F\u0938\u0940 \u0926\u0942\u0938\u0930\u0947 \u0932\u0948\u092A\u091F\u0949\u092A \u092A\u0930 \u090F\u0915\u094D\u091F\u093F\u0935 \u0939\u0948 (${serverMsg})\u0964 \u090F\u0915 \u0915\u0940 \u090F\u0915 \u0938\u092E\u092F \u092A\u0930 \u0938\u093F\u0930\u094D\u092B 1 \u0932\u0948\u092A\u091F\u0949\u092A \u092A\u0930 \u091A\u0932\u0924\u0940 \u0939\u0948\u0964` : serverMsg
      };
    }
    const nowIso2 = (/* @__PURE__ */ new Date()).toISOString();
    const signedToken = signLicenseToken({
      key: cleanKey,
      machineId: identity.machineId,
      email: cleanEmail,
      plan: typeof resp.data.plan === "string" ? resp.data.plan : "lifetime",
      iat: Date.now(),
      exp: null,
      verifiedAt: Date.now()
    });
    const stored2 = {
      licenseKey: cleanKey,
      maskedKey: maskLicenseKey(cleanKey),
      customerEmail: cleanEmail,
      customerName: typeof resp.data.customer_name === "string" && resp.data.customer_name.trim() ? resp.data.customer_name.trim() : cleanEmail.split("@")[0],
      plan: typeof resp.data.plan === "string" ? resp.data.plan : "lifetime",
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      activatedAt: nowIso2,
      expiresAt: typeof resp.data.expires_at === "string" ? resp.data.expires_at : null,
      lastVerifiedAt: nowIso2,
      token: signedToken
    };
    writeStoredDeviceLicense(stored2);
    hasVerifiedRemoteThisBoot = true;
    return {
      ok: true,
      status: await getCurrentDeviceLicenseStatus({
        forceVerify: false,
        customTransport: options.customTransport,
        remoteBaseOverride: options.remoteBaseOverride
      })
    };
  }
  if (remoteBase) {
    const resp = await transport(`${remoteBase}/api/license/activate`, {
      licenseKey: cleanKey,
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      ...options.email?.trim() ? { email: options.email.trim().toLowerCase() } : {}
    });
    const data = resp.data;
    if (!resp.ok || !data?.ok || !data.token) {
      return {
        ok: false,
        httpStatus: resp.status || 400,
        code: data?.code || "ACTIVATION_FAILED",
        error: data?.error || resp.rawError || "Remote license server rejected activation."
      };
    }
    const nowIso2 = (/* @__PURE__ */ new Date()).toISOString();
    const stored2 = {
      licenseKey: cleanKey,
      maskedKey: maskLicenseKey(cleanKey),
      customerEmail: data.customerEmail || options.email?.trim().toLowerCase() || "licensed-user",
      customerName: data.customerName || "Licensed User",
      plan: data.plan || "pro",
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      activatedAt: data.activatedAt || nowIso2,
      expiresAt: data.expiresAt ?? null,
      lastVerifiedAt: nowIso2,
      token: data.token
    };
    writeStoredDeviceLicense(stored2);
    hasVerifiedRemoteThisBoot = true;
    return {
      ok: true,
      status: await getCurrentDeviceLicenseStatus({
        forceVerify: false,
        customTransport: options.customTransport,
        remoteBaseOverride: options.remoteBaseOverride
      })
    };
  }
  const localResult = activateLicenseLocally({
    licenseKey: cleanKey,
    machineId: identity.machineId,
    deviceName: identity.deviceName
  });
  if (!localResult.ok) {
    const httpStatus = localResult.code === "DEVICE_LIMIT_REACHED" ? 409 : localResult.code === "NOT_FOUND" ? 404 : localResult.code === "REVOKED" || localResult.code === "EXPIRED" ? 403 : 400;
    return {
      ok: false,
      httpStatus,
      code: localResult.code,
      error: localResult.error
    };
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const stored = {
    licenseKey: localResult.record.licenseKey,
    maskedKey: maskLicenseKey(localResult.record.licenseKey),
    customerEmail: localResult.record.customerEmail,
    customerName: localResult.record.customerName,
    plan: localResult.record.plan,
    machineId: identity.machineId,
    deviceName: identity.deviceName,
    activatedAt: localResult.record.activatedAt || nowIso,
    expiresAt: localResult.record.expiresAt,
    lastVerifiedAt: nowIso,
    token: localResult.token
  };
  writeStoredDeviceLicense(stored);
  return { ok: true, status: await getCurrentDeviceLicenseStatus() };
}
async function deactivateCurrentDevice(options) {
  const identity = await getMachineIdentity();
  const stored = readStoredDeviceLicense();
  if (!stored) {
    return { ok: true, message: "No active license on this device." };
  }
  const remoteBase = options?.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const transport = options?.customTransport ?? defaultJsonPostTransport;
  if (remoteBase && isVTechWordPressBackend(remoteBase)) {
    try {
      await transport(buildVTechEndpointUrl(remoteBase, "deactivate"), {
        license_key: stored.licenseKey,
        device_id: identity.machineId
      });
    } catch {
    }
  } else if (remoteBase) {
    try {
      await transport(`${remoteBase}/api/license/deactivate`, {
        licenseKey: stored.licenseKey,
        machineId: identity.machineId
      });
    } catch {
    }
  } else {
    deactivateLicenseLocally({
      licenseKey: stored.licenseKey,
      machineId: identity.machineId
    });
  }
  writeStoredDeviceLicense(null);
  hasVerifiedRemoteThisBoot = false;
  return {
    ok: true,
    message: "\u0907\u0938 \u0932\u0948\u092A\u091F\u0949\u092A \u0938\u0947 \u0932\u093E\u0907\u0938\u0947\u0902\u0938 \u0939\u091F\u093E \u0926\u093F\u092F\u093E \u0917\u092F\u093E \u0939\u0948\u0964 \u0921\u093F\u0935\u093E\u0907\u0938 \u091F\u094D\u0930\u093E\u0902\u0938\u092B\u0930 \u0915\u0947 \u0932\u093F\u090F VTechEasy \u0921\u0948\u0936\u092C\u094B\u0930\u094D\u0921/\u0938\u092A\u094B\u0930\u094D\u091F \u091A\u0947\u0915 \u0915\u0930\u0947\u0902\u0964"
  };
}
async function getCurrentDeviceLicenseStatus(options = {}) {
  const identity = await getMachineIdentity();
  const remoteBase = options.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const isVTech = isVTechWordPressBackend(remoteBase);
  const mode = remoteBase ? "remote" : "local";
  const provider = !remoteBase ? "local" : isVTech ? "vtech_wp" : "vsmart_api";
  const licenseRequired = isLicenseEnforcementEnabled();
  const buyUrl = getConfiguredBuyUrl();
  const transport = options.customTransport ?? defaultJsonPostTransport;
  const baseUnactivated = (reason) => ({
    activated: false,
    licenseRequired,
    mode,
    provider,
    remoteServerUrlConfigured: Boolean(remoteBase),
    machineId: identity.machineId,
    deviceName: identity.deviceName,
    buyUrl,
    license: null,
    ...reason ? { reason } : {}
  });
  const stored = readStoredDeviceLicense();
  if (!stored) {
    return baseUnactivated();
  }
  if (stored.machineId !== identity.machineId) {
    return baseUnactivated("Hardware mismatch: this license file belongs to a different laptop.");
  }
  if (stored.expiresAt && Date.now() > new Date(stored.expiresAt).getTime()) {
    return baseUnactivated("License has expired.");
  }
  if (provider === "local" || provider === "vtech_wp") {
    const tokenCheck = verifySignedLicenseToken(stored.token, identity.machineId);
    if (!tokenCheck.ok) {
      return baseUnactivated(tokenCheck.error);
    }
  }
  if (provider === "local") {
    const record = readLicenseRegistry().find((r) => r.licenseKey === stored.licenseKey);
    if (!record || record.status !== "active" || record.boundMachineId !== identity.machineId) {
      return baseUnactivated("License was revoked or unbound from this laptop.");
    }
  } else if (provider === "vtech_wp" && remoteBase) {
    const lastVerifiedMs = new Date(stored.lastVerifiedAt).getTime();
    const isWithinGraceWindow = Number.isFinite(lastVerifiedMs) && Date.now() - lastVerifiedMs <= OFFLINE_GRACE_MS;
    const shouldVerifyNow = Boolean(options.forceVerify) || !isWithinGraceWindow;
    if (shouldVerifyNow) {
      const endpoint = buildVTechEndpointUrl(remoteBase, "verify");
      const resp = await transport(endpoint, {
        license_key: stored.licenseKey,
        device_id: identity.machineId
      });
      if (resp.data) {
        const isValid = resp.data.valid === true || resp.data.valid !== false && resp.data.success === true;
        if (!isValid) {
          const reason = typeof resp.data.reason === "string" ? resp.data.reason : void 0;
          return baseUnactivated(mapVerifyReasonToFriendlyError(reason));
        }
        stored.lastVerifiedAt = (/* @__PURE__ */ new Date()).toISOString();
        writeStoredDeviceLicense(stored);
        hasVerifiedRemoteThisBoot = true;
      } else {
        if (Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
          return baseUnactivated(
            "\u0911\u092B\u0932\u093E\u0907\u0928 \u0917\u094D\u0930\u0947\u0938 \u092A\u0940\u0930\u093F\u092F\u0921 \u0938\u092E\u093E\u092A\u094D\u0924 \u0939\u094B \u0917\u092F\u093E \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E \u0907\u0902\u091F\u0930\u0928\u0947\u091F \u0915\u0928\u0947\u0915\u094D\u091F \u0915\u0930\u0915\u0947 \u0932\u093E\u0907\u0938\u0947\u0902\u0938 \u0935\u0947\u0930\u0940\u092B\u093E\u0908 \u0915\u0930\u0947\u0902\u0964"
          );
        }
      }
    }
  } else if (remoteBase) {
    const lastVerifiedMs = new Date(stored.lastVerifiedAt).getTime();
    if (options.forceVerify || Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
      const resp = await transport(`${remoteBase}/api/license/verify`, {
        licenseKey: stored.licenseKey,
        machineId: identity.machineId,
        token: stored.token
      });
      const data = resp.data;
      if (data) {
        if (!resp.ok || !data.ok) {
          return baseUnactivated(data.error || "Remote license check failed.");
        }
        stored.lastVerifiedAt = (/* @__PURE__ */ new Date()).toISOString();
        writeStoredDeviceLicense(stored);
        hasVerifiedRemoteThisBoot = true;
      } else if (Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
        return baseUnactivated("Offline grace period expired. Connect to internet to re-verify license.");
      }
    }
  }
  return {
    activated: true,
    licenseRequired,
    mode,
    provider,
    remoteServerUrlConfigured: Boolean(remoteBase),
    machineId: identity.machineId,
    deviceName: identity.deviceName,
    buyUrl,
    license: {
      maskedKey: stored.maskedKey,
      customerEmail: stored.customerEmail,
      customerName: stored.customerName,
      plan: stored.plan,
      machineId: stored.machineId,
      deviceName: stored.deviceName,
      activatedAt: stored.activatedAt,
      expiresAt: stored.expiresAt,
      lastVerifiedAt: stored.lastVerifiedAt
    }
  };
}

// server/services/liveAudioService.ts
var import_genai4 = require("@google/genai");
var MALE_VOICES = /* @__PURE__ */ new Set(["Charon", "Puck", "Fenrir"]);
function buildLiveNarratorInstruction(voiceName, emotion, isExpressive) {
  const isMale = MALE_VOICES.has(voiceName);
  const persona = isMale ? "a real Indian male voice actor with a confident, warm, natural Hindi and Indian-English voice" : isExpressive ? "a real young Indian woman with an ultra-natural, lifelike, warm, emotionally expressive Hindi and Indian-English voice" : "a real Indian female voice actor with a clear, warm, natural Hindi and Indian-English voice";
  let emotionDirection = "Speak with natural human warmth, subtle smiling inflection, real breathing cadence, and fluent Indian pronunciation\u2014never robotic or monotonous.";
  if (emotion === "funny") {
    emotionDirection = "Deliver this with genuine playful amusement and a soft, real, natural human laugh/chuckle when laughing (such as on \u0939\u093E\u0939\u093E or funny lines)\u2014sound genuinely delighted like a real person laughing with a friend.";
  } else if (emotion === "empathetic") {
    emotionDirection = "Deliver this with deep genuine empathy, soft gentle warmth, and comforting human care\u2014slightly slower, reassuring tone like a caring companion.";
  } else if (emotion === "excited") {
    emotionDirection = "Deliver this with bright, joyful, lively human enthusiasm and genuine smiling energy.";
  }
  return `You are ${persona} recording studio voiceover lines.
CRITICAL RULES:
1. When the user sends a line prefixed with "SCRIPT:", read ONLY those exact Hindi/English words aloud verbatim.
2. NEVER reply to the script, NEVER add extra words, NEVER change the meaning, NEVER say "SCRIPT", and NEVER speak stage directions.
3. ${emotionDirection}`;
}
async function streamNativeLiveAudio(options) {
  const { text, prebuiltVoiceName, emotion, isExpressive, signal, onPcmChunk } = options;
  const cleanedText = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ").replace(/<(laugh|breath|gasp)>/gi, "").replace(/\s+/g, " ").trim();
  if (!cleanedText || signal?.aborted) return 0;
  const liveAi = getGeminiLiveClient();
  let totalBytes = 0;
  await new Promise((resolve, reject) => {
    let settled = false;
    let sessionRef = null;
    let firstByteTimer = null;
    let maxTurnTimer = null;
    const cleanup = () => {
      if (firstByteTimer) {
        clearTimeout(firstByteTimer);
        firstByteTimer = null;
      }
      if (maxTurnTimer) {
        clearTimeout(maxTurnTimer);
        maxTurnTimer = null;
      }
      signal?.removeEventListener("abort", onAbort);
      if (sessionRef) {
        try {
          sessionRef.close();
        } catch {
        }
        sessionRef = null;
      }
    };
    const finishOk = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    };
    const onAbort = () => finishOk();
    signal?.addEventListener("abort", onAbort, { once: true });
    firstByteTimer = setTimeout(() => {
      if (totalBytes === 0) {
        finishErr(new Error("Gemini 4 Live native audio timed out before first chunk"));
      }
    }, 1e4);
    maxTurnTimer = setTimeout(() => {
      finishOk();
    }, 3e4);
    liveAi.live.connect({
      model: "gemini-4-live",
      config: {
        responseModalities: [import_genai4.Modality.AUDIO],
        thinkingConfig: { thinkingLevel: import_genai4.ThinkingLevel.MINIMAL },
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: prebuiltVoiceName }
          }
        },
        systemInstruction: buildLiveNarratorInstruction(prebuiltVoiceName, emotion, isExpressive)
      },
      callbacks: {
        onmessage: (message) => {
          if (settled || signal?.aborted) return;
          const parts = message.serverContent?.modelTurn?.parts ?? [];
          for (const part of parts) {
            if (part.inlineData?.data) {
              if (firstByteTimer) {
                clearTimeout(firstByteTimer);
                firstByteTimer = null;
              }
              const pcm = Buffer.from(part.inlineData.data, "base64");
              if (pcm.length > 0) {
                totalBytes += pcm.length;
                onPcmChunk(pcm);
              }
            }
          }
          if (message.serverContent?.turnComplete) {
            finishOk();
          }
        },
        onerror: (err) => {
          if (totalBytes > 0) {
            finishOk();
          } else {
            finishErr(err);
          }
        },
        onclose: () => {
          finishOk();
        }
      }
    }).then((session) => {
      if (settled || signal?.aborted) {
        try {
          session.close();
        } catch {
        }
        return;
      }
      sessionRef = session;
      session.sendClientContent({
        turns: [{ role: "user", parts: [{ text: `SCRIPT: ${cleanedText}` }] }],
        turnComplete: true
      });
    }).catch(finishErr);
  });
  return totalBytes;
}
function pcm24kMonoToWavBase64(pcmChunks) {
  const pcmData = Buffer.concat(pcmChunks);
  const sampleRate = 24e3;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * bitsPerSample / 8;
  const blockAlign = numChannels * bitsPerSample / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmData.length, 40);
  return Buffer.concat([header, pcmData]).toString("base64");
}

// server/services/documentParserService.ts
var import_node_fs14 = __toESM(require("node:fs"), 1);
var import_node_path13 = __toESM(require("node:path"), 1);
var import_node_zlib2 = __toESM(require("node:zlib"), 1);
var MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;
var MAX_EXTRACTED_CHARS = 18e3;
var ALLOWED_DOCUMENT_EXTENSIONS = /* @__PURE__ */ new Set([
  ".pdf",
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".html",
  ".htm",
  ".xml",
  ".js",
  ".ts",
  ".tsx",
  ".jsx",
  ".py",
  ".css",
  ".log"
]);
function unescapePdfString(raw) {
  return raw.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "	").replace(/\\\(/g, "(").replace(/\\\)/g, ")").replace(/\\\\/g, "\\");
}
function collectPdfTextOperators(source) {
  const chunks = [];
  const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m;
  while ((m = tjRegex.exec(source)) !== null) {
    const cleaned = unescapePdfString(m[1]).replace(/[^\x20-\x7E\n\r\t]/g, " ").trim();
    if (cleaned.length > 0) chunks.push(cleaned);
  }
  const tjArrRegex = /\[([^\]]{1,2000})\]\s*TJ/g;
  while ((m = tjArrRegex.exec(source)) !== null) {
    const inner = m[1];
    const parts = [];
    const strRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let sm;
    while ((sm = strRegex.exec(inner)) !== null) {
      parts.push(unescapePdfString(sm[1]).replace(/[^\x20-\x7E]/g, ""));
    }
    const joined = parts.join("").trim();
    if (joined.length > 0) chunks.push(joined);
  }
  return chunks;
}
function extractTextFromPdfBuffer(buffer) {
  const latin = buffer.toString("latin1");
  const pieces = collectPdfTextOperators(latin);
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  let streamCount = 0;
  while ((match = streamRegex.exec(latin)) !== null && streamCount < 40) {
    streamCount += 1;
    const rawStream = Buffer.from(match[1], "latin1");
    if (rawStream.length === 0 || rawStream.length > 2 * 1024 * 1024) continue;
    try {
      const inflated = import_node_zlib2.default.inflateSync(rawStream, { maxOutputLength: 2 * 1024 * 1024 });
      const textChunk = collectPdfTextOperators(inflated.toString("latin1"));
      if (textChunk.length > 0) {
        pieces.push(...textChunk);
      }
    } catch {
    }
  }
  return pieces.join(" ").replace(/\s+/g, " ").trim();
}
async function saveAndExtractUploadedDocument(params) {
  const baseName = import_node_path13.default.basename(params.filename || "").trim();
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = import_node_path13.default.extname(safeName).toLowerCase();
  if (!safeName || !ALLOWED_DOCUMENT_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Unsupported file type "${ext || "unknown"}". Allowed: PDF, TXT, MD, CSV, JSON, HTML, and code files.`
    };
  }
  const cleanedBase64 = params.contentBase64.includes(",") ? params.contentBase64.split(",")[1] : params.contentBase64;
  const buffer = Buffer.from(cleanedBase64, "base64");
  if (buffer.length === 0 || buffer.length > MAX_DOCUMENT_BYTES) {
    return {
      ok: false,
      error: "File size must be between 1 byte and 8 MB."
    };
  }
  const stampedName = `${Date.now().toString(36)}_${safeName}`;
  const resolved = resolveSandboxPath(`Documents/Uploads/${stampedName}`);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  import_node_fs14.default.mkdirSync(import_node_path13.default.dirname(resolved.absPath), { recursive: true });
  import_node_fs14.default.writeFileSync(resolved.absPath, buffer);
  let rawText = "";
  if (ext === ".pdf") {
    rawText = extractTextFromPdfBuffer(buffer);
    if (rawText.length < 40 && isGeminiConfigured()) {
      try {
        const ai = getGeminiClient();
        const res = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: {
            parts: [
              { inlineData: { mimeType: "application/pdf", data: buffer.toString("base64") } },
              {
                text: "Extract the clean, readable text and key data tables from this PDF document verbatim without adding commentary."
              }
            ]
          }
        });
        rawText = (res.text ?? "").trim();
      } catch {
      }
    }
    if (!rawText) {
      return {
        ok: false,
        error: "\u0907\u0938 PDF \u0938\u0947 \u091F\u0947\u0915\u094D\u0938\u094D\u091F \u0928\u0939\u0940\u0902 \u0928\u093F\u0915\u093E\u0932\u093E \u091C\u093E \u0938\u0915\u093E (\u0936\u093E\u092F\u0926 \u092F\u0939 \u092A\u093E\u0938\u0935\u0930\u094D\u0921-\u092A\u094D\u0930\u094B\u091F\u0947\u0915\u094D\u091F\u0947\u0921 \u092F\u093E \u0916\u093E\u0932\u0940 \u0939\u0948)\u0964"
      };
    }
  } else {
    rawText = buffer.toString("utf8").replace(/\0/g, "").trim();
    if (!rawText) {
      return { ok: false, error: "\u0905\u092A\u0932\u094B\u0921 \u0915\u0940 \u0917\u0908 \u092B\u093C\u093E\u0907\u0932 \u0916\u093E\u0932\u0940 \u0939\u0948\u0964" };
    }
  }
  const truncated = rawText.length > MAX_EXTRACTED_CHARS;
  const finalText = truncated ? `${rawText.slice(0, MAX_EXTRACTED_CHARS)}
...[truncated]` : rawText;
  return {
    ok: true,
    document: {
      filename: safeName,
      relPath: resolved.relPath,
      extension: ext,
      sizeBytes: buffer.length,
      charCount: rawText.length,
      truncated,
      text: finalText
    }
  };
}

// server/services/screenshotService.ts
var import_node_child_process9 = require("node:child_process");
var import_node_fs15 = __toESM(require("node:fs"), 1);
var import_node_os8 = __toESM(require("node:os"), 1);
var import_node_path14 = __toESM(require("node:path"), 1);
var import_node_util7 = require("node:util");
var execFileAsync7 = (0, import_node_util7.promisify)(import_node_child_process9.execFile);
var MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;
function buildScreenshotFileName(ext = "png") {
  const now = /* @__PURE__ */ new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `screenshot_${stamp}.${ext}`;
}
function saveScreenshotDataUrl(dataUrl) {
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { ok: false, error: "Invalid screenshot image format. Expected PNG/JPEG base64 data URL." };
  }
  const ext = match[1] === "png" ? "png" : "jpg";
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > MAX_SCREENSHOT_BYTES) {
    return { ok: false, error: "Screenshot size must be between 1 byte and 10 MB." };
  }
  const filename = buildScreenshotFileName(ext);
  const resolved = resolveSandboxPath(`Screenshots/${filename}`);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  import_node_fs15.default.mkdirSync(import_node_path14.default.dirname(resolved.absPath), { recursive: true });
  import_node_fs15.default.writeFileSync(resolved.absPath, buffer);
  return {
    ok: true,
    screenshot: {
      relPath: resolved.relPath,
      filename,
      sizeBytes: buffer.length,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    }
  };
}
async function captureNativeOsScreenshot() {
  const filename = buildScreenshotFileName("png");
  const resolved = resolveSandboxPath(`Screenshots/${filename}`);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  import_node_fs15.default.mkdirSync(import_node_path14.default.dirname(resolved.absPath), { recursive: true });
  const platform = import_node_os8.default.platform();
  try {
    if (platform === "win32") {
      const psScript = [
        "Add-Type -AssemblyName System.Windows.Forms;",
        "Add-Type -AssemblyName System.Drawing;",
        "$bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen;",
        "$bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height);",
        "$g = [System.Drawing.Graphics]::FromImage($bmp);",
        "$g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size);",
        "$bmp.Save($env:VSMART_SHOT_OUT, [System.Drawing.Imaging.ImageFormat]::Png);",
        "$g.Dispose(); $bmp.Dispose();"
      ].join(" ");
      await execFileAsync7(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", psScript],
        {
          timeout: 8e3,
          env: { ...process.env, VSMART_SHOT_OUT: resolved.absPath }
        }
      );
    } else if (platform === "darwin") {
      await execFileAsync7("screencapture", ["-x", resolved.absPath], { timeout: 8e3 });
    } else {
      if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
        return { ok: false, error: "Headless server has no desktop display." };
      }
      const candidates = [
        ["gnome-screenshot", ["-f", resolved.absPath]],
        ["scrot", [resolved.absPath]],
        ["import", ["-window", "root", resolved.absPath]],
        ["grim", [resolved.absPath]]
      ];
      let captured = false;
      for (const [cmd, args] of candidates) {
        try {
          await execFileAsync7(cmd, args, { timeout: 6e3 });
          if (import_node_fs15.default.existsSync(resolved.absPath) && import_node_fs15.default.statSync(resolved.absPath).size > 0) {
            captured = true;
            break;
          }
        } catch {
        }
      }
      if (!captured) {
        return { ok: false, error: "No native Linux screenshot utility found." };
      }
    }
    if (!import_node_fs15.default.existsSync(resolved.absPath)) {
      return { ok: false, error: "Native screenshot file was not created." };
    }
    const buf = import_node_fs15.default.readFileSync(resolved.absPath);
    if (buf.length === 0 || buf.length > MAX_SCREENSHOT_BYTES) {
      import_node_fs15.default.unlinkSync(resolved.absPath);
      return { ok: false, error: "Captured screenshot was empty or too large." };
    }
    return {
      ok: true,
      dataUrl: `data:image/png;base64,${buf.toString("base64")}`,
      screenshot: {
        relPath: resolved.relPath,
        filename,
        sizeBytes: buf.length,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      }
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Native OS screenshot failed."
    };
  }
}
function listSavedScreenshots() {
  const dir = resolveSandboxPath("Screenshots");
  if (!dir.ok || !import_node_fs15.default.existsSync(dir.absPath)) return [];
  try {
    return import_node_fs15.default.readdirSync(dir.absPath).filter((f) => /\.(png|jpe?g)$/i.test(f)).map((filename) => {
      const abs = import_node_path14.default.join(dir.absPath, filename);
      const stat = import_node_fs15.default.statSync(abs);
      return {
        relPath: `Screenshots/${filename}`,
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString()
      };
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20);
  } catch {
    return [];
  }
}

// server/services/updateService.ts
var import_node_fs16 = __toESM(require("node:fs"), 1);
var import_node_path15 = __toESM(require("node:path"), 1);
function getCurrentAppVersion() {
  try {
    const pkgPath = import_node_path15.default.resolve(process.cwd(), "package.json");
    const raw = import_node_fs16.default.readFileSync(pkgPath, "utf8");
    const parsed = JSON.parse(raw);
    return (parsed.version || "1.0.0").replace(/^v/i, "").trim();
  } catch {
    return "1.0.0";
  }
}
function compareSemver(a, b) {
  const clean = (v) => v.replace(/^v/i, "").split("-")[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}
function isPrivateOrLocalHost(hostname) {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower === "127.0.0.1" || lower === "::1" || lower === "0.0.0.0") {
    return true;
  }
  if (lower.startsWith("10.") || lower.startsWith("192.168.") || lower.startsWith("169.254.")) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(lower);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}
function validateSafeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return void 0;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return void 0;
    if (isPrivateOrLocalHost(parsed.hostname)) return void 0;
    return parsed.toString();
  } catch {
    return void 0;
  }
}
async function checkForSoftwareUpdates() {
  const currentVersion = getCurrentAppVersion();
  const checkedAt = (/* @__PURE__ */ new Date()).toISOString();
  const rawFeed = process.env.VSMART_UPDATE_FEED_URL?.trim();
  if (!rawFeed) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      feedConfigured: false,
      checkedAt,
      message: `\u0906\u092A VSmart AI v${currentVersion} (\u0928\u0935\u0940\u0928\u0924\u092E \u0907\u0902\u0938\u094D\u091F\u0949\u0932\u094D\u0921 \u0935\u0930\u094D\u091C\u093C\u0928) \u091A\u0932\u093E \u0930\u0939\u0947 \u0939\u0948\u0902\u0964 \u0911\u091F\u094B-\u0905\u092A\u0921\u0947\u091F \u0915\u0947 \u0932\u093F\u090F \u0932\u093E\u0907\u0935 \u0938\u0930\u094D\u0935\u0930 \u092A\u0930 VSMART_UPDATE_FEED_URL \u0938\u0947\u091F \u0915\u0930\u0947\u0902\u0964`
    };
  }
  const safeFeedUrl = validateSafeHttpsUrl(rawFeed);
  if (!safeFeedUrl) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      feedConfigured: true,
      checkedAt,
      message: "Update feed URL must be a valid public HTTPS URL."
    };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5e3);
  try {
    const res = await fetch(safeFeedUrl, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": `VSmart-AI/${currentVersion}`
      }
    });
    if (!res.ok) {
      return {
        currentVersion,
        latestVersion: currentVersion,
        updateAvailable: false,
        feedConfigured: true,
        checkedAt,
        message: `Update server returned HTTP ${res.status}. Please try again later.`
      };
    }
    const payload = await res.json();
    const latestVersion = (payload.version || payload.tag_name || currentVersion).replace(/^v/i, "").trim();
    const exeAssetUrl = payload.assets?.find(
      (a) => (a.name || "").toLowerCase().endsWith(".exe")
    )?.browser_download_url;
    const safeDownloadUrl = validateSafeHttpsUrl(
      payload.downloadUrl || exeAssetUrl || payload.html_url
    );
    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;
    return {
      currentVersion,
      latestVersion,
      updateAvailable,
      feedConfigured: true,
      releaseNotes: (payload.notes || payload.body || "").slice(0, 1200) || void 0,
      downloadUrl: safeDownloadUrl,
      publishedAt: payload.publishedAt || payload.published_at,
      checkedAt,
      message: updateAvailable ? `\u0928\u092F\u093E \u0905\u092A\u0921\u0947\u091F v${latestVersion} \u0909\u092A\u0932\u092C\u094D\u0927 \u0939\u0948! \u0928\u0940\u091A\u0947 \u0938\u0947 \u0928\u092F\u093E .exe \u0921\u093E\u0909\u0928\u0932\u094B\u0921 \u0915\u0930\u0915\u0947 \u0907\u0902\u0938\u094D\u091F\u0949\u0932 \u0915\u0930\u0947\u0902\u0964` : `\u0906\u092A\u0915\u093E VSmart AI (v${currentVersion}) \u092A\u0942\u0930\u0940 \u0924\u0930\u0939 \u0905\u092A-\u091F\u0942-\u0921\u0947\u091F \u0939\u0948\u0964`
    };
  } catch {
    return {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      feedConfigured: true,
      checkedAt,
      message: "\u0905\u092A\u0921\u0947\u091F \u0938\u0930\u094D\u0935\u0930 \u0938\u0947 \u0915\u0928\u0947\u0915\u094D\u0936\u0928 \u0928\u0939\u0940\u0902 \u0939\u094B \u0938\u0915\u093E (\u0911\u092B\u093C\u0932\u093E\u0907\u0928 \u092F\u093E \u091F\u093E\u0907\u092E\u0906\u0909\u091F)\u0964"
    };
  } finally {
    clearTimeout(timeout);
  }
}

// server.ts
var DEFAULT_PORT = 3e3;
async function startServer(options = {}) {
  ensureInitialized();
  const app = (0, import_express.default)();
  app.use(import_express.default.json({ limit: "25mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      workspaceRoot: WORKSPACE_ROOT,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get("/api/bootstrap", async (req, res) => {
    const store = readStore();
    const lite = req.query.lite === "1" || req.query.lite === "true";
    const downloads = resolveSandboxPath("Downloads");
    let workspaceFiles = [];
    if (downloads.ok && import_node_fs17.default.existsSync(downloads.absPath)) {
      workspaceFiles = import_node_fs17.default.readdirSync(downloads.absPath, { withFileTypes: true }).map((entry) => {
        const abs = import_node_path16.default.join(downloads.absPath, entry.name);
        const stat = import_node_fs17.default.statSync(abs);
        return {
          name: entry.name,
          path: `Downloads/${entry.name}`,
          type: entry.isDirectory() ? "directory" : "file",
          sizeBytes: stat.size,
          extension: entry.isFile() ? import_node_path16.default.extname(entry.name).toLowerCase() : void 0,
          modifiedAt: stat.mtime.toISOString()
        };
      }).sort((a, b) => a.type !== b.type ? a.type === "directory" ? -1 : 1 : a.name.localeCompare(b.name));
    }
    const briefing = buildSystemBriefing();
    if (lite) {
      res.json({
        memories: store.memories,
        reminders: store.reminders,
        tasks: store.tasks,
        workspaceFiles,
        briefing,
        routines: store.routines,
        managedServers: getManagedServers()
      });
      return;
    }
    let licenseStatus = null;
    try {
      licenseStatus = await getCurrentDeviceLicenseStatus({ forceVerify: false });
    } catch {
      licenseStatus = null;
    }
    res.json({
      settings: store.settings,
      memories: store.memories,
      reminders: store.reminders,
      tasks: store.tasks,
      workspaceFiles,
      briefing,
      routines: store.routines,
      sessions: store.sessions,
      managedServers: getManagedServers(),
      licenseStatus
    });
  });
  app.get("/api/settings", (_req, res) => {
    const store = readStore();
    res.json(store.settings);
  });
  app.put("/api/settings", (req, res) => {
    const store = readStore();
    const body = req.body;
    store.settings = {
      ai: { ...store.settings.ai, ...body.ai },
      voice: { ...store.settings.voice, ...body.voice },
      tts: { ...store.settings.tts, ...body.tts },
      desktop: { ...store.settings.desktop, ...body.desktop },
      assistant: {
        ...store.settings.assistant,
        ...body.assistant,
        name: (body.assistant?.name ?? store.settings.assistant.name).trim().slice(0, 32) || "JARVIS"
      }
    };
    writeStore(store);
    res.json(store.settings);
  });
  app.get("/api/ollama/status", async (req, res) => {
    const store = readStore();
    const targetUrl = typeof req.query.url === "string" && req.query.url.trim() ? req.query.url.trim() : store.settings.ai.ollamaUrl;
    const [ollama, hardware] = await Promise.all([
      detectOllamaStatus(targetUrl),
      Promise.resolve(getHardwareProfile())
    ]);
    res.json({ ollama, hardware });
  });
  app.post("/api/chat/stream", async (req, res) => {
    const {
      message,
      history = [],
      screenImageBase64,
      isElectronRuntime = false,
      sessionId,
      activeProjectName,
      settingsOverride
    } = req.body;
    if (!message || typeof message !== "string" || !message.trim()) {
      res.status(400).json({ error: "Message text is required." });
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const store = readStore();
    const effectiveSettings = settingsOverride ? {
      ai: { ...store.settings.ai, ...settingsOverride.ai },
      voice: { ...store.settings.voice, ...settingsOverride.voice },
      tts: { ...store.settings.tts, ...settingsOverride.tts },
      desktop: { ...store.settings.desktop, ...settingsOverride.desktop },
      assistant: { ...store.settings.assistant, ...settingsOverride.assistant }
    } : store.settings;
    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });
    const writeEvent = (event) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(event)}

`);
      }
    };
    await runOrchestrator({
      userMessage: message.trim(),
      history,
      settings: effectiveSettings,
      screenImageBase64,
      isElectronRuntime,
      sessionId: typeof sessionId === "string" ? sessionId : void 0,
      activeProjectName: typeof activeProjectName === "string" ? activeProjectName : void 0,
      signal: controller.signal,
      emit: writeEvent
    });
    if (!res.writableEnded) {
      res.end();
    }
  });
  app.post("/api/tools/confirm", async (req, res) => {
    const { confirmationId, approved, isElectronRuntime = false, sessionId } = req.body;
    if (!confirmationId) {
      res.status(400).json({ error: "confirmationId is required." });
      return;
    }
    const store = readStore();
    const pending = store.pendingConfirmations[confirmationId];
    if (!pending) {
      res.status(404).json({ error: "Confirmation request not found or already resolved." });
      return;
    }
    delete store.pendingConfirmations[confirmationId];
    writeStore(store);
    if (!approved) {
      const isHindi = store.settings.voice.language === "hi-IN" || store.settings.voice.language === "auto";
      res.json({
        ok: false,
        cancelled: true,
        toolName: pending.toolName,
        summary: isHindi ? "\u0920\u0940\u0915 \u0939\u0948 \u092C\u0949\u0938, \u092F\u0939 \u090F\u0915\u094D\u0936\u0928 \u0930\u0926\u094D\u0926 \u0915\u0930 \u0926\u093F\u092F\u093E \u0917\u092F\u093E \u0939\u0948\u0964 \u0915\u094B\u0908 \u092C\u0926\u0932\u093E\u0935 \u0928\u0939\u0940\u0902 \u0915\u093F\u092F\u093E \u0917\u092F\u093E\u0964" : `Cancelled "${pending.toolName}" as requested. No changes were made.`
      });
      return;
    }
    const result = await executeTool({
      toolName: pending.toolName,
      rawArgs: pending.args,
      bypassConfirmation: true,
      isElectronRuntime,
      sessionId: typeof sessionId === "string" ? sessionId : void 0
    });
    recordToolOutcomeInContext(
      typeof sessionId === "string" ? sessionId : void 0,
      pending.toolName,
      pending.args,
      result.ok,
      result.summary,
      result.data
    );
    res.json(result);
  });
  app.post("/api/tools/execute", async (req, res) => {
    const { toolName, args = {}, isElectronRuntime = false, sessionId } = req.body;
    if (!toolName) {
      res.status(400).json({ error: "toolName is required." });
      return;
    }
    const result = await executeTool({
      toolName,
      rawArgs: args,
      isElectronRuntime,
      sessionId: typeof sessionId === "string" ? sessionId : void 0
    });
    res.json(result);
  });
  app.get("/api/tools/catalog", (_req, res) => {
    res.json(getToolCatalog());
  });
  app.get("/api/system/environment", (req, res) => {
    const refresh = req.query.refresh === "1" || req.query.refresh === "true";
    res.json(getFullEnvironmentReport(refresh));
  });
  app.get("/api/agent/tasks", (_req, res) => {
    res.json({ tasks: getActiveTasksSnapshot() });
  });
  app.get("/api/agent/context/:sessionId", (req, res) => {
    const session = getSessionContext(req.params.sessionId);
    const activeProject = getProjectContext(session.activeProjectName);
    res.json({
      session,
      activeProject,
      projects: listProjectContexts()
    });
  });
  const updateContextSchema = import_zod2.z.object({
    activeProjectName: import_zod2.z.string().max(64).optional(),
    preferredEditorId: import_zod2.z.string().max(64).optional(),
    preferredEditorName: import_zod2.z.string().max(80).optional(),
    preferredBrowserMode: import_zod2.z.boolean().optional(),
    lastFramework: import_zod2.z.string().max(80).optional()
  });
  app.put("/api/agent/context/:sessionId", (req, res) => {
    const parsed = updateContextSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid context update payload." });
      return;
    }
    const updated = updateSessionContext(req.params.sessionId, parsed.data);
    res.json(updated);
  });
  app.delete("/api/agent/context/:sessionId", (req, res) => {
    const cleared = clearSessionContext(req.params.sessionId);
    res.json({ ok: true, cleared });
  });
  app.post("/api/voice/transcribe", async (req, res) => {
    const {
      audioBase64,
      mimeType = "audio/webm",
      languageHint = "auto",
      voicePreset = "standard"
    } = req.body;
    if (!audioBase64) {
      res.status(400).json({ error: "audioBase64 is required." });
      return;
    }
    const normalizedMime = mimeType.split(";")[0].trim() || "audio/webm";
    const cleaned = audioBase64.replace(/^data:audio\/[a-zA-Z0-9.+;= -]+;base64,/, "").trim();
    if (!cleaned || cleaned.length < 3200) {
      res.json({ transcript: "" });
      return;
    }
    const SERVER_HALLUCINATION_RE = /^(?:thank you(?: so much| very much)?(?: for watching)?|thanks(?: a lot| so much)?(?: for watching)?|please subscribe|like and subscribe|subtitles? by.*|amara\.org.*|captioning by.*|transcribed by.*|bye(?: bye)?|goodbye|foreign|applause|laughter|music|you|uh+|um+|hmm+|धन्यवाद|वीडियो देखने के लिए धन्यवाद|सब्सक्राइब(?: करें)?|सदस्यता लें|चैनल को सब्सक्राइब(?: करें)?|लाइक और सब्सक्राइब(?: करें)?|लाइक और शेयर(?: करें)?|बेल आइकन दबाएं|आभार|अलविदा|बाय(?: बाय)?|\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?)$/i;
    const cleanTranscript = (raw) => {
      const trimmed = raw.replace(/^["'`]+|["'`]+$/g, "").replace(/\[(silence|inaudible|noise|background noise|music|blank_audio|applause|laughter)\]/gi, "").replace(/\((silence|inaudible|noise|background noise|music|applause|laughter)\)/gi, "").replace(/\s+/g, " ").trim();
      const stripped = trimmed.replace(/[^\p{L}\p{M}\p{N}\s]/gu, "").trim();
      if (stripped.length < 2) return "";
      if (SERVER_HALLUCINATION_RE.test(trimmed) || SERVER_HALLUCINATION_RE.test(stripped)) {
        return "";
      }
      return trimmed;
    };
    if (!isGeminiConfigured()) {
      const whisperUrl = readStore().settings.ai.whisperUrl?.trim();
      if (whisperUrl) {
        try {
          const audioBuf = Buffer.from(cleaned, "base64");
          const form = new FormData();
          form.append("audio_file", new Blob([audioBuf], { type: normalizedMime }), "speech.webm");
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 3e3);
          try {
            const wRes = await fetch(whisperUrl, {
              method: "POST",
              body: form,
              signal: ctrl.signal
            });
            if (wRes.ok) {
              const contentType = wRes.headers.get("content-type") || "";
              const text = contentType.includes("application/json") ? String((await wRes.json()).text ?? "") : await wRes.text();
              res.json({ transcript: cleanTranscript(text) });
              return;
            }
          } finally {
            clearTimeout(timer);
          }
        } catch {
        }
      }
      res.status(503).json({
        transcript: "",
        error: "Server audio transcription requires GEMINI_API_KEY. Browser speech recognition remains active."
      });
      return;
    }
    const promptHint = voicePreset === "indian_contextual_english" ? "Transcribe accurately for a speaker with a regional Indian English accent. Pay careful attention to Indian English cadence, consonant clusters, and Indian names/terms while keeping standard English spelling. Output ONLY the clean spoken transcript. If there is only silence or background noise, output an empty string." : languageHint === "hi-IN" ? "Transcribe accurately in natural Hindi (Devanagari script) or everyday Hinglish exactly as spoken by an Indian user giving voice assistant commands (like opening apps, creating folders/notes/reminders, or asking questions). Output ONLY the clean spoken transcript with no commentary. If there is only silence or background noise, output an empty string." : languageHint === "mr-IN" ? "Transcribe accurately in Marathi/English as spoken. Output ONLY the clean transcript. If there is only silence or noise, output an empty string." : "Transcribe accurately. The speaker speaks natural Hindi, Hinglish, Indian English, or Marathi. Output ONLY the clean transcript. If there is only silence or background noise, output an empty string.";
    const cleanTranscriptWithTimestamps = (raw) => {
      const cleanedText = cleanTranscript(raw).replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?$/g, "").trim();
      return cleanedText.length >= 2 ? cleanedText : "";
    };
    const aiBeta = getGeminiTtsClient();
    const aiV1 = getGeminiClient();
    const sttCandidates = [
      { model: "gemini-3.5-transcribe", client: aiBeta },
      { model: "gemini-3.5-flash-lite", client: aiV1, thinkingMinimal: true },
      { model: "gemini-helium", client: aiV1, thinkingMinimal: true }
    ];
    let lastError = "Transcription failed";
    let lastStatus = 500;
    let attempted = 0;
    for (const candidate of sttCandidates) {
      if (isTtsModelCoolingDown(candidate.model)) continue;
      attempted++;
      try {
        const response = await candidate.client.models.generateContent({
          model: candidate.model,
          contents: {
            parts: [
              { inlineData: { mimeType: normalizedMime, data: cleaned } },
              { text: promptHint }
            ]
          },
          ...candidate.thinkingMinimal ? { config: { thinkingConfig: { thinkingLevel: import_genai5.ThinkingLevel.MINIMAL } } } : {}
        });
        res.json({ transcript: cleanTranscriptWithTimestamps(response.text ?? "") });
        return;
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastError = err instanceof Error ? err.message : lastError;
        if (status === 429) {
          ttsModelCooldownUntil.set(candidate.model, Date.now() + 2 * 6e4);
        } else if (status === 503) {
          ttsModelCooldownUntil.set(candidate.model, Date.now() + 45e3);
        }
      }
    }
    if (attempted === 0) {
      lastStatus = 429;
    }
    res.status(lastStatus === 429 ? 429 : lastStatus === 503 ? 503 : 500).json({
      transcript: "",
      error: lastStatus === 429 ? "Voice transcription rate limit reached. Using browser speech fallback." : lastError
    });
  });
  const ttsCache = /* @__PURE__ */ new Map();
  const ALLOWED_TTS_VOICES = /* @__PURE__ */ new Set(["KoreExpressive", "Puck", "Charon", "Kore", "Fenrir", "Zephyr"]);
  const MALE_TTS_VOICES = /* @__PURE__ */ new Set(["Charon", "Puck", "Fenrir"]);
  const TTS_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];
  const EXPRESSIVE_TTS_MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];
  const ttsModelCooldownUntil = /* @__PURE__ */ new Map();
  const FUNNY_EMOTION_RE = /(हाहा+|हहा+|हीही+|हंसी|हँसी|मज़ाक|मजाक|फनी|जोक|चुटकुला|मुस्कुरा|\bhaha+\b|\bhehe+\b|\bhihi+\b|\blol\b|\bfunny\b|\bjoke\b|\bhilarious\b|[😂🤣😄😆😁😉])/i;
  const EMPATHETIC_EMOTION_RE = /(उदास|थक|थकान|टेंशन|परेशान|दुख|चिंता|फिक्र|माफ़|माफ|सॉरी|अकेला|तनाव|आराम कर|हिम्मत|\bsad\b|\btired\b|\bstress|\bworried\b|\bsorry\b|\bupset\b|\blonely\b|\bexhausted\b)/i;
  const EXCITED_EMOTION_RE = /(वाह|कमाल|शानदार|ज़बरदस्त|जबरदस्त|बधाई|मज़ा आ|सुपर|जीत गए|\bcongrats\b|\bawesome\b|\bamazing\b|\bfantastic\b|\bwoohoo\b|[🎉✨🥳])/i;
  function detectSpeechEmotion(text) {
    if (FUNNY_EMOTION_RE.test(text)) return "funny";
    if (EMPATHETIC_EMOTION_RE.test(text)) return "empathetic";
    if (EXCITED_EMOTION_RE.test(text)) return "excited";
    return "warm";
  }
  function isTtsModelCoolingDown(model) {
    const until = ttsModelCooldownUntil.get(model);
    if (!until) return false;
    if (Date.now() >= until) {
      ttsModelCooldownUntil.delete(model);
      return false;
    }
    return true;
  }
  function getTtsErrorStatus(err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/(429|RESOURCE_EXHAUSTED|rate[\s_-]*(?:limit|exceed)|quota|too many requests)/i.test(msg)) return 429;
    if (/(503|UNAVAILABLE|overloaded)/i.test(msg)) return 503;
    return 500;
  }
  function resolvePrebuiltVoice(voiceName) {
    if (voiceName === "KoreExpressive") return "Kore";
    return ALLOWED_TTS_VOICES.has(voiceName) ? voiceName : "Kore";
  }
  function buildServerTtsStyle(voiceName, emotion, clientStyle) {
    const isExpressive = voiceName === "KoreExpressive";
    if (MALE_TTS_VOICES.has(voiceName)) {
      if (clientStyle?.trim()) return clientStyle.trim();
      return "Clear, confident, warm Indian male voice with fluent native Hindi and English pronunciation, steady natural pacing like a real human JARVIS assistant";
    }
    if (isExpressive) {
      switch (emotion) {
        case "funny":
          return "Real, natural, expressive young Indian woman speaking fluent Hindi with genuine amusement, warmth, and a light natural laugh in her voice\u2014smiling like a close human friend, never robotic";
        case "empathetic":
          return "Gentle, deeply caring, empathetic real Indian woman speaking soft, comforting Hindi with genuine emotional warmth and tenderness, slightly slower soothing cadence";
        case "excited":
          return "Bright, joyful, genuinely enthusiastic real Indian woman speaking lively Hindi with a smiling expressive voice and natural Indian inflection";
        default:
          return "Real, lifelike, emotionally expressive Indian woman speaking fluent everyday Hindi and English with natural human warmth, subtle smile, and genuine empathy\u2014sounds completely human";
      }
    }
    if (emotion === "funny") {
      return "Warm, expressive Indian female voice speaking natural Hindi with a light smile and genuine amusement";
    }
    if (emotion === "empathetic") {
      return "Soft, caring, empathetic Indian female voice speaking gentle reassuring Hindi with warmth";
    }
    return clientStyle?.trim() || "Clear, warm, natural Indian female voice with fluent native Hindi and English pronunciation and polite conversational tone";
  }
  function prepareTextForTtsModel(rawText, model, isExpressive, emotion) {
    const withoutEmojis = rawText.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ").replace(/\s+/g, " ").trim();
    if (model === "gemini-3.8-flash-tts" && isExpressive) {
      let expressive = withoutEmojis.replace(/(?:हाहा+|हहा+|हीही+|\bhaha+\b|\bhehe+\b|\bhihi+\b)[!,.।]*/gi, "<laugh>").replace(/(<laugh>\s*){2,}/g, "<laugh> ").trim();
      if (emotion === "funny" && !expressive.includes("<laugh>")) {
        expressive = `<laugh> ${expressive}`;
      } else if (emotion === "empathetic" && !expressive.includes("<breath>")) {
        expressive = `<breath> ${expressive}`;
      }
      return expressive;
    }
    return withoutEmojis.replace(/<(laugh|breath|gasp)>/gi, "").replace(/\s+/g, " ").trim();
  }
  function getAvailableTtsModels(preferExpressive) {
    const order = preferExpressive ? EXPRESSIVE_TTS_MODELS : TTS_MODELS;
    return order.filter((m) => !isTtsModelCoolingDown(m));
  }
  app.post("/api/voice/tts/stream", async (req, res) => {
    const {
      text,
      voiceName = "KoreExpressive",
      style
    } = req.body;
    if (!text || !text.trim()) {
      res.status(400).json({ error: "text is required." });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: "GEMINI_API_KEY not configured for server TTS." });
      return;
    }
    const abortController = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) abortController.abort();
    });
    const requestedVoice = ALLOWED_TTS_VOICES.has(voiceName) ? voiceName : "KoreExpressive";
    const isExpressive = requestedVoice === "KoreExpressive";
    const prebuiltVoice = resolvePrebuiltVoice(requestedVoice);
    const trimmedText = text.trim().slice(0, 1200);
    const emotion = detectSpeechEmotion(trimmedText);
    const effectiveStyle = buildServerTtsStyle(requestedVoice, emotion, style);
    let lastStatus = 500;
    let lastMsg = "Streaming TTS failed";
    let attempted = 0;
    if (!isTtsModelCoolingDown("gemini-4-live")) {
      attempted++;
      try {
        let wroteAny = false;
        const liveBytes = await streamNativeLiveAudio({
          text: trimmedText,
          prebuiltVoiceName: prebuiltVoice,
          emotion,
          isExpressive,
          signal: abortController.signal,
          onPcmChunk: (pcmChunk) => {
            if (abortController.signal.aborted || res.writableEnded) return;
            if (!res.headersSent) {
              res.setHeader("Content-Type", "audio/l16;rate=24000;channels=1");
              res.setHeader("Cache-Control", "no-cache, no-transform");
              res.setHeader("X-TTS-Model", "gemini-4-live");
              res.setHeader("X-TTS-Voice", requestedVoice);
              res.setHeader("X-TTS-Emotion", emotion);
              res.flushHeaders?.();
            }
            res.write(pcmChunk);
            wroteAny = true;
          }
        });
        if (wroteAny || liveBytes > 0 || abortController.signal.aborted) {
          if (!res.writableEnded) res.end();
          return;
        }
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastMsg = err instanceof Error ? err.message : "Gemini 4 Live audio failed";
        if (status === 429) {
          ttsModelCooldownUntil.set("gemini-4-live", Date.now() + 2 * 6e4);
        } else if (status === 503) {
          ttsModelCooldownUntil.set("gemini-4-live", Date.now() + 45e3);
        }
        if (res.headersSent) {
          if (!res.writableEnded) res.end();
          return;
        }
      }
    }
    const ttsAi = getGeminiTtsClient();
    const candidateModels = getAvailableTtsModels(isExpressive);
    for (const model of candidateModels) {
      if (abortController.signal.aborted) break;
      attempted++;
      try {
        const spokenText = prepareTextForTtsModel(trimmedText, model, isExpressive, emotion);
        const responseStream = await ttsAi.models.generateContentStream({
          model,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: spokenText,
                  speechMetadata: { style: effectiveStyle }
                }
              ]
            }
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: prebuiltVoice }
              }
            }
          }
        });
        let wroteAny = false;
        for await (const chunk of responseStream) {
          if (abortController.signal.aborted) break;
          const data = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (data) {
            if (!res.headersSent) {
              res.setHeader("Content-Type", "audio/l16;rate=24000;channels=1");
              res.setHeader("Cache-Control", "no-cache, no-transform");
              res.setHeader("X-TTS-Model", model);
              res.setHeader("X-TTS-Voice", requestedVoice);
              res.setHeader("X-TTS-Emotion", emotion);
              res.flushHeaders?.();
            }
            res.write(Buffer.from(data, "base64"));
            wroteAny = true;
          }
        }
        if (wroteAny || abortController.signal.aborted) {
          if (!res.writableEnded) res.end();
          return;
        }
        lastMsg = `TTS model ${model} returned empty audio stream.`;
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastMsg = err instanceof Error ? err.message : "Streaming TTS failed";
        if (status === 429) {
          ttsModelCooldownUntil.set(model, Date.now() + 10 * 6e4);
        } else if (status === 503) {
          ttsModelCooldownUntil.set(model, Date.now() + 9e4);
        }
        if (res.headersSent) {
          if (!res.writableEnded) res.end();
          return;
        }
      }
    }
    if (!res.headersSent) {
      if (attempted === 0) {
        lastStatus = 429;
        lastMsg = "TTS models are temporarily cooling down after rate limit.";
      }
      res.status(lastStatus).json({ error: lastMsg });
    } else if (!res.writableEnded) {
      res.end();
    }
  });
  app.post("/api/voice/tts", async (req, res) => {
    const {
      text,
      voiceName = "KoreExpressive",
      style
    } = req.body;
    if (!text || !text.trim()) {
      res.status(400).json({ error: "text is required." });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: "GEMINI_API_KEY not configured for server TTS." });
      return;
    }
    const requestedVoice = ALLOWED_TTS_VOICES.has(voiceName) ? voiceName : "KoreExpressive";
    const isExpressive = requestedVoice === "KoreExpressive";
    const prebuiltVoice = resolvePrebuiltVoice(requestedVoice);
    const trimmedText = text.trim().slice(0, 1200);
    const emotion = detectSpeechEmotion(trimmedText);
    const effectiveStyle = buildServerTtsStyle(requestedVoice, emotion, style);
    const cacheKey = `${requestedVoice}::${emotion}::${effectiveStyle.slice(0, 40)}::${trimmedText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json({ audioBase64: cached, mimeType: "audio/wav", cached: true, voiceName: requestedVoice, emotion });
      return;
    }
    let lastStatus = 500;
    let lastMsg = "TTS generation failed";
    let attempted = 0;
    if (!isTtsModelCoolingDown("gemini-4-live")) {
      attempted++;
      try {
        const pcmChunks = [];
        const totalBytes = await streamNativeLiveAudio({
          text: trimmedText,
          prebuiltVoiceName: prebuiltVoice,
          emotion,
          isExpressive,
          onPcmChunk: (chunk) => pcmChunks.push(chunk)
        });
        if (totalBytes > 0 && pcmChunks.length > 0) {
          const base64Audio = pcm24kMonoToWavBase64(pcmChunks);
          if (ttsCache.size >= 40) {
            const oldestKey = ttsCache.keys().next().value;
            if (oldestKey) ttsCache.delete(oldestKey);
          }
          ttsCache.set(cacheKey, base64Audio);
          res.json({
            audioBase64: base64Audio,
            mimeType: "audio/wav",
            model: "gemini-4-live",
            voiceName: requestedVoice,
            emotion
          });
          return;
        }
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastMsg = err instanceof Error ? err.message : "Gemini 4 Live audio failed";
        if (status === 429) {
          ttsModelCooldownUntil.set("gemini-4-live", Date.now() + 2 * 6e4);
        } else if (status === 503) {
          ttsModelCooldownUntil.set("gemini-4-live", Date.now() + 45e3);
        }
      }
    }
    const ttsAi = getGeminiTtsClient();
    const candidateModels = getAvailableTtsModels(isExpressive);
    for (const model of candidateModels) {
      attempted++;
      try {
        const spokenText = prepareTextForTtsModel(trimmedText, model, isExpressive, emotion);
        const response = await ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: spokenText,
                  speechMetadata: { style: effectiveStyle }
                }
              ]
            }
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: prebuiltVoice }
              }
            }
          }
        });
        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          lastMsg = `No audio returned by ${model}.`;
          continue;
        }
        if (ttsCache.size >= 40) {
          const oldestKey = ttsCache.keys().next().value;
          if (oldestKey) ttsCache.delete(oldestKey);
        }
        ttsCache.set(cacheKey, base64Audio);
        res.json({ audioBase64: base64Audio, mimeType: "audio/wav", model, voiceName: requestedVoice, emotion });
        return;
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastMsg = err instanceof Error ? err.message : "TTS generation failed";
        if (status === 429) {
          ttsModelCooldownUntil.set(model, Date.now() + 10 * 6e4);
        } else if (status === 503) {
          ttsModelCooldownUntil.set(model, Date.now() + 9e4);
        }
      }
    }
    if (attempted === 0) {
      lastStatus = 429;
      lastMsg = "TTS models are temporarily cooling down after rate limit.";
    }
    res.status(lastStatus).json({ error: lastMsg });
  });
  app.post("/api/vision/analyze", async (req, res) => {
    const { imageBase64, question = "Describe what is on screen and extract any key text or errors." } = req.body;
    if (!imageBase64) {
      res.status(400).json({ error: "imageBase64 is required." });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: "GEMINI_API_KEY is required for visual screen understanding." });
      return;
    }
    if (isTtsModelCoolingDown("gemini-4-hydrogen")) {
      res.status(429).json({ error: "Vision model is temporarily cooling down after rate limit." });
      return;
    }
    try {
      const ai = getGeminiClient();
      const cleaned = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            { inlineData: { mimeType: "image/png", data: cleaned } },
            {
              text: `Analyze this screen capture carefully. Perform OCR on visible errors, UI labels, buttons, or documents, and answer: ${question}`
            }
          ]
        }
      });
      res.json({ analysis: response.text ?? "" });
    } catch (err) {
      const status = getTtsErrorStatus(err);
      if (status === 429) {
        ttsModelCooldownUntil.set("gemini-4-hydrogen", Date.now() + 9e4);
      } else if (status === 503) {
        ttsModelCooldownUntil.set("gemini-4-hydrogen", Date.now() + 45e3);
      }
      const msg = err instanceof Error ? err.message : "Screen analysis failed";
      res.status(status).json({ error: msg });
    }
  });
  app.get("/api/memories", (_req, res) => {
    res.json(listMemories());
  });
  app.post("/api/memories", (req, res) => {
    const { category = "instruction", key, value } = req.body;
    if (!key?.trim() || !value?.trim()) {
      res.status(400).json({ error: "Both key and value are required." });
      return;
    }
    const result = saveMemory({ category, key, value, approved: true });
    res.json(result);
  });
  app.patch("/api/memories/:id", (req, res) => {
    const updated = updateMemory(req.params.id, req.body);
    if (!updated) {
      res.status(404).json({ error: "Memory not found." });
      return;
    }
    res.json(updated);
  });
  app.delete("/api/memories/:id", (req, res) => {
    const deleted = deleteMemory(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: "Memory not found." });
      return;
    }
    res.json({ ok: true });
  });
  app.get("/api/productivity", (_req, res) => {
    const store = readStore();
    res.json({
      reminders: store.reminders,
      notes: store.notes,
      tasks: store.tasks
    });
  });
  app.post("/api/reminders", (req, res) => {
    const { title, dueAt } = req.body;
    if (!title?.trim()) {
      res.status(400).json({ error: "Reminder title is required." });
      return;
    }
    const store = readStore();
    const item = {
      id: `rem_${(0, import_node_crypto8.randomUUID)().slice(0, 8)}`,
      title: title.trim(),
      dueAt: dueAt || new Date(Date.now() + 864e5).toISOString(),
      completed: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    store.reminders.unshift(item);
    writeStore(store);
    res.json(item);
  });
  app.patch("/api/reminders/:id", (req, res) => {
    const store = readStore();
    const found = store.reminders.find((r) => r.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: "Reminder not found." });
      return;
    }
    if (typeof req.body.completed === "boolean") found.completed = req.body.completed;
    if (typeof req.body.title === "string") found.title = req.body.title;
    writeStore(store);
    res.json(found);
  });
  app.delete("/api/reminders/:id", (req, res) => {
    const store = readStore();
    store.reminders = store.reminders.filter((r) => r.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });
  app.patch("/api/tasks/:id", (req, res) => {
    const store = readStore();
    const found = store.tasks.find((t) => t.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: "Task not found." });
      return;
    }
    if (req.body.status) found.status = req.body.status;
    writeStore(store);
    res.json(found);
  });
  app.get("/api/system/briefing", (_req, res) => {
    res.json(buildSystemBriefing());
  });
  const launchSystemAppSchema = import_zod2.z.object({
    appId: import_zod2.z.string().trim().min(2).max(120)
  });
  app.get("/api/system/apps", (req, res) => {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    res.json(discoverInstalledSystemApps(forceRefresh));
  });
  app.post("/api/system/apps/launch", async (req, res) => {
    const parsed = launchSystemAppSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: "Valid appId is required." });
      return;
    }
    const result = await launchDiscoveredSystemApp(parsed.data.appId);
    res.status(result.ok ? 200 : 400).json(result);
  });
  app.get("/api/system/editors", (req, res) => {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    res.json(analyzeDevEnvironment(forceRefresh));
  });
  app.get("/api/system/managed-servers", (_req, res) => {
    res.json({ servers: getManagedServers() });
  });
  app.post("/api/system/managed-servers/stop", async (req, res) => {
    const target = typeof req.body?.target === "string" || typeof req.body?.target === "number" ? req.body.target : "";
    if (!String(target).trim()) {
      res.status(400).json({ ok: false, message: "Server project name or port is required." });
      return;
    }
    const result = await stopLocalProjectServer(target);
    res.status(result.ok ? 200 : 404).json(result);
  });
  const appPrefSchema = import_zod2.z.object({
    sessionId: import_zod2.z.string().max(120).optional(),
    category: import_zod2.z.string().min(2).max(40),
    appId: import_zod2.z.string().min(1).max(80),
    appName: import_zod2.z.string().min(1).max(80),
    projectName: import_zod2.z.string().max(64).optional()
  });
  app.post("/api/context/app-preference", (req, res) => {
    const parsed = appPrefSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: "Invalid app preference payload." });
      return;
    }
    const session = setPreferredApp(
      parsed.data.sessionId,
      parsed.data.category,
      parsed.data.appId,
      parsed.data.appName,
      parsed.data.projectName
    );
    res.json({ ok: true, session });
  });
  const saveScreenshotSchema = import_zod2.z.object({
    dataUrl: import_zod2.z.string().min(32).max(15e6)
  });
  app.post("/api/system/screenshot/capture", async (_req, res) => {
    const result = await captureNativeOsScreenshot();
    if (!result.ok) {
      res.status(422).json(result);
      return;
    }
    res.json(result);
  });
  app.post("/api/system/screenshot/save", (req, res) => {
    const parsed = saveScreenshotSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: "Valid base64 screenshot dataUrl is required." });
      return;
    }
    const saved = saveScreenshotDataUrl(parsed.data.dataUrl);
    if (!saved.ok) {
      res.status(400).json(saved);
      return;
    }
    res.status(201).json(saved);
  });
  app.get("/api/system/screenshots", (_req, res) => {
    res.json({ screenshots: listSavedScreenshots() });
  });
  const extractDocumentSchema = import_zod2.z.object({
    filename: import_zod2.z.string().trim().min(1).max(160),
    contentBase64: import_zod2.z.string().min(4).max(12e6)
  });
  app.post("/api/documents/extract", async (req, res) => {
    const parsed = extractDocumentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: "Valid filename and base64 file content are required." });
      return;
    }
    const result = await saveAndExtractUploadedDocument(parsed.data);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json(result);
  });
  app.get("/api/system/updates", async (_req, res) => {
    const status = await checkForSoftwareUpdates();
    res.json(status);
  });
  const createRoutineSchema = import_zod2.z.object({
    name: import_zod2.z.string().trim().min(2).max(80),
    description: import_zod2.z.string().trim().min(2).max(240),
    triggerPhrases: import_zod2.z.array(import_zod2.z.string().trim().min(2).max(80)).min(1).max(8),
    steps: import_zod2.z.array(
      import_zod2.z.object({
        label: import_zod2.z.string().trim().min(2).max(120),
        toolName: import_zod2.z.string().trim().min(1),
        args: import_zod2.z.record(import_zod2.z.string(), import_zod2.z.unknown()).default({})
      })
    ).min(1).max(6)
  });
  app.get("/api/routines", (_req, res) => {
    const store = readStore();
    res.json(store.routines);
  });
  app.post("/api/routines", (req, res) => {
    const parsed = createRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
      });
      return;
    }
    for (const step of parsed.data.steps) {
      if (step.toolName === "run_routine" || !getToolDefinition(step.toolName)) {
        res.status(400).json({ error: `Tool "${step.toolName}" is not allowed inside a routine.` });
        return;
      }
    }
    const store = readStore();
    const item = {
      id: `routine_${(0, import_node_crypto8.randomUUID)().slice(0, 8)}`,
      name: parsed.data.name,
      description: parsed.data.description,
      triggerPhrases: parsed.data.triggerPhrases.map((p) => p.toLowerCase()),
      steps: parsed.data.steps,
      builtIn: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    store.routines.unshift(item);
    writeStore(store);
    res.status(201).json(item);
  });
  app.delete("/api/routines/:id", (req, res) => {
    const store = readStore();
    const before = store.routines.length;
    store.routines = store.routines.filter((r) => r.id !== req.params.id);
    if (store.routines.length === before) {
      res.status(404).json({ error: "Routine not found." });
      return;
    }
    writeStore(store);
    res.json({ ok: true });
  });
  app.post("/api/routines/:id/run", async (req, res) => {
    const isElectronRuntime = Boolean(req.body?.isElectronRuntime);
    const result = await executeTool({
      toolName: "run_routine",
      rawArgs: { routineNameOrId: req.params.id },
      isElectronRuntime
    });
    res.json(result);
  });
  const saveSessionSchema = import_zod2.z.object({
    title: import_zod2.z.string().trim().min(1).max(120).optional(),
    messages: import_zod2.z.array(import_zod2.z.record(import_zod2.z.string(), import_zod2.z.unknown())).max(100)
  });
  app.get("/api/sessions", (_req, res) => {
    const store = readStore();
    res.json(store.sessions);
  });
  app.put("/api/sessions/:id", (req, res) => {
    const sessionId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    if (!sessionId) {
      res.status(400).json({ error: "Invalid session id." });
      return;
    }
    const parsed = saveSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid session payload." });
      return;
    }
    const store = readStore();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const existing = store.sessions.find((s) => s.id === sessionId);
    const msgs = parsed.data.messages;
    const inferredTitle = parsed.data.title || msgs.find((m) => m.role === "user")?.content?.slice(0, 56) || "JARVIS Session";
    if (existing) {
      existing.title = inferredTitle;
      existing.messages = msgs;
      existing.updatedAt = now;
    } else {
      store.sessions.unshift({
        id: sessionId,
        title: inferredTitle,
        messages: msgs,
        createdAt: now,
        updatedAt: now
      });
      store.sessions = store.sessions.slice(0, 20);
    }
    writeStore(store);
    res.json({ ok: true, id: sessionId, title: inferredTitle, updatedAt: now });
  });
  app.delete("/api/sessions/:id", (req, res) => {
    const store = readStore();
    store.sessions = store.sessions.filter((s) => s.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });
  app.get("/api/workspace/files", (req, res) => {
    const dir = typeof req.query.dir === "string" ? req.query.dir : ".";
    const resolved = resolveSandboxPath(dir);
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }
    if (!import_node_fs17.default.existsSync(resolved.absPath)) {
      res.status(404).json({ error: "Directory not found." });
      return;
    }
    const entries = import_node_fs17.default.readdirSync(resolved.absPath, { withFileTypes: true }).map((entry) => {
      const abs = import_node_path16.default.join(resolved.absPath, entry.name);
      const stat = import_node_fs17.default.statSync(abs);
      const rel = resolved.relPath === "." ? entry.name : `${resolved.relPath}/${entry.name}`;
      return {
        name: entry.name,
        path: rel,
        type: entry.isDirectory() ? "directory" : "file",
        sizeBytes: stat.size,
        extension: entry.isFile() ? import_node_path16.default.extname(entry.name).toLowerCase() : void 0,
        modifiedAt: stat.mtime.toISOString()
      };
    });
    entries.sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    res.json({ currentDir: resolved.relPath, entries });
  });
  app.post("/api/workspace/upload", (req, res) => {
    const { filename, contentBase64, folder = "Downloads" } = req.body;
    if (!filename || !contentBase64) {
      res.status(400).json({ error: "filename and contentBase64 are required." });
      return;
    }
    const safeName = import_node_path16.default.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
    const resolved = resolveSandboxPath(`${folder}/${safeName}`);
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }
    import_node_fs17.default.mkdirSync(import_node_path16.default.dirname(resolved.absPath), { recursive: true });
    const cleaned = contentBase64.includes(",") ? contentBase64.split(",")[1] : contentBase64;
    const buffer = Buffer.from(cleaned, "base64");
    import_node_fs17.default.writeFileSync(resolved.absPath, buffer);
    res.json({ ok: true, path: resolved.relPath, sizeBytes: buffer.length });
  });
  const createProjectSchema = import_zod2.z.object({
    name: import_zod2.z.string().trim().min(1).max(64),
    template: import_zod2.z.enum(["web", "node_ts", "empty"]).default("web")
  });
  const writeProjectFileSchema = import_zod2.z.object({
    path: import_zod2.z.string().trim().min(1).max(200),
    content: import_zod2.z.string()
  });
  const runProjectSchema = import_zod2.z.object({
    mode: import_zod2.z.enum(["run", "syntax_check", "tests"]).default("run"),
    entryFile: import_zod2.z.string().trim().max(200).optional()
  });
  const searchProjectSchema = import_zod2.z.object({
    query: import_zod2.z.string().trim().min(1).max(120),
    caseSensitive: import_zod2.z.boolean().default(false)
  });
  app.get("/api/projects", (_req, res) => {
    res.json({ projects: listProjects() });
  });
  app.post("/api/projects", (req, res) => {
    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Valid project name is required." });
      return;
    }
    const { name, template } = parsed.data;
    const safeName = sanitizeProjectName(name);
    if (!safeName) {
      res.status(400).json({ error: "Project name must contain letters or numbers." });
      return;
    }
    const starterFiles = template === "node_ts" ? [
      {
        path: "index.ts",
        content: `const greeting = "Hello from ${safeName}!";
console.log(greeting);
console.log("Timestamp:", new Date().toISOString());
`
      },
      {
        path: "README.md",
        content: `# ${safeName}

Created in VSmart Code Studio.
`
      }
    ] : template === "empty" ? [
      {
        path: "README.md",
        content: `# ${safeName}

Created in VSmart Code Studio.
`
      }
    ] : [
      {
        path: "index.html",
        content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeName}</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <main class="card">
    <h1>${safeName}</h1>
    <p>Built with VSmart AI Code Studio.</p>
    <button id="actionBtn">Click Me</button>
    <p id="statusText"></p>
  </main>
  <script src="app.js"></script>
</body>
</html>
`
      },
      {
        path: "styles.css",
        content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { min-height: 100vh; display: grid; place-items: center; background: #070d24; color: #f8fafc; font-family: system-ui, sans-serif; }
.card { padding: 2rem; border-radius: 1rem; background: #0f1c47; border: 1px solid rgba(56, 189, 248, 0.45); text-align: center; max-width: 420px; width: 90%; }
h1 { margin-bottom: 0.75rem; color: #38bdf8; }
button { margin-top: 1.25rem; padding: 0.65rem 1.4rem; border: none; border-radius: 999px; background: linear-gradient(90deg, #2563eb, #06b6d4); color: white; font-weight: 600; cursor: pointer; }
#statusText { margin-top: 1rem; color: #7dd3fc; font-size: 0.9rem; }
`
      },
      {
        path: "app.js",
        content: `let count = 0;
document.getElementById('actionBtn')?.addEventListener('click', () => {
  count += 1;
  const el = document.getElementById('statusText');
  if (el) el.textContent = \`Clicked \${count} time\${count === 1 ? '' : 's'}!\`;
});
`
      }
    ];
    const created = scaffoldProjectFiles({ projectName: safeName, files: starterFiles });
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }
    res.status(201).json(created);
  });
  app.delete("/api/projects/:projectName", (req, res) => {
    const deleted = deleteProjectSafely(req.params.projectName);
    if (!deleted.ok) {
      res.status(404).json({ error: deleted.error });
      return;
    }
    res.json(deleted);
  });
  app.get("/api/projects/:projectName/files", (req, res) => {
    const listed = listProjectFiles(req.params.projectName);
    if (!listed.ok) {
      res.status(404).json({ error: listed.error });
      return;
    }
    res.json(listed);
  });
  app.get("/api/projects/:projectName/file", (req, res) => {
    const filePath = typeof req.query.path === "string" ? req.query.path : "";
    const file = readProjectFile(req.params.projectName, filePath);
    if (!file.ok) {
      res.status(404).json({ error: file.error });
      return;
    }
    res.json(file);
  });
  app.put("/api/projects/:projectName/file", (req, res) => {
    const parsed = writeProjectFileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Valid file path and content are required." });
      return;
    }
    createProjectSnapshot(req.params.projectName, `Manual edit: ${parsed.data.path}`);
    const saved = writeProjectFile(req.params.projectName, parsed.data.path, parsed.data.content);
    if (!saved.ok) {
      res.status(400).json({ error: saved.error });
      return;
    }
    res.json(saved);
  });
  app.delete("/api/projects/:projectName/file", (req, res) => {
    const filePath = typeof req.query.path === "string" ? req.query.path : "";
    createProjectSnapshot(req.params.projectName, `Before deleting: ${filePath}`);
    const deleted = deleteProjectFile(req.params.projectName, filePath);
    if (!deleted.ok) {
      res.status(400).json({ error: deleted.error });
      return;
    }
    res.json(deleted);
  });
  const importProjectSchema = import_zod2.z.object({
    projectName: import_zod2.z.string().trim().min(1).max(64),
    files: import_zod2.z.array(
      import_zod2.z.object({
        path: import_zod2.z.string().trim().min(1).max(200),
        content: import_zod2.z.string()
      })
    ).min(1).max(25)
  });
  app.post("/api/projects/import", (req, res) => {
    const parsed = importProjectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Provide projectName and 1 to 25 valid text/code files." });
      return;
    }
    const safeName = sanitizeProjectName(parsed.data.projectName);
    if (!safeName) {
      res.status(400).json({ error: "Invalid project name." });
      return;
    }
    createProjectSnapshot(safeName, "Before project import");
    const imported = scaffoldProjectFiles({ projectName: safeName, files: parsed.data.files });
    if (!imported.ok) {
      res.status(400).json({ error: imported.error });
      return;
    }
    res.status(201).json(imported);
  });
  app.get("/api/projects/:projectName/snapshots", (req, res) => {
    res.json({ snapshots: listProjectSnapshots(req.params.projectName) });
  });
  app.get("/api/projects/:projectName/snapshots/:snapshotId/diff", (req, res) => {
    const diff = diffSnapshotAgainstCurrent(req.params.projectName, req.params.snapshotId);
    if (!diff.ok) {
      res.status(404).json({ error: diff.error });
      return;
    }
    res.json(diff);
  });
  app.post("/api/projects/:projectName/snapshots/:snapshotId/restore", (req, res) => {
    const restored = restoreProjectSnapshot(req.params.projectName, req.params.snapshotId);
    if (!restored.ok) {
      res.status(400).json({ error: restored.error });
      return;
    }
    res.json(restored);
  });
  app.post("/api/projects/:projectName/search", (req, res) => {
    const parsed = searchProjectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Valid search query is required." });
      return;
    }
    const result = searchCodebase({
      projectName: req.params.projectName,
      query: parsed.data.query,
      caseSensitive: parsed.data.caseSensitive
    });
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json(result);
  });
  app.post("/api/projects/:projectName/audit", async (req, res) => {
    const audited = await deepAuditProject(req.params.projectName);
    if (!audited.ok) {
      res.status(404).json({ error: audited.error });
      return;
    }
    res.json(audited.report);
  });
  app.get("/api/projects/:projectName/export", (req, res) => {
    const rawFormat = typeof req.query.format === "string" ? req.query.format.toLowerCase() : "json";
    if (rawFormat === "zip") {
      const zipped = exportProjectZip(req.params.projectName);
      if (!zipped.ok) {
        res.status(404).json({ error: zipped.error });
        return;
      }
      const safeDownloadName2 = zipped.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
      res.setHeader("Content-Type", zipped.mimeType);
      res.setHeader("Content-Disposition", `attachment; filename="${safeDownloadName2}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Length", String(zipped.buffer.length));
      res.send(zipped.buffer);
      return;
    }
    const format = rawFormat === "html" ? "html" : "json";
    const exported = exportProjectBundle(req.params.projectName, format);
    if (!exported.ok) {
      res.status(404).json({ error: exported.error });
      return;
    }
    const safeDownloadName = exported.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    res.setHeader("Content-Type", exported.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${safeDownloadName}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(exported.content);
  });
  app.post("/api/projects/:projectName/run", async (req, res) => {
    const parsed = runProjectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid run options." });
      return;
    }
    const result = await runProjectSafely({
      projectName: req.params.projectName,
      mode: parsed.data.mode,
      entryFile: parsed.data.entryFile
    });
    res.json(result);
  });
  const openProjectEditorSchema = import_zod2.z.object({
    editorId: import_zod2.z.string().trim().min(2).max(64)
  });
  app.post("/api/projects/:projectName/open-editor", async (req, res) => {
    const parsed = openProjectEditorSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: "Valid editorId is required." });
      return;
    }
    const result = await openProjectInDetectedEditor(req.params.projectName, parsed.data.editorId);
    res.status(result.ok ? 200 : 400).json(result);
  });
  const PREVIEW_ERROR_BRIDGE_SCRIPT = `<script>(function(){function send(level,msg,source,line){try{window.parent&&window.parent!==window&&window.parent.postMessage({type:'vsmart_preview_error',level:String(level||'error'),message:String(msg||'').slice(0,500),source:String(source||'').slice(0,160),line:Number(line||0)},'*');}catch(_){}}window.addEventListener('error',function(e){send('error',e.message||'Runtime error',e.filename||'',e.lineno||0);});window.addEventListener('unhandledrejection',function(e){var r=e.reason;send('error',r&&r.message?r.message:String(r||'Unhandled promise rejection'),'',0);});var origErr=console.error;console.error=function(){try{var txt=Array.prototype.slice.call(arguments).map(function(a){return typeof a==='string'?a:(a&&a.message?a.message:JSON.stringify(a));}).join(' ');send('console_error',txt,'console',0);}catch(_){}return origErr.apply(console,arguments);};})();</script>`;
  app.get(["/api/projects/:projectName/preview", "/api/projects/:projectName/preview/*"], (req, res) => {
    const wildcard = req.params["0"] || "index.html";
    const assetPath = wildcard.replace(/^\/+/, "") || "index.html";
    const resolved = resolveProjectFilePath(req.params.projectName, assetPath);
    if (!resolved.ok) {
      res.status(400).send("Invalid preview path.");
      return;
    }
    if (!import_node_fs17.default.existsSync(resolved.absPath) || !import_node_fs17.default.statSync(resolved.absPath).isFile()) {
      res.status(404).send("Preview asset not found.");
      return;
    }
    const mime = getPreviewMimeType(resolved.absPath);
    res.setHeader("Content-Type", mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    if (mime.startsWith("text/html")) {
      const html = import_node_fs17.default.readFileSync(resolved.absPath, "utf8");
      const injected = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${PREVIEW_ERROR_BRIDGE_SCRIPT}</head>`) : `${PREVIEW_ERROR_BRIDGE_SCRIPT}${html}`;
      res.send(injected);
      return;
    }
    res.sendFile(resolved.absPath);
  });
  const activateLicenseSchema = import_zod2.z.object({
    licenseKey: import_zod2.z.string().trim().min(10).max(40),
    email: import_zod2.z.string().trim().email().max(160).optional(),
    machineId: import_zod2.z.string().trim().min(6).max(80).optional(),
    deviceName: import_zod2.z.string().trim().max(120).optional()
  });
  const issueLicenseSchema = import_zod2.z.object({
    customerEmail: import_zod2.z.string().trim().email().max(160),
    customerName: import_zod2.z.string().trim().max(120).optional(),
    plan: import_zod2.z.enum(["standard", "pro", "lifetime"]).default("pro"),
    validDays: import_zod2.z.number().int().min(1).max(3650).nullable().optional()
  });
  function isLicenseAdminAuthorized(req) {
    const configuredKey = process.env.VSMART_LICENSE_ADMIN_KEY?.trim();
    if (configuredKey) {
      const provided = String(req.headers["x-vsmart-admin-key"] ?? "");
      const a = Buffer.from(provided, "utf8");
      const b = Buffer.from(configuredKey, "utf8");
      return a.length === b.length && (0, import_node_crypto8.timingSafeEqual)(a, b);
    }
    return process.env.NODE_ENV !== "production";
  }
  app.get("/api/license/status", async (req, res) => {
    const forceVerify = req.query.verify === "1" || req.query.verify === "true";
    const status = await getCurrentDeviceLicenseStatus({ forceVerify });
    res.json(status);
  });
  app.post("/api/license/activate", async (req, res) => {
    const parsed = activateLicenseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: "\u0915\u0943\u092A\u092F\u093E \u0938\u0939\u0940 Email \u0914\u0930 License Key \u0926\u0930\u094D\u091C \u0915\u0930\u0947\u0902 (\u091C\u0948\u0938\u0947 D94D-E66D-99D8-C74C)\u0964"
      });
      return;
    }
    if (parsed.data.machineId && parsed.data.deviceName && process.env.VSMART_LICENSE_SERVER_MODE === "authority") {
      const result = activateLicenseLocally({
        licenseKey: parsed.data.licenseKey,
        machineId: parsed.data.machineId,
        deviceName: parsed.data.deviceName
      });
      if (!result.ok) {
        const httpStatus = result.code === "DEVICE_LIMIT_REACHED" ? 409 : result.code === "NOT_FOUND" ? 404 : 400;
        res.status(httpStatus).json(result);
        return;
      }
      res.json({
        ok: true,
        token: result.token,
        customerEmail: result.record.customerEmail,
        customerName: result.record.customerName,
        plan: result.record.plan,
        activatedAt: result.record.activatedAt,
        expiresAt: result.record.expiresAt
      });
      return;
    }
    const activated = await activateCurrentDevice(parsed.data.licenseKey, {
      email: parsed.data.email
    });
    if (!activated.ok) {
      res.status(activated.httpStatus).json({
        ok: false,
        code: activated.code,
        error: activated.error
      });
      return;
    }
    res.json({ ok: true, status: activated.status });
  });
  app.post("/api/license/verify", async (_req, res) => {
    const status = await getCurrentDeviceLicenseStatus({ forceVerify: true });
    res.json({ ok: status.activated, status });
  });
  app.post("/api/license/deactivate", async (_req, res) => {
    const result = await deactivateCurrentDevice();
    const status = await getCurrentDeviceLicenseStatus();
    res.json({ ...result, status });
  });
  app.post("/api/license/issue", (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: "Unauthorized license issuance request." });
      return;
    }
    const parsed = issueLicenseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Valid customerEmail is required." });
      return;
    }
    const record = issueLicenseRecord({
      customerEmail: parsed.data.customerEmail,
      customerName: parsed.data.customerName,
      plan: parsed.data.plan,
      validDays: parsed.data.validDays ?? (parsed.data.plan === "lifetime" ? null : 365)
    });
    res.status(201).json({ ok: true, license: record });
  });
  app.get("/api/license/admin/list", (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: "Unauthorized." });
      return;
    }
    const list = listIssuedLicenses().map((r) => ({
      ...r,
      maskedKey: maskLicenseKey(r.licenseKey)
    }));
    res.json({ licenses: list });
  });
  app.post("/api/license/admin/reset-device", (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: "Unauthorized." });
      return;
    }
    const licenseKey = typeof req.body?.licenseKey === "string" ? req.body.licenseKey : "";
    const result = deactivateLicenseLocally({
      licenseKey,
      machineId: "",
      forceAdminReset: true
    });
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });
  app.post("/api/license/admin/revoke", (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: "Unauthorized." });
      return;
    }
    const licenseKey = typeof req.body?.licenseKey === "string" ? req.body.licenseKey : "";
    const ok = revokeLicenseRecord(licenseKey);
    res.status(ok ? 200 : 404).json({ ok });
  });
  const distDir = options.distDir?.trim() ? import_node_path16.default.resolve(options.distDir.trim()) : process.env.VSMART_DIST_DIR?.trim() ? import_node_path16.default.resolve(process.env.VSMART_DIST_DIR.trim()) : import_node_path16.default.resolve(process.cwd(), "dist");
  const isDistFresh = () => {
    const distIndex = import_node_path16.default.join(distDir, "index.html");
    if (!import_node_fs17.default.existsSync(distIndex)) return false;
    const distMtime = import_node_fs17.default.statSync(distIndex).mtimeMs;
    const rootIndex = import_node_path16.default.resolve(process.cwd(), "index.html");
    if (import_node_fs17.default.existsSync(rootIndex) && import_node_fs17.default.statSync(rootIndex).mtimeMs > distMtime) {
      return false;
    }
    const srcDir = import_node_path16.default.resolve(process.cwd(), "src");
    const stack = [srcDir];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!import_node_fs17.default.existsSync(current)) continue;
      for (const entry of import_node_fs17.default.readdirSync(current, { withFileTypes: true })) {
        const full = import_node_path16.default.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (import_node_fs17.default.statSync(full).mtimeMs > distMtime) {
          return false;
        }
      }
    }
    return true;
  };
  const servePrebuiltDist = process.env.NODE_ENV === "production" || process.env.DISABLE_HMR === "true" && isDistFresh();
  if (!servePrebuiltDist) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      import_express.default.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-cache");
          } else if (filePath.includes(`${import_node_path16.default.sep}assets${import_node_path16.default.sep}aistudio${import_node_path16.default.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=86400");
          } else if (filePath.includes(`${import_node_path16.default.sep}assets${import_node_path16.default.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        }
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(import_node_path16.default.join(distDir, "index.html"));
    });
  }
  const preferredPort = options.port ?? (Number(process.env.PORT) || DEFAULT_PORT);
  const host = options.host ?? "0.0.0.0";
  const listenOnPort = (portToTry) => new Promise((resolve, reject) => {
    const srv = app.listen(portToTry, host);
    const onListening = () => {
      srv.off("error", onError);
      resolve(srv);
    };
    const onError = (err) => {
      srv.off("listening", onListening);
      reject(err);
    };
    srv.once("listening", onListening);
    srv.once("error", onError);
  });
  let server;
  try {
    server = await listenOnPort(preferredPort);
  } catch (err) {
    const code = err?.code;
    if (options.allowFallbackPort && code === "EADDRINUSE" && preferredPort !== 0) {
      server = await listenOnPort(0);
    } else {
      throw err;
    }
  }
  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : preferredPort;
  const displayHost = host === "0.0.0.0" ? "localhost" : host;
  const url = `http://${displayHost}:${actualPort}`;
  console.log(`VSmart AI server running on ${url}`);
  return { server, port: actualPort, url };
}
if (process.env.VSMART_EMBEDDED_SERVER !== "1") {
  startServer().catch((err) => {
    console.error("Failed to start VSmart AI server:", err);
    process.exit(1);
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  startServer
});
