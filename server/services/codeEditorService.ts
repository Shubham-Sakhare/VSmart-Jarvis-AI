import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DetectedCodeEditor, DevEnvironmentReport } from '../../shared/types.ts';
import { resolveProjectDir, resolveProjectFilePath } from './projectStudioService.ts';
import {
  discoverInstalledSystemApps,
  findDiscoveredAppById,
} from './systemAppsService.ts';

interface InternalDetectedEditor extends DetectedCodeEditor {
  launchKind: 'builtin' | 'binary' | 'macos_app' | 'windows_shortcut';
  executablePath: string;
  extraArgs?: string[];
}

interface EditorProbeDefinition {
  id: string;
  name: string;
  shortName: string;
  category: DetectedCodeEditor['category'];
  badge: string;
  description: string;
  cliCommands: string[];
  winPaths: string[];
  macApps: string[];
  linuxPaths: string[];
  appNameMatchers: RegExp[];
  extraArgs?: string[];
}

const CACHE_TTL_MS = 10 * 60_000;
let cachedReport: DevEnvironmentReport | null = null;
let cachedAt = 0;
let internalEditorsById = new Map<string, InternalDetectedEditor>();

const BUILTIN_STUDIO_EDITOR: InternalDetectedEditor = {
  id: 'vsmart_code_studio',
  name: 'VSmart AI Code Studio',
  shortName: 'Code Studio',
  category: 'builtin',
  badge: 'Built-in + Live Preview',
  description: 'Instant file tree, AI edits, deep audit, and live browser preview inside VSmart.',
  source: 'builtin',
  recommended: true,
  launchKind: 'builtin',
  executablePath: '',
};

function expandWindowsEnvVars(rawPath: string): string {
  return rawPath.replace(/%([^%]+)%/g, (_m, varName: string) => process.env[varName] ?? '');
}

