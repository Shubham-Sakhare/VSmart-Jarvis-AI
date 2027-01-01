import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WORKSPACE_ROOT } from './store.ts';

export interface SafeSystemEntry {
  name: string;
  path: string;
  type: 'directory' | 'file';
  sizeBytes: number;
  modifiedAt: string;
}

const SENSITIVE_NAME_RE =
  /^(?:\.env(?:\..+)?|\.ssh|\.gnupg|\.aws|id_rsa|id_ed25519|authorized_keys|known_hosts|cookies|login data|web data|key4\.db|cert9\.db)$/i;

const FOLDER_ALIASES: Record<string, string> = {
  desktop: 'Desktop',
  documents: 'Documents',
  docs: 'Documents',
  downloads: 'Downloads',
  pictures: 'Pictures',
  photos: 'Pictures',
  music: 'Music',
  videos: 'Videos',
  home: '',
  workspace: '__WORKSPACE__',
  projects: '__PROJECTS__',
};

function isHeadlessLinux(): boolean {
  return process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
}

export function getSafeUserRoots(): {
  homeDir: string;
  workspaceDir: string;
  projectsDir: string;
  protectedRoots: Set<string>;
} {
  const homeDir = path.resolve(os.homedir());
  const workspaceDir = path.resolve(WORKSPACE_ROOT);
  const projectsDir = path.resolve(workspaceDir, 'Projects');

  const protectedRoots = new Set<string>([
    homeDir,
    workspaceDir,
    projectsDir,
    path.resolve(homeDir, 'Desktop'),
    path.resolve(homeDir, 'Documents'),
    path.resolve(homeDir, 'Downloads'),
    path.resolve(homeDir, 'Pictures'),
    path.resolve(homeDir, 'Music'),
    path.resolve(homeDir, 'Videos'),
    path.parse(homeDir).root,
  ]);

  return { homeDir, workspaceDir, projectsDir, protectedRoots };
}

function isStrictlyInside(candidate: string, parent: string): boolean {
  const resolvedCandidate = path.resolve(candidate);
  const resolvedParent = path.resolve(parent);
  if (resolvedCandidate === resolvedParent) return true;
  const sep = resolvedParent.endsWith(path.sep) ? '' : path.sep;
  return resolvedCandidate.startsWith(resolvedParent + sep);
}

function containsSensitiveSegment(absPath: string): boolean {
  const segments = absPath.split(/[\\/]+/).filter(Boolean);
  return segments.some((seg) => SENSITIVE_NAME_RE.test(seg));
}

/**
 * Safely resolves user-facing PC paths (Desktop/foo, Downloads/bar.pdf, ~/Projects/app, or absolute paths inside home/workspace).
 * Strictly blocks system directories, path traversal, null bytes, and credential files.
 */
export function resolveRealUserPath(rawPath: string):
  | { ok: true; absPath: string; displayPath: string; isProtectedRoot: boolean }
  | { ok: false; error: string } {
  const input = String(rawPath ?? '').trim();
  if (!input) {
    return { ok: false, error: 'Path is required.' };
  }
  if (input.includes('\0')) {
    return { ok: false, error: 'Invalid null byte in path.' };
  }

  const { homeDir, workspaceDir, projectsDir, protectedRoots } = getSafeUserRoots();
  const normalizedSlashes = input.replace(/\\/g, '/');
  const rawSegments = normalizedSlashes.split('/').filter(Boolean);
  if (rawSegments.some((s) => s === '..')) {
    return { ok: false, error: 'Security policy blocked path traversal ("..").' };
  }

  let candidate: string;
  if (normalizedSlashes.startsWith('~/') || normalizedSlashes === '~') {
    const rest = normalizedSlashes === '~' ? '' : normalizedSlashes.slice(2);
    candidate = path.resolve(homeDir, rest);
  } else if (path.isAbsolute(input)) {
    candidate = path.resolve(input);
  } else {
    const firstLower = rawSegments[0]?.toLowerCase() ?? '';
    const mapped = FOLDER_ALIASES[firstLower];
    const rest = rawSegments.slice(1).join(path.sep);
    if (mapped === '__WORKSPACE__') {
      candidate = rest ? path.resolve(workspaceDir, rest) : workspaceDir;
    } else if (mapped === '__PROJECTS__') {
      candidate = rest ? path.resolve(projectsDir, rest) : projectsDir;
    } else if (typeof mapped === 'string') {
      const base = mapped ? path.join(homeDir, mapped) : homeDir;
      candidate = rest ? path.resolve(base, rest) : base;
    } else {
      // Try workspace first, then user home
      const wsCandidate = path.resolve(workspaceDir, input);
      candidate = fs.existsSync(wsCandidate) ? wsCandidate : path.resolve(homeDir, input);
    }
  }

  const insideHome = isStrictlyInside(candidate, homeDir);
  const insideWorkspace = isStrictlyInside(candidate, workspaceDir);
  if (!insideHome && !insideWorkspace) {
    return {
      ok: false,
      error: `Security policy restricted path "${input}": only user folders (Home, Desktop, Documents, Downloads, Projects) and VSmart workspace are allowed.`,
    };
  }

  if (containsSensitiveSegment(candidate)) {
    return {
      ok: false,
      error: `Security policy blocked sensitive credential/system file "${input}".`,
    };
  }

  const isProtectedRoot = protectedRoots.has(path.resolve(candidate));
  const displayPath = insideWorkspace
    ? path.relative(workspaceDir, candidate).replace(/\\/g, '/') || 'Workspace'
    : `~/${path.relative(homeDir, candidate).replace(/\\/g, '/')}`.replace(/\/$/, '') || '~';

  return { ok: true, absPath: candidate, displayPath, isProtectedRoot };
}

