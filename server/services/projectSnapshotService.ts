import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  listProjectFiles,
  readProjectFile,
  resolveProjectDir,
  resolveProjectFilePath,
  sanitizeProjectName,
  writeProjectFile,
} from './projectStudioService.ts';

const SNAPSHOTS_ROOT = path.resolve(process.cwd(), 'server', 'data', 'project_snapshots');
const MAX_SNAPSHOTS_PER_PROJECT = 15;
const VALID_SNAP_ID_RE = /^snap_[a-zA-Z0-9_-]{4,48}$/;

export interface ProjectSnapshotMeta {
  id: string;
  projectName: string;
  label: string;
  createdAt: string;
  fileCount: number;
}

export interface ProjectSnapshotRecord extends ProjectSnapshotMeta {
  files: Array<{ path: string; content: string }>;
}

export interface FileDiffSummary {
  path: string;
  status: 'added' | 'removed' | 'modified' | 'unchanged';
  beforeLines: number;
  afterLines: number;
  diffLines: Array<{ type: 'ctx' | 'add' | 'del'; text: string }>;
}

function resolveSnapshotDir(projectName: string):
  | { ok: true; projectName: string; absDir: string }
  | { ok: false; error: string } {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  fs.mkdirSync(SNAPSHOTS_ROOT, { recursive: true });
  const absDir = path.resolve(SNAPSHOTS_ROOT, proj.projectName);
  if (!absDir.startsWith(SNAPSHOTS_ROOT + path.sep)) {
    return { ok: false, error: 'Snapshot path escapes snapshot root.' };
  }
  return { ok: true, projectName: proj.projectName, absDir };
}

function resolveSnapshotFile(projectName: string, snapshotId: string):
  | { ok: true; absPath: string; projectName: string }
  | { ok: false; error: string } {
  if (!VALID_SNAP_ID_RE.test(snapshotId)) {
    return { ok: false, error: 'Invalid snapshot ID.' };
  }
  const dir = resolveSnapshotDir(projectName);
  if (!dir.ok) return dir;
  const absPath = path.resolve(dir.absDir, `${snapshotId}.json`);
  if (!absPath.startsWith(dir.absDir + path.sep)) {
    return { ok: false, error: 'Snapshot file path escapes snapshot directory.' };
  }
  return { ok: true, absPath, projectName: dir.projectName };
}

/**
 * Captures a complete point-in-time snapshot of an existing project's files before an edit or AI build.
 */
