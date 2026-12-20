import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { deflateRawSync } from 'node:zlib';
import { transform as esbuildTransform } from 'esbuild';
import { WORKSPACE_ROOT } from './store.ts';

const execFileAsync = promisify(execFile);

const PROJECTS_DIR = path.resolve(WORKSPACE_ROOT, 'Projects');
const MAX_FILE_BYTES = 512 * 1024; // 512 KB per file
const MAX_SCAFFOLD_FILES = 25;
const RUN_TIMEOUT_MS = 8_000;
const TEST_TIMEOUT_MS = 10_000;
const RUN_MAX_BUFFER = 128 * 1024;
const VALID_PROJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

export interface ProjectSummary {
  name: string;
  relPath: string;
  fileCount: number;
  hasHtmlPreview: boolean;
  hasTests: boolean;
  entryScript: string | null;
  modifiedAt: string;
}

export interface ProjectFileNode {
  name: string;
  path: string; // relative inside the project (e.g. "src/app.js")
  workspacePath: string; // e.g. "Projects/my-app/src/app.js"
  sizeBytes: number;
  extension: string;
  modifiedAt: string;
}

export interface ProjectRunResult {
  ok: boolean;
  mode: 'node' | 'tsx' | 'syntax_check' | 'tests';
  entryFile?: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  checks?: Array<{ file: string; ok: boolean; error?: string }>;
  testFiles?: string[];
}

export interface CodeSearchMatch {
  file: string;
  line: number;
  snippet: string;
}

export interface AuditFinding {
  file: string;
  line: number;
  severity: 'error' | 'warning' | 'info';
  category: 'syntax' | 'security' | 'logic' | 'asset' | 'quality';
  message: string;
}

export interface CodebaseAuditReport {
  projectName: string;
  ok: boolean;
  totalFiles: number;
  totalLines: number;
  errorCount: number;
  warningCount: number;
  languages: Record<string, number>;
  findings: AuditFinding[];
  durationMs: number;
}

export function ensureProjectsRoot(): string {
  fs.mkdirSync(PROJECTS_DIR, { recursive: true });
  return PROJECTS_DIR;
}

export function sanitizeProjectName(raw: string): string {
  const slug = raw
    .trim()
    .replace(/^Projects[\\/]+/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug;
}

export function resolveProjectDir(projectName: string):
  | { ok: true; projectName: string; absDir: string; relDir: string }
  | { ok: false; error: string } {
  ensureProjectsRoot();
  const clean = projectName.trim().replace(/^Projects[\\/]+/i, '');
  if (!clean || !VALID_PROJECT_NAME_RE.test(clean) || clean.includes('..')) {
    return {
      ok: false,
      error: 'Invalid project name. Use letters, numbers, dashes, dots, or underscores only.',
    };
  }
  const absDir = path.resolve(PROJECTS_DIR, clean);
  if (!absDir.startsWith(PROJECTS_DIR + path.sep)) {
    return { ok: false, error: 'Project path escapes Projects sandbox.' };
  }
  return { ok: true, projectName: clean, absDir, relDir: `Projects/${clean}` };
}

export function resolveProjectFilePath(projectName: string, relativeFilePath: string):
  | { ok: true; projectName: string; absPath: string; relInProject: string; workspacePath: string }
  | { ok: false; error: string } {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;

  const trimmed = relativeFilePath.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!trimmed || trimmed.includes('\0') || trimmed.split('/').some((seg) => seg === '..' || seg === '.env')) {
    return { ok: false, error: 'Invalid or restricted relative file path.' };
  }

  const absPath = path.resolve(proj.absDir, trimmed);
  if (!absPath.startsWith(proj.absDir + path.sep)) {
    return { ok: false, error: 'Path traversal outside project directory is blocked.' };
  }

  const relInProject = path.relative(proj.absDir, absPath).split(path.sep).join('/');
  return {
    ok: true,
    projectName: proj.projectName,
    absPath,
    relInProject,
    workspacePath: `Projects/${proj.projectName}/${relInProject}`,
  };
}

