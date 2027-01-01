import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type SystemAppCategory = 'System' | 'Browsers' | 'Dev & Tools' | 'Productivity' | 'Media' | 'Apps';

export interface DiscoveredSystemApp {
  id: string;
  name: string;
  category: SystemAppCategory;
  platform: NodeJS.Platform;
  source: string;
  /** Internal launch target (never trusted from client input; always looked up by id) */
  launchTarget: string;
  launchArgs?: string[];
  launchKind: 'windows_shortcut' | 'windows_exe' | 'windows_uri' | 'windows_uwp' | 'macos_app' | 'linux_bin';
}

export interface PublicSystemApp {
  id: string;
  name: string;
  category: SystemAppCategory;
  platform: NodeJS.Platform;
  source: string;
}

const CACHE_TTL_MS = 10 * 60_000;
let cachedApps: DiscoveredSystemApp[] = [];
let cacheExpiresAt = 0;
let cachedWindowsStartApps: Array<{ name: string; appId: string }> = [];
let windowsStartAppsLastFetchedAt = 0;
let pendingWindowsStartAppsPromise: Promise<void> | null = null;

function makeAppId(prefix: string, name: string, target: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  let hash = 0;
  for (let i = 0; i < target.length; i++) {
    hash = (hash * 31 + target.charCodeAt(i)) >>> 0;
  }
  return `${prefix}_${slug || 'app'}_${hash.toString(36)}`;
}

function classifyAppCategory(name: string, hint = ''): SystemAppCategory {
  const text = `${name} ${hint}`.toLowerCase();
  if (/(chrome|edge|firefox|brave|opera|safari|browser|chromium)/i.test(text)) return 'Browsers';
  if (/(code|studio|git|terminal|powershell|cmd|bash|node|python|docker|postman|intellij|pycharm|android|cursor|sublime|vim)/i.test(text)) {
    return 'Dev & Tools';
  }
  if (/(word|excel|powerpoint|outlook|notion|obsidian|slack|teams|zoom|whatsapp|telegram|discord|notepad|calc|calendar|mail|office|libreoffice)/i.test(text)) {
    return 'Productivity';
  }
  if (/(spotify|vlc|music|video|media|paint|photoshop|gimp|blender|obs|camera|photos|audacity|steam)/i.test(text)) {
    return 'Media';
  }
  if (/(settings|explorer|finder|task manager|control panel|snipping|system|monitor|utility|files)/i.test(text)) {
    return 'System';
  }
  return 'Apps';
}

function walkShortcuts(dir: string, depth: number, results: Array<{ name: string; fullPath: string }>): void {
  if (depth < 0 || results.length >= 400) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (results.length >= 400) break;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkShortcuts(fullPath, depth - 1, results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.lnk')) {
      const base = entry.name.replace(/\.lnk$/i, '').trim();
      if (
        base &&
        !/(uninstall|remove|readme|help|manual|website|documentation|release notes|license|update\s*check)/i.test(base)
      ) {
        results.push({ name: base, fullPath });
      }
    }
  }
}

function walkWindowsUserPrograms(
  dir: string,
  depth: number,
  results: Array<{ name: string; fullPath: string }>
): void {
  if (depth < 0 || results.length >= 120) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (results.length >= 120) break;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (/^(locales|resources|swiftshader|bin|lib|swift|__pycache__|\.)/i.test(entry.name)) continue;
      walkWindowsUserPrograms(fullPath, depth - 1, results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.exe')) {
      const base = entry.name.replace(/\.exe$/i, '').trim();
      if (
        base &&
        !/(unins|setup|install|update|crashpad|reporter|helper|elevat|squirrel|vcredist|pythonw|pip|node|esbuild)/i.test(
          base
        )
      ) {
        results.push({ name: base, fullPath });
      }
    }
  }
}