function buildEditorCatalog(): EditorProbeDefinition[] {
  return [
    {
      id: 'vscode',
      name: 'Visual Studio Code',
      shortName: 'VS Code',
      category: 'code_editor',
      badge: 'Installed on PC',
      description: 'Open project folder directly in Microsoft VS Code with full extensions.',
      cliCommands: ['code', 'code-insiders'],
      winPaths: [
        '%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe',
        '%ProgramFiles%\\Microsoft VS Code\\Code.exe',
        '%ProgramFiles(x86)%\\Microsoft VS Code\\Code.exe',
        '%LOCALAPPDATA%\\Programs\\Microsoft VS Code Insiders\\Code - Insiders.exe',
      ],
      macApps: ['/Applications/Visual Studio Code.app', '~/Applications/Visual Studio Code.app'],
      linuxPaths: ['/usr/bin/code', '/usr/share/code/bin/code', '/snap/bin/code'],
      appNameMatchers: [/^visual studio code/i, /^vs code/i],
    },
    {
      id: 'cursor',
      name: 'Cursor AI Editor',
      shortName: 'Cursor',
      category: 'ai_ide',
      badge: 'AI Code Editor',
      description: 'Open project folder directly in Cursor AI IDE on this PC.',
      cliCommands: ['cursor'],
      winPaths: [
        '%LOCALAPPDATA%\\Programs\\cursor\\Cursor.exe',
        '%LOCALAPPDATA%\\Cursor\\Cursor.exe',
        '%ProgramFiles%\\Cursor\\Cursor.exe',
      ],
      macApps: ['/Applications/Cursor.app', '~/Applications/Cursor.app'],
      linuxPaths: ['/usr/bin/cursor', '/usr/local/bin/cursor', '/opt/Cursor/cursor'],
      appNameMatchers: [/^cursor\b/i],
    },
    {
      id: 'windsurf',
      name: 'Windsurf AI IDE',
      shortName: 'Windsurf',
      category: 'ai_ide',
      badge: 'AI Code Editor',
      description: 'Open project folder in Windsurf AI code editor.',
      cliCommands: ['windsurf'],
      winPaths: [
        '%LOCALAPPDATA%\\Programs\\Windsurf\\Windsurf.exe',
        '%ProgramFiles%\\Windsurf\\Windsurf.exe',
      ],
      macApps: ['/Applications/Windsurf.app', '~/Applications/Windsurf.app'],
      linuxPaths: ['/usr/bin/windsurf', '/usr/local/bin/windsurf'],
      appNameMatchers: [/^windsurf\b/i],
    },
    {
      id: 'antigravity',
      name: 'Antigravity IDE',
      shortName: 'Antigravity',
      category: 'ai_ide',
      badge: 'AI Code Editor',
      description: 'Open project folder in Antigravity IDE installed on this PC.',
      cliCommands: ['antigravity', 'agy'],
      winPaths: [
        '%LOCALAPPDATA%\\Programs\\Antigravity\\Antigravity.exe',
        '%ProgramFiles%\\Antigravity\\Antigravity.exe',
      ],
      macApps: ['/Applications/Antigravity.app', '~/Applications/Antigravity.app'],
      linuxPaths: ['/usr/bin/antigravity', '/usr/local/bin/antigravity'],
      appNameMatchers: [/^antigravity\b/i],
    },
    {
      id: 'trae',
      name: 'Trae AI IDE',
      shortName: 'Trae',
      category: 'ai_ide',
      badge: 'AI Code Editor',
      description: 'Open project folder in Trae AI code editor.',
      cliCommands: ['trae'],
      winPaths: ['%LOCALAPPDATA%\\Programs\\Trae\\Trae.exe', '%ProgramFiles%\\Trae\\Trae.exe'],
      macApps: ['/Applications/Trae.app', '~/Applications/Trae.app'],
      linuxPaths: ['/usr/bin/trae', '/usr/local/bin/trae'],
      appNameMatchers: [/^trae\b/i],
    },
    {
      id: 'webstorm',
      name: 'JetBrains WebStorm',
      shortName: 'WebStorm',
      category: 'full_ide',
      badge: 'JetBrains IDE',
      description: 'Open web project directly in JetBrains WebStorm.',
      cliCommands: ['webstorm', 'wstorm'],
      winPaths: ['%ProgramFiles%\\JetBrains\\WebStorm\\bin\\webstorm64.exe'],
      macApps: ['/Applications/WebStorm.app', '~/Applications/WebStorm.app'],
      linuxPaths: ['/usr/bin/webstorm', '/snap/bin/webstorm'],
      appNameMatchers: [/webstorm/i],
    },
    {
      id: 'intellij',
      name: 'IntelliJ IDEA',
      shortName: 'IntelliJ',
      category: 'full_ide',
      badge: 'JetBrains IDE',
      description: 'Open project directly in IntelliJ IDEA.',
      cliCommands: ['idea', 'intellij-idea-community', 'intellij-idea-ultimate'],
      winPaths: [
        '%ProgramFiles%\\JetBrains\\IntelliJ IDEA Community Edition\\bin\\idea64.exe',
        '%ProgramFiles%\\JetBrains\\IntelliJ IDEA\\bin\\idea64.exe',
      ],
      macApps: ['/Applications/IntelliJ IDEA.app', '/Applications/IntelliJ IDEA CE.app'],
      linuxPaths: ['/usr/bin/idea', '/snap/bin/intellij-idea-community', '/snap/bin/intellij-idea-ultimate'],
      appNameMatchers: [/intellij idea/i],
    },
    {
      id: 'pycharm',
      name: 'JetBrains PyCharm',
      shortName: 'PyCharm',
      category: 'full_ide',
      badge: 'JetBrains IDE',
      description: 'Open Python or web project in PyCharm.',
      cliCommands: ['pycharm', 'charm'],
      winPaths: [
        '%ProgramFiles%\\JetBrains\\PyCharm Community Edition\\bin\\pycharm64.exe',
        '%ProgramFiles%\\JetBrains\\PyCharm\\bin\\pycharm64.exe',
      ],
      macApps: ['/Applications/PyCharm.app', '/Applications/PyCharm CE.app'],
      linuxPaths: ['/usr/bin/pycharm', '/snap/bin/pycharm-community', '/snap/bin/pycharm-professional'],
      appNameMatchers: [/pycharm/i],
    },
    {
      id: 'android_studio',
      name: 'Android Studio',
      shortName: 'Android Studio',
      category: 'full_ide',
      badge: 'Mobile IDE',
      description: 'Open project in Android Studio.',
      cliCommands: ['studio'],
      winPaths: ['%ProgramFiles%\\Android\\Android Studio\\bin\\studio64.exe'],
      macApps: ['/Applications/Android Studio.app'],
      linuxPaths: ['/usr/bin/android-studio', '/snap/bin/android-studio', '/opt/android-studio/bin/studio.sh'],
      appNameMatchers: [/android studio/i],
    },
    {
      id: 'sublime',
      name: 'Sublime Text',
      shortName: 'Sublime',
      category: 'code_editor',
      badge: 'Fast Editor',
      description: 'Open project folder in Sublime Text.',
      cliCommands: ['subl', 'sublime_text'],
      winPaths: [
        '%ProgramFiles%\\Sublime Text\\subl.exe',
        '%ProgramFiles%\\Sublime Text\\sublime_text.exe',
        '%ProgramFiles%\\Sublime Text 3\\subl.exe',
      ],
      macApps: ['/Applications/Sublime Text.app'],
      linuxPaths: ['/usr/bin/subl', '/opt/sublime_text/sublime_text'],
      appNameMatchers: [/sublime text/i],
    },
    {
      id: 'notepadpp',
      name: 'Notepad++',
      shortName: 'Notepad++',
      category: 'code_editor',
      badge: 'Lightweight',
      description: 'Open project files in Notepad++.',
      cliCommands: ['notepad++'],
      winPaths: ['%ProgramFiles%\\Notepad++\\notepad++.exe', '%ProgramFiles(x86)%\\Notepad++\\notepad++.exe'],
      macApps: [],
      linuxPaths: [],
      appNameMatchers: [/notepad\+\+/i],
    },
    {
      id: 'zed',
      name: 'Zed Editor',
      shortName: 'Zed',
      category: 'code_editor',
      badge: 'Ultra-Fast',
      description: 'Open project folder in Zed code editor.',
      cliCommands: ['zed'],
      winPaths: ['%LOCALAPPDATA%\\Programs\\Zed\\Zed.exe'],
      macApps: ['/Applications/Zed.app', '~/Applications/Zed.app'],
      linuxPaths: ['/usr/bin/zed', '/usr/local/bin/zed'],
      appNameMatchers: [/^zed\b/i],
    },
    {
      id: 'neovim',
      name: 'Neovim',
      shortName: 'Neovim',
      category: 'terminal_editor',
      badge: 'Terminal Editor',
      description: 'Open project in Neovim.',
      cliCommands: ['nvim'],
      winPaths: [],
      macApps: [],
      linuxPaths: ['/usr/bin/nvim', '/usr/local/bin/nvim'],
      appNameMatchers: [/^neovim\b/i],
    },
  ];
}