function collectFilesRecursive(baseDir: string, currentDir: string, projectName: string, out: ProjectFileNode[]): void {
  if (!fs.existsSync(currentDir)) return;
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name.startsWith('.env')) {
      continue;
    }
    const abs = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursive(baseDir, abs, projectName, out);
    } else if (entry.isFile()) {
      const stat = fs.statSync(abs);
      const relInProject = path.relative(baseDir, abs).split(path.sep).join('/');
      out.push({
        name: entry.name,
        path: relInProject,
        workspacePath: `Projects/${projectName}/${relInProject}`,
        sizeBytes: stat.size,
        extension: path.extname(entry.name).toLowerCase(),
        modifiedAt: stat.mtime.toISOString(),
      });
    }
  }
}

function isTestFilePath(filePath: string): boolean {
  return /\.(test|spec)\.(ts|js|mjs|cjs)$/i.test(filePath);
}

function detectEntryScript(files: ProjectFileNode[]): string | null {
  const preferred = [
    'index.ts',
    'index.js',
    'index.mjs',
    'main.ts',
    'main.js',
    'app.ts',
    'app.js',
    'src/index.ts',
    'src/index.js',
    'server.ts',
    'server.js',
  ];
  for (const candidate of preferred) {
    if (files.some((f) => f.path === candidate)) return candidate;
  }
  const anyScript = files.find((f) => /\.(ts|js|mjs)$/i.test(f.path) && !isTestFilePath(f.path));
  return anyScript ? anyScript.path : null;
}

export function listProjects(): ProjectSummary[] {
  ensureProjectsRoot();
  const entries = fs.readdirSync(PROJECTS_DIR, { withFileTypes: true });
  const projects: ProjectSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const absDir = path.join(PROJECTS_DIR, entry.name);
    const stat = fs.statSync(absDir);
    const files: ProjectFileNode[] = [];
    collectFilesRecursive(absDir, absDir, entry.name, files);
    const latestMtime = files.reduce(
      (max, f) => (f.modifiedAt > max ? f.modifiedAt : max),
      stat.mtime.toISOString()
    );

    projects.push({
      name: entry.name,
      relPath: `Projects/${entry.name}`,
      fileCount: files.length,
      hasHtmlPreview: files.some((f) => f.path === 'index.html'),
      hasTests: files.some((f) => isTestFilePath(f.path)),
      entryScript: detectEntryScript(files),
      modifiedAt: latestMtime,
    });
  }

  projects.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return projects;
}

export function deleteProjectSafely(projectName: string):
  | { ok: true; projectName: string; relDir: string }
  | { ok: false; error: string } {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  if (!fs.existsSync(proj.absDir)) {
    return { ok: false, error: `Project "${proj.projectName}" does not exist.` };
  }
  const stat = fs.statSync(proj.absDir);
  if (!stat.isDirectory()) {
    return { ok: false, error: `"${proj.projectName}" is not a project directory.` };
  }
  fs.rmSync(proj.absDir, { recursive: true, force: false });
  return { ok: true, projectName: proj.projectName, relDir: proj.relDir };
}

export function listProjectFiles(projectName: string):
  | { ok: true; project: ProjectSummary; files: ProjectFileNode[] }
  | { ok: false; error: string } {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  if (!fs.existsSync(proj.absDir)) {
    return { ok: false, error: `Project "${proj.projectName}" does not exist.` };
  }

  const files: ProjectFileNode[] = [];
  collectFilesRecursive(proj.absDir, proj.absDir, proj.projectName, files);
  files.sort((a, b) => a.path.localeCompare(b.path));
  const stat = fs.statSync(proj.absDir);

  return {
    ok: true,
    project: {
      name: proj.projectName,
      relPath: proj.relDir,
      fileCount: files.length,
      hasHtmlPreview: files.some((f) => f.path === 'index.html'),
      hasTests: files.some((f) => isTestFilePath(f.path)),
      entryScript: detectEntryScript(files),
      modifiedAt: stat.mtime.toISOString(),
    },
    files,
  };
}

export function readProjectFile(projectName: string, relativePath: string):
  | { ok: true; path: string; content: string; sizeBytes: number }
  | { ok: false; error: string } {
  const resolved = resolveProjectFilePath(projectName, relativePath);
  if (!resolved.ok) return resolved;
  if (!fs.existsSync(resolved.absPath) || !fs.statSync(resolved.absPath).isFile()) {
    return { ok: false, error: `File "${resolved.relInProject}" not found.` };
  }
  const stat = fs.statSync(resolved.absPath);
  if (stat.size > MAX_FILE_BYTES) {
    return { ok: false, error: `File exceeds ${MAX_FILE_BYTES / 1024}KB read limit.` };
  }
  const content = fs.readFileSync(resolved.absPath, 'utf8');
  return { ok: true, path: resolved.relInProject, content, sizeBytes: stat.size };
}