function refreshWindowsStartAppsInBackground(force = false): void {
  if (process.platform !== 'win32') return;
  if (pendingWindowsStartAppsPromise) return;
  if (
    !force &&
    cachedWindowsStartApps.length > 0 &&
    Date.now() - windowsStartAppsLastFetchedAt < CACHE_TTL_MS
  ) {
    return;
  }

  pendingWindowsStartAppsPromise = (async () => {
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          'Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress',
        ],
        {
          encoding: 'utf8',
          timeout: 5000,
          windowsHide: true,
          maxBuffer: 2 * 1024 * 1024,
        }
      );
      if (!stdout?.trim()) return;
      const parsed = JSON.parse(stdout.trim()) as
        | Array<{ Name?: string; AppID?: string }>
        | { Name?: string; AppID?: string };
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const results: Array<{ name: string; appId: string }> = [];
      for (const item of list) {
        const name = typeof item?.Name === 'string' ? item.Name.trim() : '';
        const appId = typeof item?.AppID === 'string' ? item.AppID.trim() : '';
        if (!name || !appId) continue;
        if (/(uninstall|readme|release notes|documentation|website|manual|help)/i.test(name)) continue;
        results.push({ name, appId });
      }
      if (results.length > 0) {
        cachedWindowsStartApps = results;
        windowsStartAppsLastFetchedAt = Date.now();
        // Rebuild merged cache cleanly so UWP/Store apps appear without blocking any request
        cachedApps = discoverWindowsApps();
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
      }
    } catch {
      // Non-fatal on restricted Windows systems
    } finally {
      pendingWindowsStartAppsPromise = null;
    }
  })();
}

function discoverWindowsStartAppsViaPowerShell(): Array<{ name: string; appId: string }> {
  refreshWindowsStartAppsInBackground(false);
  return cachedWindowsStartApps;
}

function discoverWindowsApps(): DiscoveredSystemApp[] {
  const found: DiscoveredSystemApp[] = [];
  const seenNames = new Set<string>();

  const addApp = (app: Omit<DiscoveredSystemApp, 'id'>) => {
    const key = app.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    found.push({
      ...app,
      id: makeAppId('win', app.name, app.launchTarget),
    });
  };

  // 1. Scan Windows Start Menu (System + User installed programs)
  const startMenuDirs = [
    path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    process.env.APPDATA
      ? path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs')
      : '',
  ].filter(Boolean);

  const shortcuts: Array<{ name: string; fullPath: string }> = [];
  for (const dir of startMenuDirs) {
    if (fs.existsSync(dir)) {
      walkShortcuts(dir, 4, shortcuts);
    }
  }
  for (const sc of shortcuts) {
    addApp({
      name: sc.name,
      category: classifyAppCategory(sc.name),
      platform: 'win32',
      source: 'Start Menu',
      launchTarget: sc.fullPath,
      launchKind: 'windows_shortcut',
    });
  }

  // 2. Scan Desktop shortcuts (.lnk) on the user's PC
  const desktopDirs = [
    path.join(os.homedir(), 'Desktop'),
    process.env.OneDrive ? path.join(process.env.OneDrive, 'Desktop') : '',
    process.env.PUBLIC ? path.join(process.env.PUBLIC, 'Desktop') : '',
  ].filter(Boolean);

  const desktopShortcuts: Array<{ name: string; fullPath: string }> = [];
  for (const dir of desktopDirs) {
    if (fs.existsSync(dir)) {
      walkShortcuts(dir, 0, desktopShortcuts);
    }
  }
  for (const sc of desktopShortcuts) {
    addApp({
      name: sc.name,
      category: classifyAppCategory(sc.name),
      platform: 'win32',
      source: 'Desktop',
      launchTarget: sc.fullPath,
      launchKind: 'windows_shortcut',
    });
  }

  // 3. Scan Windows 10/11 Get-StartApps (includes Microsoft Store / UWP & all Start Apps)
  const startApps = discoverWindowsStartAppsViaPowerShell();
  for (const item of startApps) {
    addApp({
      name: item.name,
      category: classifyAppCategory(item.name),
      platform: 'win32',
      source: 'Installed App',
      launchTarget: item.appId,
      launchKind: 'windows_uwp',
    });
  }

  // 4. Scan %LOCALAPPDATA%\Programs for user-installed desktop software (VS Code, Cursor, Discord, etc.)
  const localPrograms = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'Programs')
    : '';
  if (localPrograms && fs.existsSync(localPrograms)) {
    const userExes: Array<{ name: string; fullPath: string }> = [];
    walkWindowsUserPrograms(localPrograms, 2, userExes);
    for (const exe of userExes) {
      addApp({
        name: exe.name,
        category: classifyAppCategory(exe.name),
        platform: 'win32',
        source: 'Local Programs',
        launchTarget: exe.fullPath,
        launchKind: 'windows_exe',
      });
    }
  }

  // 5. Built-in Windows system apps always present on Windows PCs
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  const builtInWindows: Array<{ name: string; target: string; kind: 'windows_exe' | 'windows_uri' }> = [
    { name: 'File Explorer', target: path.join(systemRoot, 'explorer.exe'), kind: 'windows_exe' },
    { name: 'Notepad', target: path.join(systemRoot, 'System32', 'notepad.exe'), kind: 'windows_exe' },
    { name: 'Calculator', target: path.join(systemRoot, 'System32', 'calc.exe'), kind: 'windows_exe' },
    { name: 'Paint', target: path.join(systemRoot, 'System32', 'mspaint.exe'), kind: 'windows_exe' },
    { name: 'Task Manager', target: path.join(systemRoot, 'System32', 'Taskmgr.exe'), kind: 'windows_exe' },
    { name: 'Windows Settings', target: 'ms-settings:', kind: 'windows_uri' },
    { name: 'Snipping Tool', target: 'ms-screenclip:', kind: 'windows_uri' },
    { name: 'Command Prompt', target: path.join(systemRoot, 'System32', 'cmd.exe'), kind: 'windows_exe' },
    {
      name: 'PowerShell',
      target: path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      kind: 'windows_exe',
    },
  ];

  for (const item of builtInWindows) {
    if (item.kind === 'windows_uri' || fs.existsSync(item.target)) {
      addApp({
        name: item.name,
        category: classifyAppCategory(item.name),
        platform: 'win32',
        source: 'Windows System',
        launchTarget: item.target,
        launchKind: item.kind,
      });
    }
  }

  return found.sort((a, b) => a.name.localeCompare(b.name));
}