export function createProjectSnapshot(
  projectName: string,
  label: string
): ProjectSnapshotMeta | null {
  const listed = listProjectFiles(projectName);
  if (!listed.ok || listed.files.length === 0) return null;

  const snapDir = resolveSnapshotDir(listed.project.name);
  if (!snapDir.ok) return null;

  const capturedFiles: Array<{ path: string; content: string }> = [];
  for (const f of listed.files) {
    const read = readProjectFile(listed.project.name, f.path);
    if (read.ok) {
      capturedFiles.push({ path: read.path, content: read.content });
    }
  }
  if (capturedFiles.length === 0) return null;

  fs.mkdirSync(snapDir.absDir, { recursive: true });
  const id = `snap_${Date.now()}_${randomUUID().slice(0, 6)}`;
  const record: ProjectSnapshotRecord = {
    id,
    projectName: snapDir.projectName,
    label: label.trim().slice(0, 120) || 'Auto Snapshot',
    createdAt: new Date().toISOString(),
    fileCount: capturedFiles.length,
    files: capturedFiles,
  };

  const targetPath = path.resolve(snapDir.absDir, `${id}.json`);
  if (!targetPath.startsWith(snapDir.absDir + path.sep)) return null;
  fs.writeFileSync(targetPath, JSON.stringify(record), 'utf8');

  // Prune older snapshots beyond cap
  try {
    const existing = fs
      .readdirSync(snapDir.absDir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .reverse();
    for (const stale of existing.slice(MAX_SNAPSHOTS_PER_PROJECT)) {
      const staleAbs = path.resolve(snapDir.absDir, stale);
      if (staleAbs.startsWith(snapDir.absDir + path.sep)) {
        fs.unlinkSync(staleAbs);
      }
    }
  } catch {
    // Non-fatal cleanup
  }

  return {
    id: record.id,
    projectName: record.projectName,
    label: record.label,
    createdAt: record.createdAt,
    fileCount: record.fileCount,
  };
}

export function listProjectSnapshots(projectName: string): ProjectSnapshotMeta[] {
  const snapDir = resolveSnapshotDir(projectName);
  if (!snapDir.ok || !fs.existsSync(snapDir.absDir)) return [];

  const files = fs
    .readdirSync(snapDir.absDir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();

  const list: ProjectSnapshotMeta[] = [];
  for (const file of files) {
    try {
      const abs = path.resolve(snapDir.absDir, file);
      if (!abs.startsWith(snapDir.absDir + path.sep)) continue;
      const parsed = JSON.parse(fs.readFileSync(abs, 'utf8')) as ProjectSnapshotRecord;
      list.push({
        id: parsed.id,
        projectName: parsed.projectName,
        label: parsed.label,
        createdAt: parsed.createdAt,
        fileCount: parsed.fileCount,
      });
    } catch {
      // Skip malformed snapshot
    }
  }
  return list;
}

function buildCompactLineDiff(
  beforeText: string,
  afterText: string
): Array<{ type: 'ctx' | 'add' | 'del'; text: string }> {
  const before = beforeText ? beforeText.split('\n') : [];
  const after = afterText ? afterText.split('\n') : [];
  const diff: Array<{ type: 'ctx' | 'add' | 'del'; text: string }> = [];

  // Trim shared prefix and suffix for clean focused hunks
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) {
    start++;
  }
  let endBefore = before.length - 1;
  let endAfter = after.length - 1;
  while (
    endBefore >= start &&
    endAfter >= start &&
    before[endBefore] === after[endAfter]
  ) {
    endBefore--;
    endAfter--;
  }

  const ctxBeforeStart = Math.max(0, start - 2);
  for (let i = ctxBeforeStart; i < start; i++) {
    diff.push({ type: 'ctx', text: before[i] });
  }
  for (let i = start; i <= endBefore; i++) {
    diff.push({ type: 'del', text: before[i] });
  }
  for (let i = start; i <= endAfter; i++) {
    diff.push({ type: 'add', text: after[i] });
  }
  const ctxAfterEnd = Math.min(after.length - 1, endAfter + 2);
  for (let i = endAfter + 1; i <= ctxAfterEnd; i++) {
    diff.push({ type: 'ctx', text: after[i] });
  }

  return diff.slice(0, 120);
}

/**
 * Computes a file-by-file diff between a saved snapshot and the current project state.
 */
export function diffSnapshotAgainstCurrent(
  projectName: string,
  snapshotId: string
):
  | { ok: true; snapshot: ProjectSnapshotMeta; diffs: FileDiffSummary[] }
  | { ok: false; error: string } {
  const resolved = resolveSnapshotFile(projectName, snapshotId);
  if (!resolved.ok) return resolved;
  if (!fs.existsSync(resolved.absPath)) {
    return { ok: false, error: 'Snapshot not found.' };
  }

  const snap = JSON.parse(fs.readFileSync(resolved.absPath, 'utf8')) as ProjectSnapshotRecord;
  const currentListed = listProjectFiles(resolved.projectName);
  if (!currentListed.ok) return currentListed;

  const snapMap = new Map(snap.files.map((f) => [f.path, f.content]));
  const currMap = new Map<string, string>();
  for (const f of currentListed.files) {
    const r = readProjectFile(resolved.projectName, f.path);
    if (r.ok) currMap.set(r.path, r.content);
  }

  const allPaths = Array.from(new Set([...snapMap.keys(), ...currMap.keys()])).sort();
  const diffs: FileDiffSummary[] = [];

  for (const p of allPaths) {
    const before = snapMap.get(p);
    const after = currMap.get(p);
    if (before === undefined && after !== undefined) {
      diffs.push({
        path: p,
        status: 'added',
        beforeLines: 0,
        afterLines: after.split('\n').length,
        diffLines: after
          .split('\n')
          .slice(0, 40)
          .map((text) => ({ type: 'add', text })),
      });
    } else if (before !== undefined && after === undefined) {
      diffs.push({
        path: p,
        status: 'removed',
        beforeLines: before.split('\n').length,
        afterLines: 0,
        diffLines: before
          .split('\n')
          .slice(0, 40)
          .map((text) => ({ type: 'del', text })),
      });
    } else if (before !== undefined && after !== undefined) {
      if (before === after) {
        diffs.push({
          path: p,
          status: 'unchanged',
          beforeLines: before.split('\n').length,
          afterLines: after.split('\n').length,
          diffLines: [],
        });
      } else {
        diffs.push({
          path: p,
          status: 'modified',
          beforeLines: before.split('\n').length,
          afterLines: after.split('\n').length,
          diffLines: buildCompactLineDiff(before, after),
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
      fileCount: snap.fileCount,
    },
    diffs,
  };
}

/**
 * Restores all files in a project back to a selected snapshot (automatically snapshotting current state first!).
 */
export function restoreProjectSnapshot(
  projectName: string,
  snapshotId: string
):
  | { ok: true; projectName: string; restoredFiles: number; backupSnapshotId: string | null }
  | { ok: false; error: string } {
  const resolved = resolveSnapshotFile(projectName, snapshotId);
  if (!resolved.ok) return resolved;
  if (!fs.existsSync(resolved.absPath)) {
    return { ok: false, error: 'Snapshot not found.' };
  }

  const snap = JSON.parse(fs.readFileSync(resolved.absPath, 'utf8')) as ProjectSnapshotRecord;
  const proj = resolveProjectDir(resolved.projectName);
  if (!proj.ok) return proj;

  // Save a safety backup of current state before restoring
  const backup = createProjectSnapshot(proj.projectName, `Before undo (${snap.label})`);

  // Remove files that exist now but were not in the snapshot
  const current = listProjectFiles(proj.projectName);
  const snapPathSet = new Set(snap.files.map((f) => f.path));
  if (current.ok) {
    for (const f of current.files) {
      if (!snapPathSet.has(f.path)) {
        const resPath = resolveProjectFilePath(proj.projectName, f.path);
        if (resPath.ok && fs.existsSync(resPath.absPath)) {
          fs.unlinkSync(resPath.absPath);
        }
      }
    }
  }

  // Restore snapshot files
  let restoredFiles = 0;
  for (const file of snap.files) {
    const written = writeProjectFile(proj.projectName, file.path, file.content);
    if (written.ok) restoredFiles++;
  }

  return {
    ok: true,
    projectName: sanitizeProjectName(proj.projectName),
    restoredFiles,
    backupSnapshotId: backup?.id ?? null,
  };
}

/**
 * Removes all snapshots associated with a project (used in test cleanup).
 */
export function clearProjectSnapshots(projectName: string): void {
  const dir = resolveSnapshotDir(projectName);
  if (dir.ok && fs.existsSync(dir.absDir)) {
    fs.rmSync(dir.absDir, { recursive: true, force: true });
  }
}