export function writeProjectFile(projectName: string, relativePath: string, content: string):
  | { ok: true; path: string; workspacePath: string; sizeBytes: number }
  | { ok: false; error: string } {
  if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
    return { ok: false, error: `File content exceeds ${MAX_FILE_BYTES / 1024}KB limit.` };
  }
  const resolved = resolveProjectFilePath(projectName, relativePath);
  if (!resolved.ok) return resolved;

  fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
  fs.writeFileSync(resolved.absPath, content, 'utf8');
  const sizeBytes = Buffer.byteLength(content, 'utf8');
  return {
    ok: true,
    path: resolved.relInProject,
    workspacePath: resolved.workspacePath,
    sizeBytes,
  };
}

export function deleteProjectFile(projectName: string, relativePath: string):
  | { ok: true; path: string }
  | { ok: false; error: string } {
  const resolved = resolveProjectFilePath(projectName, relativePath);
  if (!resolved.ok) return resolved;
  if (!fs.existsSync(resolved.absPath) || !fs.statSync(resolved.absPath).isFile()) {
    return { ok: false, error: `File "${resolved.relInProject}" not found.` };
  }
  fs.unlinkSync(resolved.absPath);
  return { ok: true, path: resolved.relInProject };
}

/**
 * Surgical search-and-replace edit on a project file without rewriting the whole file.
 */
export function patchProjectFile(params: {
  projectName: string;
  filePath: string;
  targetText: string;
  replacementText: string;
  replaceAll?: boolean;
}):
  | {
      ok: true;
      projectName: string;
      path: string;
      replacements: number;
      startLine: number;
      sizeBytes: number;
    }
  | { ok: false; error: string } {
  const { projectName, filePath, targetText, replacementText, replaceAll = false } = params;
  if (!targetText) {
    return { ok: false, error: 'targetText must not be empty.' };
  }

  const readRes = readProjectFile(projectName, filePath);
  if (!readRes.ok) return readRes;

  const occurrences = readRes.content.split(targetText).length - 1;
  if (occurrences === 0) {
    return {
      ok: false,
      error: `targetText was not found in "${readRes.path}". Read the file first to copy exact lines.`,
    };
  }
  if (occurrences > 1 && !replaceAll) {
    return {
      ok: false,
      error: `targetText matched ${occurrences} locations in "${readRes.path}". Provide more surrounding context or set replaceAll=true.`,
    };
  }

  const firstIdx = readRes.content.indexOf(targetText);
  const startLine = readRes.content.slice(0, firstIdx).split('\n').length;
  const nextContent = replaceAll
    ? readRes.content.split(targetText).join(replacementText)
    : readRes.content.slice(0, firstIdx) + replacementText + readRes.content.slice(firstIdx + targetText.length);

  const writeRes = writeProjectFile(projectName, readRes.path, nextContent);
  if (!writeRes.ok) return writeRes;

  return {
    ok: true,
    projectName: sanitizeProjectName(projectName),
    path: writeRes.path,
    replacements: replaceAll ? occurrences : 1,
    startLine,
    sizeBytes: writeRes.sizeBytes,
  };
}

/**
 * Fast multi-file codebase search with line numbers and snippets.
 */