function findExecutableOnPath(cmd: string): string | null {
  const pathEnv = process.env.PATH || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts =
    process.platform === 'win32'
      ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean)
      : [''];

  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, process.platform === 'win32' ? `${cmd}${ext}` : cmd);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch {
        // Ignore unreadable PATH segments
      }
    }
  }
  return null;
}

function expandHome(raw: string): string {
  if (raw.startsWith('~/')) {
    return path.join(os.homedir(), raw.slice(2));
  }
  return raw;
}

function probeRuntimeVersion(cmd: string, args: string[], label: string): { name: string; version: string } | null {
  const bin = findExecutableOnPath(cmd);
  if (!bin) return null;
  try {
    const out = execFileSync(bin, args, {
      encoding: 'utf8',
      timeout: 1500,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const firstLine = out.split(/\r?\n/)[0]?.trim() || 'Installed';
    return { name: label, version: firstLine.slice(0, 48) };
  } catch {
    return { name: label, version: 'Installed' };
  }
}

function detectInstalledBrowsers(installedAppNames: string[]): string[] {
  const found = new Set<string>();
  const checks: Array<{ name: string; cmds: string[]; winPaths: string[]; macApps: string[]; pattern: RegExp }> = [
    {
      name: 'Google Chrome',
      cmds: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'],
      winPaths: [
        '%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe',
        '%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe',
        '%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe',
      ],
      macApps: ['/Applications/Google Chrome.app'],
      pattern: /google chrome|chromium/i,
    },
    {
      name: 'Microsoft Edge',
      cmds: ['microsoft-edge', 'microsoft-edge-stable'],
      winPaths: [
        '%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe',
        '%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe',
      ],
      macApps: ['/Applications/Microsoft Edge.app'],
      pattern: /microsoft edge/i,
    },
    {
      name: 'Brave Browser',
      cmds: ['brave-browser', 'brave'],
      winPaths: [
        '%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
        '%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      ],
      macApps: ['/Applications/Brave Browser.app'],
      pattern: /\bbrave\b/i,
    },
    {
      name: 'Mozilla Firefox',
      cmds: ['firefox'],
      winPaths: [
        '%ProgramFiles%\\Mozilla Firefox\\firefox.exe',
        '%ProgramFiles(x86)%\\Mozilla Firefox\\firefox.exe',
      ],
      macApps: ['/Applications/Firefox.app'],
      pattern: /firefox/i,
    },
    {
      name: 'Safari',
      cmds: [],
      winPaths: [],
      macApps: ['/Applications/Safari.app'],
      pattern: /\bsafari\b/i,
    },
  ];

  for (const b of checks) {
    if (installedAppNames.some((n) => b.pattern.test(n))) {
      found.add(b.name);
      continue;
    }
    if (process.platform === 'win32') {
      if (b.winPaths.some((p) => fs.existsSync(expandWindowsEnvVars(p)))) {
        found.add(b.name);
        continue;
      }
    } else if (process.platform === 'darwin') {
      if (b.macApps.some((p) => fs.existsSync(expandHome(p)))) {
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

function getOsLabel(): string {
  if (process.platform === 'win32') return 'Windows';
  if (process.platform === 'darwin') return 'macOS';
  if (process.platform === 'linux') return 'Linux';
  return process.platform;
}

function toPublicEditor(editor: InternalDetectedEditor): DetectedCodeEditor {
  return {
    id: editor.id,
    name: editor.name,
    shortName: editor.shortName,
    category: editor.category,
    badge: editor.badge,
    description: editor.description,
    source: editor.source,
    recommended: editor.recommended,
  };
}

/**
 * Scans the host machine for installed code editors/IDEs, dev runtimes, and browsers.
 * Never exposes internal executable paths to the browser client.
 */
export function analyzeDevEnvironment(forceRefresh = false): DevEnvironmentReport {
  if (!forceRefresh && cachedReport && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedReport;
  }

  const nextInternalMap = new Map<string, InternalDetectedEditor>();
  nextInternalMap.set(BUILTIN_STUDIO_EDITOR.id, BUILTIN_STUDIO_EDITOR);

  const installedApps = discoverInstalledSystemApps(forceRefresh).apps;
  const installedAppNames = installedApps.map((a) => a.name);
  const catalog = buildEditorCatalog();

  for (const def of catalog) {
    let detected: InternalDetectedEditor | null = null;

    // 1. OS-specific standard installation paths (prefer real native .exe / .app)
    if (process.platform === 'win32') {
      for (const rawPath of def.winPaths) {
        const expanded = expandWindowsEnvVars(rawPath);
        if (expanded && !expanded.includes('%') && fs.existsSync(expanded)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: 'known_location',
            launchKind: 'binary',
            executablePath: expanded,
            extraArgs: def.extraArgs,
          };
          break;
        }
      }
    } else if (process.platform === 'darwin') {
      for (const rawApp of def.macApps) {
        const expanded = expandHome(rawApp);
        if (fs.existsSync(expanded)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: 'known_location',
            launchKind: 'macos_app',
            executablePath: expanded,
            extraArgs: def.extraArgs,
          };
          break;
        }
      }
    } else {
      for (const p of def.linuxPaths) {
        if (fs.existsSync(p)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: 'known_location',
            launchKind: 'binary',
            executablePath: p,
            extraArgs: def.extraArgs,
          };
          break;
        }
      }
    }

    // 2. CLI command on PATH (code, cursor, windsurf, subl, nvim, etc.)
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
            source: 'path',
            launchKind: 'binary',
            executablePath: bin,
            extraArgs: def.extraArgs,
          };
          break;
        }
      }
    }

    // 3. Cross-check against discovered OS Start Menu / Applications apps
    if (!detected && def.appNameMatchers.length > 0) {
      const matchedApp = installedApps.find((a) => def.appNameMatchers.some((re) => re.test(a.name)));
      const internalApp = matchedApp ? findDiscoveredAppById(matchedApp.id) : undefined;
      if (internalApp) {
        detected = {
          id: def.id,
          name: def.name,
          shortName: def.shortName,
          category: def.category,
          badge: def.badge,
          description: def.description,
          source: 'installed_app',
          launchKind:
            internalApp.launchKind === 'macos_app'
              ? 'macos_app'
              : internalApp.launchKind === 'windows_shortcut'
                ? 'windows_shortcut'
                : 'binary',
          executablePath: internalApp.launchTarget,
          extraArgs: def.extraArgs,
        };
      }
    }

    if (detected) {
      nextInternalMap.set(detected.id, detected);
    }
  }

  // Detect dev runtimes safely
  const runtimes: Array<{ name: string; version: string }> = [
    { name: 'Node.js', version: process.version },
  ];
  const gitRt = probeRuntimeVersion('git', ['--version'], 'Git');
  if (gitRt) runtimes.push(gitRt);
  const pyRt =
    probeRuntimeVersion('python3', ['--version'], 'Python') ??
    probeRuntimeVersion('python', ['--version'], 'Python');
  if (pyRt) runtimes.push(pyRt);

  const browsers = detectInstalledBrowsers(installedAppNames);
  const editors = Array.from(nextInternalMap.values()).map(toPublicEditor);

  internalEditorsById = nextInternalMap;
  cachedReport = {
    platform: process.platform,
    osLabel: getOsLabel(),
    hostname: os.hostname(),
    arch: os.arch(),
    totalRamGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    cpuCores: os.cpus().length,
    runtimes,
    browsers,
    editors,
    scannedAt: new Date().toISOString(),
  };
  cachedAt = Date.now();
  return cachedReport;
}