export function listSystemFolder(rawFolder: string):
  | { ok: true; folder: string; displayPath: string; entries: SafeSystemEntry[] }
  | { ok: false; error: string } {
  const resolved = resolveRealUserPath(rawFolder || 'Desktop');
  if (!resolved.ok) return resolved;
  if (!fs.existsSync(resolved.absPath)) {
    return { ok: false, error: `Folder "${resolved.displayPath}" does not exist on this system.` };
  }
  const stat = fs.statSync(resolved.absPath);
  if (!stat.isDirectory()) {
    return { ok: false, error: `"${resolved.displayPath}" is a file, not a folder.` };
  }

  const rawEntries = fs.readdirSync(resolved.absPath, { withFileTypes: true });
  const entries: SafeSystemEntry[] = [];
  for (const entry of rawEntries) {
    if (SENSITIVE_NAME_RE.test(entry.name)) continue;
    const full = path.join(resolved.absPath, entry.name);
    try {
      const s = fs.statSync(full);
      entries.push({
        name: entry.name,
        path: `${resolved.displayPath === '~' ? '~' : resolved.displayPath}/${entry.name}`,
        type: entry.isDirectory() ? 'directory' : 'file',
        sizeBytes: s.size,
        modifiedAt: s.mtime.toISOString(),
      });
    } catch {
      // Skip unreadable/broken symlinks
    }
  }
  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return b.modifiedAt.localeCompare(a.modifiedAt);
  });

  return {
    ok: true,
    folder: resolved.absPath,
    displayPath: resolved.displayPath,
    entries: entries.slice(0, 80),
  };
}

export function deleteSystemPath(rawPath: string):
  | { ok: true; deletedPath: string; deletedType: 'file' | 'directory' }
  | { ok: false; error: string } {
  const resolved = resolveRealUserPath(rawPath);
  if (!resolved.ok) return resolved;
  if (resolved.isProtectedRoot) {
    return {
      ok: false,
      error: `Refusing to delete protected root folder "${resolved.displayPath}".`,
    };
  }
  if (!fs.existsSync(resolved.absPath)) {
    return { ok: false, error: `"${resolved.displayPath}" was not found.` };
  }

  try {
    const stat = fs.statSync(resolved.absPath);
    if (stat.isDirectory()) {
      fs.rmSync(resolved.absPath, { recursive: true, force: false });
      return { ok: true, deletedPath: resolved.displayPath, deletedType: 'directory' };
    }
    fs.unlinkSync(resolved.absPath);
    return { ok: true, deletedPath: resolved.displayPath, deletedType: 'file' };
  } catch (err) {
    return {
      ok: false,
      error: `Failed to delete "${resolved.displayPath}": ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}

export function revealInSystemFileManager(rawPath: string): {
  ok: boolean;
  desktopBridgeRequired?: boolean;
  message: string;
  displayPath?: string;
} {
  const resolved = resolveRealUserPath(rawPath);
  if (!resolved.ok) {
    return { ok: false, message: resolved.error };
  }
  if (!fs.existsSync(resolved.absPath)) {
    return { ok: false, message: `"${resolved.displayPath}" was not found.`, displayPath: resolved.displayPath };
  }

  if (isHeadlessLinux()) {
    return {
      ok: false,
      desktopBridgeRequired: true,
      displayPath: resolved.displayPath,
      message: `Explorer/Finder window "${resolved.displayPath}" ke liye VSmart Electron Desktop app chahiye.`,
    };
  }

  try {
    const isFile = fs.statSync(resolved.absPath).isFile();
    if (process.platform === 'win32') {
      const args = isFile ? [`/select,${resolved.absPath}`] : [resolved.absPath];
      const child = spawn('explorer.exe', args, { detached: true, stdio: 'ignore' });
      child.unref();
    } else if (process.platform === 'darwin') {
      const args = isFile ? ['-R', resolved.absPath] : [resolved.absPath];
      const child = spawn('open', args, { detached: true, stdio: 'ignore' });
      child.unref();
    } else {
      const targetDir = isFile ? path.dirname(resolved.absPath) : resolved.absPath;
      const child = spawn('xdg-open', [targetDir], { detached: true, stdio: 'ignore' });
      child.unref();
    }
    return {
      ok: true,
      displayPath: resolved.displayPath,
      message: `File Manager mein "${resolved.displayPath}" khol diya hai.`,
    };
  } catch (err) {
    return {
      ok: false,
      displayPath: resolved.displayPath,
      message: `File Manager kholne mein error: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}