function discoverMacApps(): DiscoveredSystemApp[] {
  const found: DiscoveredSystemApp[] = [];
  const seenNames = new Set<string>();
  const appDirs = ['/Applications', '/System/Applications', path.join(os.homedir(), 'Applications')];

  for (const dir of appDirs) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.name.endsWith('.app')) continue;
      const name = entry.name.replace(/\.app$/i, '').trim();
      if (!name || seenNames.has(name.toLowerCase())) continue;
      seenNames.add(name.toLowerCase());
      const fullPath = path.join(dir, entry.name);
      found.push({
        id: makeAppId('mac', name, fullPath),
        name,
        category: classifyAppCategory(name),
        platform: 'darwin',
        source: dir === '/System/Applications' ? 'macOS System' : 'Applications',
        launchTarget: fullPath,
        launchKind: 'macos_app',
      });
    }
  }

  return found.sort((a, b) => a.name.localeCompare(b.name));
}

function parseDesktopFile(filePath: string): { name: string; execBin: string; categories: string } | null {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    if (/^\s*NoDisplay\s*=\s*true/im.test(content)) return null;
    if (/^\s*Hidden\s*=\s*true/im.test(content)) return null;

    const nameMatch = content.match(/^\s*Name\s*=\s*(.+)$/m);
    const execMatch = content.match(/^\s*Exec\s*=\s*(.+)$/m);
    const catMatch = content.match(/^\s*Categories\s*=\s*(.+)$/m);
    if (!nameMatch?.[1] || !execMatch?.[1]) return null;

    const cleanExec = execMatch[1]
      .replace(/%[a-zA-Z]/g, '')
      .trim()
      .split(/\s+/)[0]
      ?.replace(/^["']|["']$/g, '');
    if (!cleanExec) return null;

    return {
      name: nameMatch[1].trim(),
      execBin: cleanExec,
      categories: catMatch?.[1]?.trim() ?? '',
    };
  } catch {
    return null;
  }
}

function findExecutableInPath(binName: string): string | null {
  if (path.isAbsolute(binName)) {
    return fs.existsSync(binName) ? binName : null;
  }
  const pathEnv = process.env.PATH || '';
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, binName);
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // Not here
    }
  }
  return null;
}