export function getInternalEditorById(editorId: string): InternalDetectedEditor | undefined {
  if (internalEditorsById.size === 0) {
    analyzeDevEnvironment(false);
  }
  return internalEditorsById.get(editorId);
}

export interface OpenInEditorResult {
  ok: boolean;
  mode: 'builtin' | 'external' | 'error';
  editorId: string;
  editorName?: string;
  projectName?: string;
  projectRelDir?: string;
  message: string;
}

/**
 * Safely opens a sandboxed project folder in a server-validated detected code editor.
 * Rejects unknown editor IDs and out-of-sandbox project names. Zero shell interpolation.
 */
export async function openProjectInDetectedEditor(
  projectName: string,
  editorId: string
): Promise<OpenInEditorResult> {
  const cleanEditorId = editorId.trim();
  const resolvedProject = resolveProjectDir(projectName);
  if (!resolvedProject.ok) {
    return {
      ok: false,
      mode: 'error',
      editorId: cleanEditorId,
      message: resolvedProject.error,
    };
  }

  if (!fs.existsSync(resolvedProject.absDir)) {
    return {
      ok: false,
      mode: 'error',
      editorId: cleanEditorId,
      projectName: resolvedProject.projectName,
      message: `Project "${resolvedProject.projectName}" workspace में नहीं मिला।`,
    };
  }

  if (cleanEditorId === BUILTIN_STUDIO_EDITOR.id) {
    return {
      ok: true,
      mode: 'builtin',
      editorId: BUILTIN_STUDIO_EDITOR.id,
      editorName: BUILTIN_STUDIO_EDITOR.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `Project "${resolvedProject.projectName}" VSmart AI Code Studio में खुल रहा है।`,
    };
  }

  const editor = getInternalEditorById(cleanEditorId);
  if (!editor) {
    return {
      ok: false,
      mode: 'error',
      editorId: cleanEditorId,
      projectName: resolvedProject.projectName,
      message: `Editor "${cleanEditorId}" इस सिस्टम पर detected नहीं है।`,
    };
  }

  // Headless cloud container guard (when not running on local desktop GUI)
  if (
    process.platform === 'linux' &&
    !process.env.DISPLAY &&
    !process.env.WAYLAND_DISPLAY &&
    editor.category !== 'terminal_editor'
  ) {
    return {
      ok: false,
      mode: 'error',
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `${editor.name} को GUI desktop (Windows/macOS .exe app) चाहिए। Web mode में VSmart AI Code Studio या Browser Preview इस्तेमाल करें।`,
    };
  }

  try {
    if (editor.launchKind === 'macos_app') {
      const child = spawn('open', ['-a', editor.executablePath, resolvedProject.absDir], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } else if (
      process.platform === 'win32' &&
      /\.(cmd|bat)$/i.test(editor.executablePath)
    ) {
      // Safe Windows .cmd launch via explicit argv array (never concatenated string)
      const child = spawn(
        'cmd.exe',
        ['/c', editor.executablePath, ...(editor.extraArgs ?? []), resolvedProject.absDir],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        }
      );
      child.unref();
    } else {
      const child = spawn(
        editor.executablePath,
        [...(editor.extraArgs ?? []), resolvedProject.absDir],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        }
      );
      child.unref();
    }

    return {
      ok: true,
      mode: 'external',
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `जी बॉस, "${resolvedProject.projectName}" प्रोजेक्ट को ${editor.name} में खोल दिया है।`,
    };
  } catch (err) {
    return {
      ok: false,
      mode: 'error',
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      message: `${editor.name} launch नहीं हो सका: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}

export interface OpenFileInEditorResult extends OpenInEditorResult {
  filePath?: string;
  contentPreview?: string;
  lineCount?: number;
}

/**
 * Safely opens a specific file inside Projects/<projectName> in the user's chosen code editor.
 * Uses --goto for VS Code / Cursor / Windsurf / Antigravity / Trae so the exact file tab opens visually.
 */
export async function openFileInDetectedEditor(
  projectName: string,
  relativeFilePath: string,
  editorId: string
): Promise<OpenFileInEditorResult> {
  const cleanEditorId = editorId.trim() || BUILTIN_STUDIO_EDITOR.id;
  const resolved = resolveProjectFilePath(projectName, relativeFilePath);
  if (!resolved.ok) {
    return {
      ok: false,
      mode: 'error',
      editorId: cleanEditorId,
      message: resolved.error,
    };
  }

  if (!fs.existsSync(resolved.absPath)) {
    return {
      ok: false,
      mode: 'error',
      editorId: cleanEditorId,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `File "${resolved.relInProject}" project "${resolved.projectName}" में नहीं मिली।`,
    };
  }

  let contentPreview: string | undefined;
  let lineCount: number | undefined;
  try {
    const stat = fs.statSync(resolved.absPath);
    if (stat.isFile() && stat.size <= 150_000) {
      const raw = fs.readFileSync(resolved.absPath, 'utf8');
      contentPreview = raw.slice(0, 12_000);
      lineCount = raw.split(/\r?\n/).length;
    }
  } catch {
    // Ignore preview read errors
  }

  if (cleanEditorId === BUILTIN_STUDIO_EDITOR.id) {
    return {
      ok: true,
      mode: 'builtin',
      editorId: BUILTIN_STUDIO_EDITOR.id,
      editorName: BUILTIN_STUDIO_EDITOR.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `File "${resolved.relInProject}" VSmart AI Code Studio में खुल रही है।`,
    };
  }

  const isHeadlessLinux =
    process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  const editor = getInternalEditorById(cleanEditorId);
  if (!editor) {
    if (isHeadlessLinux && /^(vscode|vscode_insiders|cursor|windsurf|antigravity|trae|vscodium|android_studio|sublime|pycharm|intellij|webstorm)$/i.test(cleanEditorId)) {
      return {
        ok: false,
        mode: 'error',
        editorId: cleanEditorId,
        editorName: cleanEditorId === 'vscode' ? 'VS Code' : cleanEditorId,
        projectName: resolved.projectName,
        projectRelDir: `Projects/${resolved.projectName}`,
        filePath: resolved.relInProject,
        contentPreview,
        lineCount,
        message: `${cleanEditorId === 'vscode' ? 'VS Code' : cleanEditorId} आपके PC पर desktop window में केवल VSmart Electron Desktop app से खुलेगा। Web mode में मैं खुद का built-in editor जबरदस्ती नहीं खोलूँगा।`,
      };
    }
    return {
      ok: false,
      mode: 'error',
      editorId: cleanEditorId,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `Editor "${cleanEditorId}" इस सिस्टम पर detected नहीं है।`,
    };
  }

  // Headless cloud container guard: NEVER hijack an external PC editor into VSmart's built-in Code Studio
  if (
    process.platform === 'linux' &&
    !process.env.DISPLAY &&
    !process.env.WAYLAND_DISPLAY &&
    editor.category !== 'terminal_editor'
  ) {
    return {
      ok: false,
      mode: 'error',
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `${editor.name} आपके PC पर desktop window में केवल VSmart Electron Desktop app से खुलेगा। Web mode में मैं खुद का built-in editor जबरदस्ती नहीं खोलूँगा।`,
    };
  }

  const supportsGoto = /^(vscode|vscode_insiders|cursor|windsurf|antigravity|trae|vscodium)$/i.test(
    editor.id
  );
  const targetArgs = supportsGoto ? ['--goto', resolved.absPath] : [resolved.absPath];

  try {
    if (editor.launchKind === 'macos_app') {
      const child = spawn('open', ['-a', editor.executablePath, resolved.absPath], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } else if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(editor.executablePath)) {
      const child = spawn(
        'cmd.exe',
        ['/c', editor.executablePath, ...(editor.extraArgs ?? []), ...targetArgs],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        }
      );
      child.unref();
    } else {
      const child = spawn(
        editor.executablePath,
        [...(editor.extraArgs ?? []), ...targetArgs],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        }
      );
      child.unref();
    }

    return {
      ok: true,
      mode: 'external',
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `"${resolved.relInProject}" को ${editor.name} में लाइव खोल दिया है।`,
    };
  } catch (err) {
    return {
      ok: false,
      mode: 'error',
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `${editor.name} में file खोलने में error: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}

const MAX_VISUAL_STREAM_CHARS = 2500;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Progressively writes a file so an open desktop editor (e.g. VS Code) visually displays
 * the code appearing line-by-line right in front of the user.
 * Falls back cleanly to an immediate atomic write on headless Linux or for large files.
 */
export async function streamWriteFileVisibly(
  projectName: string,
  relativeFilePath: string,
  content: string,
  editorId: string
): Promise<OpenFileInEditorResult> {
  const cleanEditorId = editorId.trim() || BUILTIN_STUDIO_EDITOR.id;
  const resolved = resolveProjectFilePath(projectName, relativeFilePath);
  if (!resolved.ok) {
    return {
      ok: false,
      mode: 'error',
      editorId: cleanEditorId,
      message: resolved.error,
    };
  }

  const normalizedContent = String(content ?? '');
  fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });

  const isHeadlessLinux =
    process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  const shouldAnimate =
    !isHeadlessLinux &&
    cleanEditorId !== BUILTIN_STUDIO_EDITOR.id &&
    normalizedContent.length > 0 &&
    normalizedContent.length <= MAX_VISUAL_STREAM_CHARS;

  if (!shouldAnimate) {
    fs.writeFileSync(resolved.absPath, normalizedContent, 'utf8');
    return openFileInDetectedEditor(projectName, relativeFilePath, cleanEditorId);
  }

  // Open the empty file tab in the real desktop editor first so the user sees it live
  fs.writeFileSync(resolved.absPath, '', 'utf8');
  const opened = await openFileInDetectedEditor(projectName, relativeFilePath, cleanEditorId);
  if (!opened.ok) {
    fs.writeFileSync(resolved.absPath, normalizedContent, 'utf8');
    return opened;
  }

  // Brief pause so VS Code finishes switching tabs before lines stream in
  await sleepMs(260);

  const lines = normalizedContent.split('\n');
  const targetDurationMs = 1800;
  const totalLines = Math.max(1, lines.length);
  const linesPerChunk = totalLines > 40 ? Math.ceil(totalLines / 35) : 1;
  const chunkCount = Math.ceil(totalLines / linesPerChunk);
  const chunkDelayMs = Math.min(70, Math.max(24, Math.floor(targetDurationMs / chunkCount)));

  try {
    let written = '';
    for (let i = 0; i < totalLines; i += linesPerChunk) {
      const slice = lines.slice(i, i + linesPerChunk).join('\n');
      const isLast = i + linesPerChunk >= totalLines;
      written += isLast ? slice : `${slice}\n`;
      fs.writeFileSync(resolved.absPath, written, 'utf8');
      if (!isLast) {
        await sleepMs(chunkDelayMs);
      }
    }
  } finally {
    // Guarantee exact final content on disk regardless of any transient timing hiccup
    fs.writeFileSync(resolved.absPath, normalizedContent, 'utf8');
  }

  return {
    ...opened,
    contentPreview: normalizedContent.slice(0, 12_000),
    lineCount: totalLines,
    message: `"${resolved.relInProject}" को ${opened.editorName || cleanEditorId} में लाइव लिख दिया है।`,
  };
}

export function getDetectedEditorsPromptSummary(): string {
  const report = analyzeDevEnvironment(false);
  const editorNames = report.editors.map((e) => e.name).join(', ');
  const runtimeNames = report.runtimes.map((r) => `${r.name} (${r.version})`).join(', ');
  const browserNames = report.browsers.length > 0 ? report.browsers.join(', ') : 'Default system browser';
  return `Detected PC Environment (${report.osLabel}, ${report.totalRamGb}GB RAM): Code Editors=[${editorNames}]; Runtimes=[${runtimeNames}]; Browsers=[${browserNames}].`;
}