export function searchCodebase(params: {
  projectName: string;
  query: string;
  caseSensitive?: boolean;
  maxResults?: number;
}):
  | { ok: true; projectName: string; query: string; totalMatches: number; matches: CodeSearchMatch[] }
  | { ok: false; error: string } {
  const query = params.query.trim();
  if (!query) {
    return { ok: false, error: 'Search query is required.' };
  }
  const listed = listProjectFiles(params.projectName);
  if (!listed.ok) return listed;

  const proj = resolveProjectDir(params.projectName);
  if (!proj.ok) return proj;

  const maxResults = Math.min(100, Math.max(1, params.maxResults ?? 40));
  const needle = params.caseSensitive ? query : query.toLowerCase();
  const matches: CodeSearchMatch[] = [];

  for (const f of listed.files) {
    if (f.sizeBytes > MAX_FILE_BYTES) continue;
    if (/\.(png|jpg|jpeg|gif|webp|ico|woff|woff2|pdf|zip)$/i.test(f.path)) continue;

    const abs = path.join(proj.absDir, f.path);
    let content = '';
    try {
      content = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }

    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      const hay = params.caseSensitive ? lineText : lineText.toLowerCase();
      if (hay.includes(needle)) {
        matches.push({
          file: f.path,
          line: i + 1,
          snippet: lineText.trim().slice(0, 180),
        });
        if (matches.length >= maxResults) {
          return {
            ok: true,
            projectName: proj.projectName,
            query,
            totalMatches: matches.length,
            matches,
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
    matches,
  };
}

/**
 * Deep multi-file codebase auditor: syntax/parse checks, broken local HTML asset links,
 * runtime logic bug checks, and security hygiene checks.
 */
export async function deepAuditProject(projectName: string): Promise<
  | { ok: true; report: CodebaseAuditReport }
  | { ok: false; error: string }
> {
  const startedAt = Date.now();
  const listed = listProjectFiles(projectName);
  if (!listed.ok) return listed;
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;

  const findings: AuditFinding[] = [];
  const languages: Record<string, number> = {};
  let totalLines = 0;

  for (const f of listed.files) {
    const ext = f.extension || 'other';
    languages[ext] = (languages[ext] ?? 0) + 1;

    if (f.sizeBytes > MAX_FILE_BYTES) continue;
    if (/\.(png|jpg|jpeg|gif|webp|ico|pdf|zip)$/i.test(f.path)) continue;

    const abs = path.join(proj.absDir, f.path);
    const code = fs.readFileSync(abs, 'utf8');
    const lines = code.split('\n');
    totalLines += lines.length;

    // 1. JSON validation
    if (ext === '.json') {
      try {
        JSON.parse(code);
      } catch (err) {
        findings.push({
          file: f.path,
          line: 1,
          severity: 'error',
          category: 'syntax',
          message: err instanceof Error ? err.message : 'Invalid JSON syntax',
        });
      }
      continue;
    }

    // 2. HTML local asset link verification & inline security checks
    if (ext === '.html' || ext === '.htm') {
      const assetRefRe = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
      let m: RegExpExecArray | null;
      while ((m = assetRefRe.exec(code)) !== null) {
        const ref = m[1].trim();
        if (
          !ref ||
          ref.startsWith('http://') ||
          ref.startsWith('https://') ||
          ref.startsWith('#') ||
          ref.startsWith('mailto:') ||
          ref.startsWith('data:')
        ) {
          continue;
        }
        if (/^javascript:/i.test(ref)) {
          const line = code.slice(0, m.index).split('\n').length;
          findings.push({
            file: f.path,
            line,
            severity: 'error',
            category: 'security',
            message: `Blocked unsafe javascript: URI in attribute ("${ref.slice(0, 40)}").`,
          });
          continue;
        }
        const cleanRef = ref.split('?')[0].split('#')[0];
        const baseRel = path.posix.dirname(f.path);
        const joined = baseRel === '.' ? cleanRef : path.posix.join(baseRel, cleanRef);
        const resolvedAsset = resolveProjectFilePath(proj.projectName, joined);
        if (!resolvedAsset.ok || !fs.existsSync(resolvedAsset.absPath)) {
          const line = code.slice(0, m.index).split('\n').length;
          findings.push({
            file: f.path,
            line,
            severity: 'error',
            category: 'asset',
            message: `Referenced local asset "${ref}" does not exist in this project.`,
          });
        }
      }
      continue;
    }

    // 3. JS/TS/JSX/TSX parse & static bug/security checks
    if (['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'].includes(ext)) {
      const loader =
        ext === '.mjs' || ext === '.cjs'
          ? 'js'
          : (ext.slice(1) as 'ts' | 'tsx' | 'js' | 'jsx');
      try {
        await esbuildTransform(code, { loader, sourcefile: f.path });
      } catch (err) {
        const e = err as { errors?: Array<{ location?: { line?: number }; text?: string }>; message?: string };
        if (Array.isArray(e.errors) && e.errors.length > 0) {
          for (const item of e.errors) {
            findings.push({
              file: f.path,
              line: item.location?.line ?? 1,
              severity: 'error',
              category: 'syntax',
              message: item.text ?? 'Syntax error',
            });
          }
        } else {
          findings.push({
            file: f.path,
            line: 1,
            severity: 'error',
            category: 'syntax',
            message: e.message ?? 'Parse error',
          });
        }
      }

      lines.forEach((lineText, idx) => {
        const lineNum = idx + 1;
        if (/<=\s*[a-zA-Z0-9_$.]+\.length\b/.test(lineText)) {
          findings.push({
            file: f.path,
            line: lineNum,
            severity: 'error',
            category: 'logic',
            message: 'Potential off-by-one loop boundary (`<= .length`). Use `< .length`.',
          });
        }
        if (/\beval\s*\(|new\s+Function\s*\(/.test(lineText)) {
          findings.push({
            file: f.path,
            line: lineNum,
            severity: 'warning',
            category: 'security',
            message: 'Avoid dynamic code evaluation (`eval` / `new Function`).',
          });
        }
        if (/AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}/.test(lineText)) {
          findings.push({
            file: f.path,
            line: lineNum,
            severity: 'error',
            category: 'security',
            message: 'Possible hardcoded API secret detected in source file.',
          });
        }
        if (/\.innerHTML\s*=/.test(lineText)) {
          findings.push({
            file: f.path,
            line: lineNum,
            severity: 'warning',
            category: 'security',
            message: 'Direct `.innerHTML` assignment — prefer `.textContent` or safe DOM creation for dynamic values.',
          });
        }
      });
    }
  }

  const errorCount = findings.filter((f) => f.severity === 'error').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;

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
      durationMs: Date.now() - startedAt,
    },
  };
}

export function scaffoldProjectFiles(params: {
  projectName: string;
  files: Array<{ path: string; content: string }>;
}):
  | {
      ok: true;
      projectName: string;
      relDir: string;
      writtenFiles: string[];
      hasHtmlPreview: boolean;
      previewUrl: string | null;
    }
  | { ok: false; error: string } {
  const sanitized = sanitizeProjectName(params.projectName);
  const proj = resolveProjectDir(sanitized);
  if (!proj.ok) return proj;

  if (!Array.isArray(params.files) || params.files.length === 0) {
    return { ok: false, error: 'At least one file is required to scaffold a project.' };
  }
  if (params.files.length > MAX_SCAFFOLD_FILES) {
    return { ok: false, error: `Maximum ${MAX_SCAFFOLD_FILES} files per scaffold call.` };
  }

  const validated: Array<{ absPath: string; relInProject: string; content: string }> = [];
  for (const file of params.files) {
    if (typeof file.path !== 'string' || typeof file.content !== 'string') {
      return { ok: false, error: 'Every file entry must have string path and content.' };
    }
    if (Buffer.byteLength(file.content, 'utf8') > MAX_FILE_BYTES) {
      return { ok: false, error: `File "${file.path}" exceeds 512KB size limit.` };
    }
    const resolved = resolveProjectFilePath(proj.projectName, file.path);
    if (!resolved.ok) return resolved;
    validated.push({
      absPath: resolved.absPath,
      relInProject: resolved.relInProject,
      content: file.content,
    });
  }

  fs.mkdirSync(proj.absDir, { recursive: true });
  const writtenFiles: string[] = [];
  for (const item of validated) {
    fs.mkdirSync(path.dirname(item.absPath), { recursive: true });
    fs.writeFileSync(item.absPath, item.content, 'utf8');
    writtenFiles.push(item.relInProject);
  }

  const hasHtmlPreview = fs.existsSync(path.join(proj.absDir, 'index.html'));
  return {
    ok: true,
    projectName: proj.projectName,
    relDir: proj.relDir,
    writtenFiles,
    hasHtmlPreview,
    previewUrl: hasHtmlPreview ? `/api/projects/${encodeURIComponent(proj.projectName)}/preview/index.html` : null,
  };
}

function getLocalTsxCliPath(): string | null {
  const candidate = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
  if (fs.existsSync(candidate)) return candidate;
  return null;
}

function buildScrubbedEnv(projectAbsDir: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '',
    NODE_ENV: 'development',
    HOME: projectAbsDir,
    LANG: 'en_US.UTF-8',
  };
}

/**
 * Runs all *.test.{ts,js,mjs} / *.spec.{ts,js,mjs} files inside a project using isolated Node/tsx test runner.
 */
export async function runProjectTestsSafely(projectName: string): Promise<ProjectRunResult> {
  const startedAt = Date.now();
  const listed = listProjectFiles(projectName);
  if (!listed.ok) {
    return {
      ok: false,
      mode: 'tests',
      exitCode: 1,
      stdout: '',
      stderr: listed.error,
      durationMs: Date.now() - startedAt,
    };
  }
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) {
    return {
      ok: false,
      mode: 'tests',
      exitCode: 1,
      stdout: '',
      stderr: proj.error,
      durationMs: Date.now() - startedAt,
    };
  }

  const testFiles = listed.files.filter((f) => isTestFilePath(f.path)).map((f) => f.path);
  if (testFiles.length === 0) {
    return {
      ok: false,
      mode: 'tests',
      exitCode: 1,
      stdout: '',
      stderr: 'No *.test.ts / *.test.js test files found in this project. Ask VSmart AI to add unit tests!',
      durationMs: Date.now() - startedAt,
      testFiles: [],
    };
  }

  const absTestPaths = testFiles.map((rel) => path.join(proj.absDir, rel));
  const hasTsTests = testFiles.some((f) => f.endsWith('.ts'));
  const tsxCli = hasTsTests ? getLocalTsxCliPath() : null;

  if (hasTsTests && !tsxCli) {
    return {
      ok: false,
      mode: 'tests',
      exitCode: 1,
      stdout: '',
      stderr: 'TypeScript test runner (tsx) is unavailable on host.',
      durationMs: Date.now() - startedAt,
      testFiles,
    };
  }

  const args = hasTsTests && tsxCli ? [tsxCli, '--test', ...absTestPaths] : ['--test', ...absTestPaths];

  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, args, {
      cwd: proj.absDir,
      timeout: TEST_TIMEOUT_MS,
      maxBuffer: RUN_MAX_BUFFER,
      env: buildScrubbedEnv(proj.absDir),
      windowsHide: true,
    });
    return {
      ok: true,
      mode: 'tests',
      exitCode: 0,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      durationMs: Date.now() - startedAt,
      testFiles,
    };
  } catch (err) {
    const execErr = err as { code?: number | string; stdout?: string; stderr?: string; message?: string; killed?: boolean };
    return {
      ok: false,
      mode: 'tests',
      exitCode: typeof execErr.code === 'number' ? execErr.code : 1,
      stdout: execErr.stdout?.trim() ?? '',
      stderr: execErr.killed
        ? `Tests timed out after ${TEST_TIMEOUT_MS / 1000}s.`
        : (execErr.stderr?.trim() || execErr.message || 'Test run failed.'),
      durationMs: Date.now() - startedAt,
      testFiles,
    };
  }
}