function discoverLinuxApps(): DiscoveredSystemApp[] {
  const found: DiscoveredSystemApp[] = [];
  const seenNames = new Set<string>();

  const addApp = (app: Omit<DiscoveredSystemApp, 'id'>) => {
    const key = app.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    found.push({
      ...app,
      id: makeAppId('lin', app.name, app.launchTarget),
    });
  };

  // 1. Standard XDG .desktop applications
  const desktopDirs = [
    '/usr/share/applications',
    '/usr/local/share/applications',
    path.join(os.homedir(), '.local', 'share', 'applications'),
  ];

  for (const dir of desktopDirs) {
    let files: string[];
    try {
      files = fs.readdirSync(dir).filter((f) => f.endsWith('.desktop'));
    } catch {
      continue;
    }
    for (const file of files.slice(0, 140)) {
      const parsed = parseDesktopFile(path.join(dir, file));
      if (!parsed) continue;
      const resolvedBin = findExecutableInPath(parsed.execBin);
      if (!resolvedBin) continue;
      addApp({
        name: parsed.name,
        category: classifyAppCategory(parsed.name, parsed.categories),
        platform: 'linux',
        source: 'Installed Apps',
        launchTarget: resolvedBin,
        launchKind: 'linux_bin',
      });
    }
  }

  // 2. Also detect commonly installed desktop/system tools present on this Linux machine
  const probeBins: Array<{ name: string; bin: string; category: SystemAppCategory }> = [
    { name: 'Google Chrome', bin: 'google-chrome', category: 'Browsers' },
    { name: 'Chromium Browser', bin: 'chromium', category: 'Browsers' },
    { name: 'Firefox', bin: 'firefox', category: 'Browsers' },
    { name: 'VS Code', bin: 'code', category: 'Dev & Tools' },
    { name: 'File Manager', bin: 'nautilus', category: 'System' },
    { name: 'Terminal', bin: 'gnome-terminal', category: 'Dev & Tools' },
    { name: 'Calculator', bin: 'gnome-calculator', category: 'Productivity' },
    { name: 'Text Editor', bin: 'gedit', category: 'Productivity' },
    { name: 'VLC Media Player', bin: 'vlc', category: 'Media' },
    { name: 'Node.js Runtime', bin: 'node', category: 'Dev & Tools' },
    { name: 'Python', bin: 'python3', category: 'Dev & Tools' },
    { name: 'Git CLI', bin: 'git', category: 'Dev & Tools' },
    { name: 'Bash Shell', bin: 'bash', category: 'System' },
  ];

  for (const probe of probeBins) {
    const resolved = findExecutableInPath(probe.bin);
    if (resolved) {
      addApp({
        name: probe.name,
        category: probe.category,
        platform: 'linux',
        source: 'System Installed',
        launchTarget: resolved,
        launchKind: 'linux_bin',
      });
    }
  }

  return found.sort((a, b) => a.name.localeCompare(b.name));
}

export function discoverInstalledSystemApps(forceRefresh = false): {
  platform: NodeJS.Platform;
  hostname: string;
  apps: PublicSystemApp[];
} {
  if (forceRefresh || cachedApps.length === 0 || Date.now() > cacheExpiresAt) {
    const platform = os.platform();
    if (platform === 'win32') {
      cachedApps = discoverWindowsApps();
    } else if (platform === 'darwin') {
      cachedApps = discoverMacApps();
    } else {
      cachedApps = discoverLinuxApps();
    }
    cacheExpiresAt = Date.now() + CACHE_TTL_MS;
  }

  return {
    platform: os.platform(),
    hostname: os.hostname(),
    apps: cachedApps.map(({ id, name, category, platform, source }) => ({
      id,
      name,
      category,
      platform,
      source,
    })),
  };
}

export function findDiscoveredAppById(appId: string): DiscoveredSystemApp | null {
  if (cachedApps.length === 0) {
    discoverInstalledSystemApps(true);
  }
  return cachedApps.find((a) => a.id === appId) ?? null;
}

function spawnAndVerify(
  command: string,
  args: string[],
  opts: { windowsHide?: boolean; waitMs?: number } = {}
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      resolve({ ok, error });
    };
    try {
      const child = spawn(command, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: opts.windowsHide ?? false,
      });
      child.once('error', (err) => finish(false, err.message));
      child.once('exit', (code) => {
        if (typeof code === 'number' && code !== 0) {
          finish(false, `Process exited with code ${code}`);
        } else {
          finish(true);
        }
      });
      child.unref();
      setTimeout(() => finish(true), opts.waitMs ?? 180);
    } catch (err) {
      finish(false, err instanceof Error ? err.message : 'Spawn failed');
    }
  });
}

/**
 * Launches a previously discovered system application strictly by server-validated appId.
 * Never executes arbitrary user-supplied commands.
 */
export async function launchDiscoveredSystemApp(
  appId: string
): Promise<{ ok: boolean; appName?: string; message: string }> {
  const app = findDiscoveredAppById(appId);
  if (!app) {
    return {
      ok: false,
      message: 'Selected app was not found in this system’s installed apps list.',
    };
  }

  try {
    if (app.launchKind === 'windows_uwp') {
      const res = await spawnAndVerify('explorer.exe', [`shell:AppsFolder\\${app.launchTarget}`], {
        windowsHide: true,
        waitMs: 220,
      });
      return res.ok
        ? { ok: true, appName: app.name, message: `Launched ${app.name}.` }
        : { ok: false, appName: app.name, message: `Could not launch ${app.name}: ${res.error}` };
    }

    if (app.launchKind === 'windows_shortcut' || app.launchKind === 'windows_uri') {
      if (app.launchKind === 'windows_shortcut' && !fs.existsSync(app.launchTarget)) {
        return {
          ok: false,
          appName: app.name,
          message: `Shortcut for ${app.name} was not found on this PC.`,
        };
      }
      // cmd /c start "" "<target>" handles Windows .lnk shortcuts & ms-settings: URIs reliably
      const res = await spawnAndVerify('cmd.exe', ['/c', 'start', '', app.launchTarget], {
        windowsHide: true,
        waitMs: 240,
      });
      return res.ok
        ? { ok: true, appName: app.name, message: `Launched ${app.name}.` }
        : { ok: false, appName: app.name, message: `Could not launch ${app.name}: ${res.error}` };
    }

    if (app.launchKind === 'windows_exe') {
      if (!fs.existsSync(app.launchTarget)) {
        return {
          ok: false,
          appName: app.name,
          message: `Executable for ${app.name} was not found on this PC.`,
        };
      }
      const res = await spawnAndVerify(app.launchTarget, app.launchArgs ?? [], {
        waitMs: 200,
      });
      return res.ok
        ? { ok: true, appName: app.name, message: `Launched ${app.name}.` }
        : { ok: false, appName: app.name, message: `Could not launch ${app.name}: ${res.error}` };
    }

    if (app.launchKind === 'macos_app') {
      await execFileAsync('open', ['-a', app.launchTarget], { timeout: 5000 });
      return { ok: true, appName: app.name, message: `Launched ${app.name}.` };
    }

    // Linux desktop binary
    const hasDisplay = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
    if (!hasDisplay) {
      return {
        ok: false,
        appName: app.name,
        message: `${app.name} इस सिस्टम पर इंस्टॉल है, लेकिन GUI ऐप लॉन्च करने के लिए VSmart को यूज़र के Windows/macOS/Linux डेस्कटॉप पर चलाना होगा।`,
      };
    }

    const res = await spawnAndVerify(app.launchTarget, app.launchArgs ?? [], { waitMs: 180 });
    return res.ok
      ? { ok: true, appName: app.name, message: `Launched ${app.name}.` }
      : { ok: false, appName: app.name, message: `Could not launch ${app.name}: ${res.error}` };
  } catch (err) {
    return {
      ok: false,
      appName: app.name,
      message:
        err instanceof Error
          ? `Could not launch ${app.name}: ${err.message}`
          : `Could not launch ${app.name}.`,
    };
  }
}