/**
 * Safely runs a project's JS/TS script or runs syntax verification across project files.
 */
export async function runProjectSafely(params: {
  projectName: string;
  mode?: 'run' | 'syntax_check' | 'tests';
  entryFile?: string;
}): Promise<ProjectRunResult> {
  if (params.mode === 'tests') {
    return runProjectTestsSafely(params.projectName);
  }

  const startedAt = Date.now();
  const listed = listProjectFiles(params.projectName);
  if (!listed.ok) {
    return {
      ok: false,
      mode: 'syntax_check',
      exitCode: 1,
      stdout: '',
      stderr: listed.error,
      durationMs: Date.now() - startedAt,
    };
  }

  const proj = resolveProjectDir(params.projectName);
  if (!proj.ok) {
    return {
      ok: false,
      mode: 'syntax_check',
      exitCode: 1,
      stdout: '',
      stderr: proj.error,
      durationMs: Date.now() - startedAt,
    };
  }

  // Mode 1: Syntax verification across all JS/TS/JSX/TSX/JSON files in project
  if (params.mode === 'syntax_check') {
    const checks: Array<{ file: string; ok: boolean; error?: string }> = [];
    for (const f of listed.files) {
      if (!/\.(ts|tsx|js|jsx|mjs|json)$/i.test(f.path)) continue;
      const abs = path.join(proj.absDir, f.path);
      const code = fs.readFileSync(abs, 'utf8');
      if (f.extension === '.json') {
        try {
          JSON.parse(code);
          checks.push({ file: f.path, ok: true });
        } catch (err) {
          checks.push({
            file: f.path,
            ok: false,
            error: err instanceof Error ? err.message : 'Invalid JSON',
          });
        }
        continue;
      }

      const loader =
        f.extension === '.mjs'
          ? 'js'
          : (f.extension.slice(1) as 'ts' | 'tsx' | 'js' | 'jsx');
      try {
        await esbuildTransform(code, { loader, sourcefile: f.path });
        checks.push({ file: f.path, ok: true });
      } catch (err) {
        checks.push({
          file: f.path,
          ok: false,
          error: err instanceof Error ? err.message : 'Syntax error',
        });
      }
    }

    const allOk = checks.every((c) => c.ok);
    const stdout = checks.length === 0
      ? 'No JS/TS/JSON files to syntax-check (static HTML/CSS project).'
      : checks.map((c) => (c.ok ? `✓ ${c.file}` : `✗ ${c.file}: ${c.error}`)).join('\n');

    return {
      ok: allOk,
      mode: 'syntax_check',
      exitCode: allOk ? 0 : 1,
      stdout,
      stderr: allOk ? '' : 'One or more files contain syntax errors.',
      durationMs: Date.now() - startedAt,
      checks,
    };
  }

  // Mode 2: Execute a JS/TS entry file inside the project sandbox
  const targetEntry = params.entryFile?.trim() || listed.project.entryScript;
  if (!targetEntry) {
    return {
      ok: false,
      mode: 'node',
      exitCode: 1,
      stdout: '',
      stderr: listed.project.hasHtmlPreview
        ? 'This is a browser web project (index.html). Open Live Preview to run it interactively.'
        : 'No runnable .js, .mjs, or .ts entry file found in this project.',
      durationMs: Date.now() - startedAt,
    };
  }

  const resolvedEntry = resolveProjectFilePath(proj.projectName, targetEntry);
  if (!resolvedEntry.ok) {
    return {
      ok: false,
      mode: 'node',
      exitCode: 1,
      stdout: '',
      stderr: resolvedEntry.error,
      durationMs: Date.now() - startedAt,
    };
  }

  if (!fs.existsSync(resolvedEntry.absPath)) {
    return {
      ok: false,
      mode: 'node',
      entryFile: resolvedEntry.relInProject,
      exitCode: 1,
      stdout: '',
      stderr: `Entry file "${resolvedEntry.relInProject}" not found.`,
      durationMs: Date.now() - startedAt,
    };
  }

  const ext = path.extname(resolvedEntry.absPath).toLowerCase();
  if (!['.js', '.mjs', '.cjs', '.ts'].includes(ext)) {
    return {
      ok: false,
      mode: 'node',
      entryFile: resolvedEntry.relInProject,
      exitCode: 1,
      stdout: '',
      stderr: `Cannot execute "${ext}" files directly. Supported runnable types: .js, .mjs, .cjs, .ts (use Live Preview for .html).`,
      durationMs: Date.now() - startedAt,
    };
  }

  const execBin = process.execPath;
  let execArgs: string[] = [resolvedEntry.absPath];
  let runMode: 'node' | 'tsx' = 'node';

  if (ext === '.ts') {
    const tsxCli = getLocalTsxCliPath();
    if (tsxCli) {
      execArgs = [tsxCli, resolvedEntry.absPath];
      runMode = 'tsx';
    } else {
      return {
        ok: false,
        mode: 'tsx',
        entryFile: resolvedEntry.relInProject,
        exitCode: 1,
        stdout: '',
        stderr: 'TypeScript runner (tsx) not available on host.',
        durationMs: Date.now() - startedAt,
      };
    }
  }

  try {
    const { stdout, stderr } = await execFileAsync(execBin, execArgs, {
      cwd: proj.absDir,
      timeout: RUN_TIMEOUT_MS,
      maxBuffer: RUN_MAX_BUFFER,
      env: buildScrubbedEnv(proj.absDir),
      windowsHide: true,
    });
    return {
      ok: true,
      mode: runMode,
      entryFile: resolvedEntry.relInProject,
      exitCode: 0,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    const execErr = err as { code?: number | string; stdout?: string; stderr?: string; message?: string; killed?: boolean };
    const stderrText = execErr.killed
      ? `Execution timed out after ${RUN_TIMEOUT_MS / 1000}s.`
      : (execErr.stderr?.trim() || execErr.message || 'Execution failed.');
    return {
      ok: false,
      mode: runMode,
      entryFile: resolvedEntry.relInProject,
      exitCode: typeof execErr.code === 'number' ? execErr.code : 1,
      stdout: execErr.stdout?.trim() ?? '',
      stderr: stderrText,
      durationMs: Date.now() - startedAt,
    };
  }
}

/**
 * Exports a project either as a portable single-file HTML bundle (inlining local CSS & JS)
 * or a JSON project archive containing all source files.
 */
export function exportProjectBundle(projectName: string, format: 'html' | 'json' = 'json'):
  | { ok: true; filename: string; mimeType: string; content: string }
  | { ok: false; error: string } {
  const listed = listProjectFiles(projectName);
  if (!listed.ok) return listed;
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;

  if (format === 'html' && listed.project.hasHtmlPreview) {
    const indexRead = readProjectFile(proj.projectName, 'index.html');
    if (indexRead.ok) {
      let bundled = indexRead.content;

      // Inline local <link rel="stylesheet" href="...">
      bundled = bundled.replace(
        /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
        (fullTag, href: string) => {
          if (/^(https?:|\/\/)/i.test(href)) return fullTag;
          const css = readProjectFile(proj.projectName, href.split('?')[0]);
          if (!css.ok) return fullTag;
          return `<style>\n${css.content}\n</style>`;
        }
      );

      // Inline local <script src="..."></script>
      bundled = bundled.replace(
        /<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
        (fullTag, src: string) => {
          if (/^(https?:|\/\/)/i.test(src)) return fullTag;
          const js = readProjectFile(proj.projectName, src.split('?')[0]);
          if (!js.ok) return fullTag;
          const safeJs = js.content.replace(/<\/script>/gi, '<\\/script>');
          return `<script>\n${safeJs}\n</script>`;
        }
      );

      return {
        ok: true,
        filename: `${proj.projectName}.html`,
        mimeType: 'text/html; charset=utf-8',
        content: bundled,
      };
    }
  }

  const filesPayload: Array<{ path: string; content: string }> = [];
  for (const f of listed.files) {
    const res = readProjectFile(proj.projectName, f.path);
    if (res.ok) {
      filesPayload.push({ path: res.path, content: res.content });
    }
  }

  return {
    ok: true,
    filename: `${proj.projectName}-bundle.json`,
    mimeType: 'application/json; charset=utf-8',
    content: JSON.stringify(
      {
        projectName: proj.projectName,
        exportedAt: new Date().toISOString(),
        files: filesPayload,
      },
      null,
      2
    ),
  };
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  return {
    dosTime: ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f),
    dosDate: (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
  };
}

function buildZipBuffer(entries: Array<{ path: string; data: Buffer; mtime?: Date }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.path.replace(/^\/+/, '').replace(/\\/g, '/');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const raw = entry.data;
    const checksum = crc32(raw);
    const deflated = deflateRawSync(raw);
    const useDeflate = deflated.length < raw.length;
    const compressed = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const { dosTime, dosDate } = toDosDateTime(entry.mtime ?? new Date());
    const flags = 0x0800; // UTF-8 filename encoding

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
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
    centralHeader.writeUInt32LE(0x02014b50, 0);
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
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

/**
 * Exports the entire project directory as a standards-compliant .zip archive (including nested folders & binary assets).
 */
export function exportProjectZip(projectName: string):
  | { ok: true; filename: string; mimeType: string; buffer: Buffer; fileCount: number }
  | { ok: false; error: string } {
  const listed = listProjectFiles(projectName);
  if (!listed.ok) return listed;
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;

  const entries: Array<{ path: string; data: Buffer; mtime?: Date }> = [];
  for (const f of listed.files) {
    const resolved = resolveProjectFilePath(proj.projectName, f.path);
    if (!resolved.ok || !fs.existsSync(resolved.absPath)) continue;
    const stat = fs.statSync(resolved.absPath);
    if (!stat.isFile()) continue;
    entries.push({
      path: `${proj.projectName}/${f.path}`,
      data: fs.readFileSync(resolved.absPath),
      mtime: stat.mtime,
    });
  }

  return {
    ok: true,
    filename: `${proj.projectName}.zip`,
    mimeType: 'application/zip',
    buffer: buildZipBuffer(entries),
    fileCount: entries.length,
  };
}

const PREVIEW_MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

export function getPreviewMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return PREVIEW_MIME_TYPES[ext] ?? 'application/octet-stream';
}
