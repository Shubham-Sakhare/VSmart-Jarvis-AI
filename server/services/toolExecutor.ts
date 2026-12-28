import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import * as cheerio from 'cheerio';
import { transform as esbuildTransform } from 'esbuild';
import type { AppChoiceOption, PendingConfirmation, ToolExecutionResult } from '../../shared/types.ts';
import {
  analyzeDevEnvironment,
  openFileInDetectedEditor,
  openProjectInDetectedEditor,
  streamWriteFileVisibly,
} from './codeEditorService.ts';
import {
  getProjectContext,
  getSessionContext,
  resolvePreferredApp,
  setPreferredApp,
  updateSessionContext,
} from './contextManager.ts';
import { filterEnvironmentReport } from './environmentAnalyzer.ts';
import { diagnoseToolFailure } from './errorDiagnostics.ts';
import { getGeminiClient, isGeminiConfigured } from './geminiClient.ts';
import { saveMemory } from './memoryManager.ts';
import { createProjectSnapshot } from './projectSnapshotService.ts';
import {
  deepAuditProject,
  deleteProjectSafely,
  listProjectFiles,
  listProjects,
  patchProjectFile,
  runProjectSafely,
  runProjectTestsSafely,
  scaffoldProjectFiles,
  searchCodebase,
} from './projectStudioService.ts';
import { readStore, resolveSandboxPath, WORKSPACE_ROOT, writeStore } from './store.ts';
import {
  discoverInstalledSystemApps,
  launchDiscoveredSystemApp,
} from './systemAppsService.ts';
import {
  deleteSystemPath,
  listSystemFolder,
  revealInSystemFileManager,
} from './systemFsService.ts';
import { buildSystemBriefing, getLiveSystemTelemetry } from './systemBriefing.ts';
import {
  checkDangerousCommand,
  listListeningPortsAndProcesses,
  probeLocalServer,
  runSafeSystemCommand,
  startLocalProjectServer,
  stopLocalProjectServer,
} from './systemDiagnosticsService.ts';
import { getToolDefinition } from './toolRegistry.ts';
import { performQuotaSafeWebSearch } from './webSearchService.ts';

const execFileAsync = promisify(execFile);

function extractBasicPdfText(buffer: Buffer): string {
  // Lightweight readable text extraction for plain/ASCII PDF text operators
  const latin = buffer.toString('latin1');
  const matches: string[] = [];
  const parenRegex = /\(([^()\\]{2,200})\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = parenRegex.exec(latin)) !== null) {
    const cleaned = m[1].replace(/[^\x20-\x7E\n]/g, ' ').trim();
    if (cleaned.length > 1) matches.push(cleaned);
  }
  return matches.join(' ').trim();
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '').trim();
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower === '::'
  ) {
    return true;
  }
  // Block IPv6 private/ULA/link-local and IPv4-mapped loopback/private addresses
  if (
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80:') ||
    lower.startsWith('::ffff:')
  ) {
    const mappedV4 = lower.startsWith('::ffff:') ? lower.slice(7) : '';
    if (!mappedV4) return true;
    return isPrivateOrLocalHostname(mappedV4);
  }
  // Block single-integer decimal (e.g. 2130706433) or hex (e.g. 0x7f000001) IP obfuscations
  if (/^\d+$/.test(lower) || /^0x[0-9a-f]+$/i.test(lower)) {
    return true;
  }
  // Block octal-style dotted IPv4 components (e.g. 0177.0.0.1)
  if (/^0\d+\./.test(lower) || /\.0\d+/.test(lower)) {
    return true;
  }
  if (lower.startsWith('10.') || lower.startsWith('127.') || lower.startsWith('192.168.') || lower.startsWith('169.254.') || lower.startsWith('0.')) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(lower);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  const match100 = /^100\.(\d+)\./.exec(lower);
  if (match100) {
    const second = Number(match100[1]);
    if (second >= 64 && second <= 127) return true;
  }
  return false;
}

function buildConfirmationMeta(toolName: string, args: Record<string, unknown>): { reason: string; impact: string } {
  if (toolName === 'delete_file') {
    return {
      reason: 'Permanent file/folder deletion requires explicit user approval.',
      impact: `Deletes "${String(args.filePath ?? '')}" permanently.`,
    };
  }
  if (toolName === 'delete_project') {
    return {
      reason: 'प्रोजेक्ट को हमेशा के लिए हटाने से पहले आपकी अनुमति ज़रूरी है।',
      impact: `Permanently deletes entire project folder "Projects/${String(args.projectName ?? '')}".`,
    };
  }
  if (toolName === 'organize_files') {
    return {
      reason: 'Moving multiple files into categorized folders changes directory structure.',
      impact: `Moves files inside "${String(args.directory ?? 'Downloads')}" into subfolders.`,
    };
  }
  if (toolName === 'run_approved_dev_command') {
    return {
      reason: 'Running workspace developer checks executes a local process.',
      impact: `Runs allowlisted command "${String(args.presetCommand ?? '')}" in "${String(args.projectPath ?? '')}".`,
    };
  }
  if (toolName === 'run_system_command') {
    const scope = args.projectName ? `Projects/${String(args.projectName)}` : 'workspace root';
    return {
      reason: 'Executing a terminal/system command requires explicit user approval.',
      impact: `Runs "${String(args.command ?? '')}" inside ${scope}.`,
    };
  }
  if (toolName === 'start_local_server') {
    const proj = args.projectName ? String(args.projectName) : 'latest HTML project';
    const cmd = args.command
      ? String(args.command)
      : `Built-in Node static HTTP server on Projects/${proj}`;
    const portHint = args.port ? ` (port ${String(args.port)})` : '';
    return {
      reason: 'लोकल सर्वर शुरू करने और पोर्ट खोलने से पहले आपकी अनुमति ज़रूरी है।',
      impact: `CMD: ${cmd}${portHint} — फिर लाइव लिंक वेरीफाई करके ब्राउज़र में खोला जाएगा।`,
    };
  }
  if (toolName === 'stop_local_server') {
    return {
      reason: 'चल रहे लोकल सर्वर को बंद करने से पहले आपकी अनुमति ज़रूरी है।',
      impact: `Stops managed local server "${String(args.target ?? '')}".`,
    };
  }
  return {
    reason: 'This action modifies files or system state.',
    impact: `Executes ${toolName}.`,
  };
}

export async function executeTool(params: {
  toolName: string;
  rawArgs: Record<string, unknown>;
  bypassConfirmation?: boolean;
  isElectronRuntime?: boolean;
  sessionId?: string;
}): Promise<ToolExecutionResult> {
  const startedAt = Date.now();
  const def = getToolDefinition(params.toolName);

  if (!def) {
    return {
      ok: false,
      toolName: params.toolName,
      status: 'failed',
      summary: `Blocked: "${params.toolName}" is not in the allowlisted tool registry.`,
      verified: false,
      durationMs: Date.now() - startedAt,
    };
  }

  const parsed = def.schema.safeParse(params.rawArgs);
  if (!parsed.success) {
    return {
      ok: false,
      toolName: params.toolName,
      status: 'failed',
      summary: `Invalid arguments for ${params.toolName}: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      verified: false,
      durationMs: Date.now() - startedAt,
    };
  }

  const args = parsed.data;

  // Block catastrophic shell patterns immediately even before creating a confirmation prompt
  if (
    def.name === 'run_system_command' ||
    (def.name === 'start_local_server' && typeof args.command === 'string' && args.command.trim())
  ) {
    const safety = checkDangerousCommand(String(args.command ?? ''));
    if (!safety.safe) {
      return failResult(def.name, safety.reason ?? 'Command blocked by safety policy.', startedAt, {
        command: args.command,
        blocked: true,
      });
    }
  }

  // Confirmation Gate for sensitive/destructive tools
  if (def.requiresConfirmation && !params.bypassConfirmation) {
    const confirmationId = `conf_${randomUUID().slice(0, 8)}`;
    const meta = buildConfirmationMeta(def.name, args);
    const pending: PendingConfirmation = {
      id: confirmationId,
      toolName: def.name,
      args,
      reason: meta.reason,
      impact: meta.impact,
      createdAt: new Date().toISOString(),
    };
    const store = readStore();
    store.pendingConfirmations[confirmationId] = pending;
    writeStore(store);

    return {
      ok: false,
      toolName: def.name,
      status: 'requires_confirmation',
      summary: `Confirmation required: ${meta.impact}`,
      data: { confirmation: pending },
      verified: false,
      durationMs: Date.now() - startedAt,
      confirmationId,
    };
  }

  try {
    switch (def.name) {
      case 'list_files': {
        const resolved = resolveSandboxPath(String(args.directory ?? '.'));
        if (!resolved.ok) {
          return failResult(def.name, resolved.error, startedAt);
        }
        if (!fs.existsSync(resolved.absPath)) {
          return failResult(def.name, `Directory "${resolved.relPath}" does not exist in workspace.`, startedAt);
        }
        const entries = fs.readdirSync(resolved.absPath, { withFileTypes: true }).map((entry) => {
          const full = path.join(resolved.absPath, entry.name);
          const stat = fs.statSync(full);
          return {
            name: entry.name,
            path: path.posix.join(resolved.relPath === '.' ? '' : resolved.relPath, entry.name),
            type: entry.isDirectory() ? 'directory' : 'file',
            sizeBytes: stat.size,
            modifiedAt: stat.mtime.toISOString(),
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

      case 'search_files': {
        const resolved = resolveSandboxPath(String(args.directory ?? '.'));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        const q = String(args.query).toLowerCase();
        const matches: Array<{ path: string; matchType: 'filename' | 'content'; snippet?: string }> = [];

        const walk = (dirAbs: string, relBase: string) => {
          if (!fs.existsSync(dirAbs)) return;
          for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
            const abs = path.join(dirAbs, entry.name);
            const rel = relBase === '.' ? entry.name : `${relBase}/${entry.name}`;
            if (entry.isDirectory()) {
              walk(abs, rel);
            } else {
              if (entry.name.toLowerCase().includes(q)) {
                matches.push({ path: rel, matchType: 'filename' });
              } else if (/\.(txt|md|csv|json|ts|tsx|js|py)$/i.test(entry.name)) {
                const content = fs.readFileSync(abs, 'utf8');
                const idx = content.toLowerCase().indexOf(q);
                if (idx >= 0) {
                  matches.push({
                    path: rel,
                    matchType: 'content',
                    snippet: content.slice(Math.max(0, idx - 40), idx + 120).replace(/\s+/g, ' '),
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

      case 'read_document': {
        const resolved = resolveSandboxPath(String(args.filePath));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        if (!fs.existsSync(resolved.absPath)) {
          return failResult(def.name, `File "${resolved.relPath}" not found in workspace.`, startedAt);
        }
        const stat = fs.statSync(resolved.absPath);
        if (stat.isDirectory()) {
          return failResult(def.name, `"${resolved.relPath}" is a directory, not a file.`, startedAt);
        }

        const ext = path.extname(resolved.absPath).toLowerCase();
        let text = '';

        if (ext === '.pdf') {
          const buf = fs.readFileSync(resolved.absPath);
          text = extractBasicPdfText(buf);
          if (text.length < 30 && isGeminiConfigured()) {
            const ai = getGeminiClient();
            const pdfRes = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: {
                parts: [
                  { inlineData: { mimeType: 'application/pdf', data: buf.toString('base64') } },
                  { text: 'Extract the full readable text and key facts from this PDF document cleanly.' },
                ],
              },
            });
            text = pdfRes.text ?? '';
          }
          if (!text) {
            return failResult(def.name, 'Could not extract readable text from this PDF.', startedAt);
          }
        } else {
          text = fs.readFileSync(resolved.absPath, 'utf8');
        }

        let filteredLines: string[] | undefined;
        if (args.searchQuery) {
          const q = String(args.searchQuery).toLowerCase();
          filteredLines = text
            .split('\n')
            .filter((line) => line.toLowerCase().includes(q))
            .slice(0, 30);
        }

        const truncated = text.length > 14000 ? `${text.slice(0, 14000)}\n...[truncated]` : text;
        return okResult(
          def.name,
          `Read "${resolved.relPath}" (${stat.size} bytes).`,
          {
            filePath: resolved.relPath,
            sizeBytes: stat.size,
            extension: ext,
            content: truncated,
            filteredLines,
          },
          startedAt
        );
      }

      case 'create_folder': {
        const resolved = resolveSandboxPath(String(args.folderPath));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        fs.mkdirSync(resolved.absPath, { recursive: true });
        return okResult(def.name, `Created folder "${resolved.relPath}".`, { folderPath: resolved.relPath }, startedAt);
      }

      case 'write_file': {
        const resolved = resolveSandboxPath(String(args.filePath));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        const projMatch = /^Projects\/([^/]+)\//i.exec(resolved.relPath);
        if (projMatch) {
          createProjectSnapshot(projMatch[1], `AI write: ${resolved.relPath.split('/').slice(2).join('/')}`);
        }
        fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
        const rawContent = String(args.content);
        fs.writeFileSync(resolved.absPath, rawContent, 'utf8');
        const verifiedSize = fs.statSync(resolved.absPath).size;
        const previewLimit = 12_000;
        return okResult(
          def.name,
          `Wrote "${resolved.relPath}" (${verifiedSize} bytes verified on disk).`,
          {
            filePath: resolved.relPath,
            sizeBytes: verifiedSize,
            contentPreview: rawContent.slice(0, previewLimit),
            lineCount: rawContent.split(/\r?\n/).length,
            truncated: rawContent.length > previewLimit,
          },
          startedAt
        );
      }

      case 'rename_or_move_file': {
        const src = resolveSandboxPath(String(args.sourcePath));
        const dst = resolveSandboxPath(String(args.destinationPath));
        if (!src.ok) return failResult(def.name, src.error, startedAt);
        if (!dst.ok) return failResult(def.name, dst.error, startedAt);
        if (!fs.existsSync(src.absPath)) {
          return failResult(def.name, `Source "${src.relPath}" does not exist.`, startedAt);
        }
        fs.mkdirSync(path.dirname(dst.absPath), { recursive: true });
        fs.renameSync(src.absPath, dst.absPath);
        return okResult(
          def.name,
          `Moved "${src.relPath}" to "${dst.relPath}".`,
          { sourcePath: src.relPath, destinationPath: dst.relPath },
          startedAt
        );
      }

      case 'delete_file': {
        const rawTarget = String(args.filePath ?? '').trim();
        const resolved = resolveSandboxPath(rawTarget);
        if (resolved.ok && fs.existsSync(resolved.absPath)) {
          const stat = fs.statSync(resolved.absPath);
          if (stat.isDirectory()) {
            fs.rmSync(resolved.absPath, { recursive: true, force: false });
          } else {
            fs.unlinkSync(resolved.absPath);
          }
          return okResult(def.name, `Deleted "${resolved.relPath}".`, { filePath: resolved.relPath }, startedAt);
        }
        // Fallback to safe real user PC paths (Desktop/..., Downloads/..., Documents/..., ~/...)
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

      case 'delete_project': {
        const targetName = String(args.projectName ?? '').trim();
        const deleted = deleteProjectSafely(targetName);
        if (!deleted.ok) {
          return failResult(def.name, deleted.error, startedAt);
        }
        // Clear activeProjectName if we just deleted it
        const sess = getSessionContext(params.sessionId);
        if (sess.activeProjectName?.toLowerCase() === deleted.projectName.toLowerCase()) {
          updateSessionContext(params.sessionId, { activeProjectName: '' });
        }
        return okResult(
          def.name,
          `Project "${deleted.projectName}" (${deleted.relDir}) has been permanently deleted.`,
          { projectName: deleted.projectName, relDir: deleted.relDir, deleted: true },
          startedAt
        );
      }

      case 'list_system_folder': {
        const folderRes = listSystemFolder(String(args.folder ?? 'Desktop'));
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

      case 'reveal_in_file_manager': {
        const revealed = revealInSystemFileManager(String(args.targetPath ?? 'Projects'));
        if (!revealed.ok) {
          if (revealed.desktopBridgeRequired) {
            return {
              ok: false,
              toolName: def.name,
              status: 'desktop_bridge_required',
              summary: revealed.message,
              data: { targetPath: revealed.displayPath ?? args.targetPath, electronAction: 'reveal_path' },
              verified: false,
              durationMs: Date.now() - startedAt,
            };
          }
          return failResult(def.name, revealed.message, startedAt);
        }
        return okResult(
          def.name,
          revealed.message,
          { targetPath: revealed.displayPath, electronAction: 'reveal_path' },
          startedAt
        );
      }

      case 'organize_files': {
        const resolved = resolveSandboxPath(String(args.directory ?? 'Downloads'));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        if (!fs.existsSync(resolved.absPath)) {
          return failResult(def.name, `Directory "${resolved.relPath}" not found.`, startedAt);
        }
        const entries = fs.readdirSync(resolved.absPath, { withFileTypes: true }).filter((e) => e.isFile());
        const moved: Array<{ file: string; bucket: string }> = [];

        for (const entry of entries) {
          const ext = path.extname(entry.name).toLowerCase();
          let bucket = 'Other';
          if (['.pdf', '.md', '.txt', '.docx'].includes(ext)) bucket = 'Documents';
          else if (['.csv', '.json', '.xlsx'].includes(ext)) bucket = 'Data';
          else if (['.ts', '.tsx', '.js', '.py'].includes(ext)) bucket = 'Code';

          const bucketDir = path.join(resolved.absPath, bucket);
          fs.mkdirSync(bucketDir, { recursive: true });
          fs.renameSync(path.join(resolved.absPath, entry.name), path.join(bucketDir, entry.name));
          moved.push({ file: entry.name, bucket });
        }

        return okResult(
          def.name,
          `Organized ${moved.length} file(s) inside "${resolved.relPath}".`,
          { directory: resolved.relPath, moved },
          startedAt
        );
      }

      case 'inspect_project_errors': {
        const resolved = resolveSandboxPath(String(args.projectPath ?? 'Projects/vsmart-demo-api'));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        if (!fs.existsSync(resolved.absPath)) {
          return failResult(def.name, `Project directory "${resolved.relPath}" not found.`, startedAt);
        }

        const findings: Array<{ file: string; line: number; severity: 'error' | 'warning'; message: string }> = [];
        const fileContents: Record<string, string> = {};

        const inspectDir = async (dirAbs: string, relBase: string) => {
          for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
            const abs = path.join(dirAbs, entry.name);
            const rel = `${relBase}/${entry.name}`;
            if (entry.isDirectory() && entry.name !== 'node_modules') {
              await inspectDir(abs, rel);
            } else if (/\.(ts|tsx|js|jsx)$/i.test(entry.name)) {
              const code = fs.readFileSync(abs, 'utf8');
              fileContents[rel] = code;

              // 1. Real TypeScript/JS syntax check via esbuild
              const ext = path.extname(entry.name).slice(1).toLowerCase() as 'ts' | 'tsx' | 'js' | 'jsx';
              try {
                await esbuildTransform(code, { loader: ext, sourcefile: entry.name });
              } catch (err) {
                const e = err as { errors?: Array<{ location?: { line?: number }; text?: string }>; message?: string };
                if (e.errors?.length) {
                  for (const diag of e.errors) {
                    findings.push({
                      file: rel,
                      line: diag.location?.line ?? 1,
                      severity: 'error',
                      message: diag.text ?? 'Syntax error',
                    });
                  }
                } else {
                  findings.push({
                    file: rel,
                    line: 1,
                    severity: 'error',
                    message: e.message ?? 'Parse error',
                  });
                }
              }

              // 2. Common runtime bug static checks (e.g., off-by-one <= .length)
              const lines = code.split('\n');
              lines.forEach((lineText, idx) => {
                if (/<=\s*[a-zA-Z0-9_$.]+\.length\b/.test(lineText)) {
                  findings.push({
                    file: rel,
                    line: idx + 1,
                    severity: 'error',
                    message: 'Potential off-by-one out-of-bounds loop condition (`<= .length`). Use `< .length`.',
                  });
                }
                if (/taxRatePercent\b/.test(lineText) && /\*\s*taxRatePercent\b/.test(lineText) && !/\/\s*100/.test(lineText)) {
                  findings.push({
                    file: rel,
                    line: idx + 1,
                    severity: 'warning',
                    message: 'Percentage value `taxRatePercent` multiplied without dividing by 100.',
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

      case 'run_approved_dev_command': {
        const resolved = resolveSandboxPath(String(args.projectPath ?? 'Projects/vsmart-demo-api'));
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        const preset = String(args.presetCommand);

        if (preset === 'syntax_check') {
          const jsTsFiles = fs
            .readdirSync(resolved.absPath)
            .filter((f) => /\.(ts|tsx|js|mjs)$/i.test(f));
          const checks: Array<{ file: string; ok: boolean; error?: string }> = [];
          for (const f of jsTsFiles) {
            const abs = path.join(resolved.absPath, f);
            const code = fs.readFileSync(abs, 'utf8');
            const ext = path.extname(f).slice(1).toLowerCase();
            const loader = ext === 'mjs' ? 'js' : (ext as 'ts' | 'tsx' | 'js');
            try {
              await esbuildTransform(code, { loader, sourcefile: f });
              checks.push({ file: f, ok: true });
            } catch (err) {
              checks.push({
                file: f,
                ok: false,
                error: err instanceof Error ? err.message : 'Syntax error',
              });
            }
          }
          const allOk = checks.every((c) => c.ok);
          return okResult(
            def.name,
            allOk
              ? `Syntax verification passed for ${checks.length} file(s) in "${resolved.relPath}".`
              : `Syntax verification found issues in "${resolved.relPath}".`,
            { checks, allOk },
            startedAt
          );
        }

        if (preset === 'git_status') {
          const { stdout, stderr } = await execFileAsync('git', ['status', '--short'], {
            cwd: WORKSPACE_ROOT,
            timeout: 4000,
          }).catch((e: Error) => ({ stdout: '', stderr: e.message }));
          return okResult(
            def.name,
            stderr ? `Git status unavailable: ${stderr}` : `Git status checked cleanly.`,
            { stdout: stdout.trim(), stderr: stderr.trim() },
            startedAt
          );
        }

        if (preset === 'tsc_check') {
          const files = fs
            .readdirSync(resolved.absPath)
            .filter((f) => /\.tsx?$/i.test(f))
            .map((f) => path.join(resolved.absPath, f));
          if (files.length === 0) {
            return okResult(def.name, `No TypeScript files found in "${resolved.relPath}".`, { diagnostics: [] }, startedAt);
          }
          try {
            await execFileAsync('npx', ['tsc', '--noEmit', '--target', 'ES2022', '--module', 'ESNext', '--strict', ...files], {
              cwd: WORKSPACE_ROOT,
              timeout: 12000,
            });
            return okResult(
              def.name,
              `TypeScript strict check passed with 0 errors across ${files.length} file(s).`,
              { diagnostics: [] },
              startedAt
            );
          } catch (err) {
            const e = err as { stdout?: string; stderr?: string; message?: string };
            const output = (e.stdout || e.stderr || e.message || '').trim();
            return okResult(
              def.name,
              `TypeScript check reported diagnostics in "${resolved.relPath}".`,
              { diagnostics: output.split('\n').slice(0, 20) },
              startedAt
            );
          }
        }

        return failResult(def.name, `Unsupported preset command: ${preset}`, startedAt);
      }

      case 'scaffold_project': {
        const files = (args.files as Array<{ path: string; content: string }>) ?? [];
        const targetProjName = String(args.projectName);
        createProjectSnapshot(targetProjName, `Before AI scaffold (${files.length} files)`);
        const scaffolded = scaffoldProjectFiles({
          projectName: targetProjName,
          files,
        });
        if (!scaffolded.ok) {
          return failResult(def.name, scaffolded.error, startedAt);
        }
        updateSessionContext(params.sessionId, {
          activeProjectName: scaffolded.projectName,
        });
        const preferred = resolvePreferredApp(params.sessionId, 'code_editor', scaffolded.projectName);
        const requestedEditorId =
          (typeof args.editorId === 'string' && args.editorId.trim()) ||
          preferred?.appId ||
          'vscode';
        const mainFile =
          scaffolded.writtenFiles.find((f) => /^(index\.html|src\/App\.tsx|app\.js|index\.js|main\.ts|main\.py)$/i.test(f)) ??
          scaffolded.writtenFiles[0];

        // Attempt opening the REAL PC editor immediately when running with a desktop GUI (never hijack to built-in Code Studio)
        let editorLaunch: {
          ok: boolean;
          mode: string;
          editorId: string;
          editorName?: string;
          message: string;
        } | undefined;
        if (requestedEditorId !== 'vsmart_code_studio') {
          const openedProj = await openProjectInDetectedEditor(scaffolded.projectName, requestedEditorId);
          editorLaunch = {
            ok: openedProj.ok,
            mode: openedProj.mode,
            editorId: openedProj.editorId,
            editorName: openedProj.editorName,
            message: openedProj.message,
          };
          if (openedProj.ok && mainFile) {
            const mainFileEntry = files.find(
              (f) => f.path.replace(/^\/+/, '').replace(/\\/g, '/') === mainFile.replace(/\\/g, '/')
            );
            if (mainFileEntry && typeof mainFileEntry.content === 'string') {
              await streamWriteFileVisibly(
                scaffolded.projectName,
                mainFile,
                mainFileEntry.content,
                requestedEditorId
              ).catch(() =>
                openFileInDetectedEditor(scaffolded.projectName, mainFile, requestedEditorId).catch(() => undefined)
              );
            } else {
              await openFileInDetectedEditor(scaffolded.projectName, mainFile, requestedEditorId).catch(() => undefined);
            }
          }
        }

        const previewLimit = 12_000;
        const filePreviews = files.slice(0, 8).map((f) => ({
          path: f.path.replace(/^\/+/, ''),
          content: String(f.content ?? '').slice(0, previewLimit),
          lineCount: String(f.content ?? '').split(/\r?\n/).length,
          truncated: String(f.content ?? '').length > previewLimit,
        }));
        const editorNote =
          editorLaunch?.ok
            ? ` Opened in ${editorLaunch.editorName || editorLaunch.editorId}.`
            : editorLaunch && !editorLaunch.ok
              ? ` (${editorLaunch.message})`
              : '';
        return okResult(
          def.name,
          `Project "${scaffolded.projectName}" created in ${scaffolded.relDir} (${scaffolded.writtenFiles.length} file${scaffolded.writtenFiles.length === 1 ? '' : 's'}${scaffolded.hasHtmlPreview ? ', live preview ready' : ''}).${editorNote}`,
          {
            projectName: scaffolded.projectName,
            relDir: scaffolded.relDir,
            writtenFiles: scaffolded.writtenFiles,
            mainFile,
            hasHtmlPreview: scaffolded.hasHtmlPreview,
            previewUrl: scaffolded.previewUrl,
            editorId: requestedEditorId,
            editorLaunch,
            filePreviews,
          },
          startedAt
        );
      }

      case 'run_project_code': {
        const mode = args.mode === 'run' ? 'run' : 'syntax_check';
        const runRes = await runProjectSafely({
          projectName: String(args.projectName),
          mode,
          entryFile: args.entryFile ? String(args.entryFile) : undefined,
        });
        const cleanName = String(args.projectName).replace(/^Projects[\\/]+/i, '');
        if (!runRes.ok) {
          return {
            ok: false,
            toolName: def.name,
            status: 'failed',
            summary:
              mode === 'syntax_check'
                ? `Syntax check found errors in "${cleanName}": ${runRes.stderr || runRes.stdout}`
                : `Running "${runRes.entryFile ?? cleanName}" exited with code ${runRes.exitCode}: ${runRes.stderr}`,
            data: { projectName: cleanName, ...runRes },
            verified: true,
            durationMs: Date.now() - startedAt,
          };
        }
        return okResult(
          def.name,
          mode === 'syntax_check'
            ? `Syntax check passed cleanly for "${cleanName}" (${runRes.checks?.length ?? 0} file(s)).`
            : `Executed "${runRes.entryFile}" in "${cleanName}" successfully (${runRes.durationMs}ms).`,
          { projectName: cleanName, ...runRes },
          startedAt
        );
      }

      case 'patch_project_file': {
        const targetProj = String(args.projectName);
        const targetFile = String(args.filePath);
        createProjectSnapshot(targetProj, `Before AI patch: ${targetFile}`);
        const patched = patchProjectFile({
          projectName: targetProj,
          filePath: targetFile,
          targetText: String(args.targetText),
          replacementText: String(args.replacementText),
          replaceAll: Boolean(args.replaceAll),
        });
        if (!patched.ok) {
          return failResult(def.name, patched.error, startedAt);
        }
        const replacementPreview = String(args.replacementText ?? '').slice(0, 12_000);
        return okResult(
          def.name,
          `Patched "${patched.path}" in "${patched.projectName}" (${patched.replacements} replacement(s) at line ${patched.startLine}).`,
          {
            ...patched,
            contentPreview: replacementPreview,
            lineCount: replacementPreview.split(/\r?\n/).length,
          },
          startedAt
        );
      }

      case 'search_codebase': {
        const searched = searchCodebase({
          projectName: String(args.projectName),
          query: String(args.query),
          caseSensitive: Boolean(args.caseSensitive),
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

      case 'audit_codebase': {
        const audited = await deepAuditProject(String(args.projectName));
        if (!audited.ok) {
          return failResult(def.name, audited.error, startedAt);
        }
        const rep = audited.report;
        return okResult(
          def.name,
          rep.ok
            ? `Codebase audit passed for "${rep.projectName}" (${rep.totalFiles} files, ${rep.totalLines} lines, 0 errors, ${rep.warningCount} warning(s)).`
            : `Codebase audit found ${rep.errorCount} error(s) and ${rep.warningCount} warning(s) across ${rep.totalFiles} files in "${rep.projectName}".`,
          { projectName: rep.projectName, report: rep },
          startedAt
        );
      }

      case 'run_project_tests': {
        const testRes = await runProjectTestsSafely(String(args.projectName));
        const cleanName = String(args.projectName).replace(/^Projects[\\/]+/i, '');
        if (!testRes.ok) {
          return {
            ok: false,
            toolName: def.name,
            status: 'failed',
            summary: `Tests failed in "${cleanName}": ${testRes.stderr || testRes.stdout.slice(0, 180)}`,
            data: { projectName: cleanName, ...testRes },
            verified: true,
            durationMs: Date.now() - startedAt,
          };
        }
        return okResult(
          def.name,
          `All unit tests passed in "${cleanName}" (${testRes.testFiles?.length ?? 0} test file(s), ${testRes.durationMs}ms).`,
          { projectName: cleanName, ...testRes },
          startedAt
        );
      }

      case 'create_reminder': {
        const store = readStore();
        const item = {
          id: `rem_${randomUUID().slice(0, 8)}`,
          title: String(args.title).trim(),
          dueAt: String(args.dueAt),
          completed: false,
          createdAt: new Date().toISOString(),
        };
        store.reminders.unshift(item);
        writeStore(store);
        return okResult(def.name, `Created reminder: "${item.title}".`, { reminder: item }, startedAt);
      }

      case 'list_reminders': {
        const store = readStore();
        const includeCompleted = Boolean(args.includeCompleted);
        const reminders = includeCompleted ? store.reminders : store.reminders.filter((r) => !r.completed);
        return okResult(def.name, `Retrieved ${reminders.length} reminder(s).`, { reminders }, startedAt);
      }

      case 'create_note': {
        const store = readStore();
        const now = new Date().toISOString();
        const note = {
          id: `note_${randomUUID().slice(0, 8)}`,
          title: String(args.title).trim(),
          content: String(args.content),
          tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
          createdAt: now,
          updatedAt: now,
        };
        store.notes.unshift(note);
        writeStore(store);
        return okResult(def.name, `Saved note "${note.title}".`, { note }, startedAt);
      }

      case 'manage_task': {
        const store = readStore();
        const action = String(args.action);
        if (action === 'list') {
          return okResult(def.name, `Listed ${store.tasks.length} task(s).`, { tasks: store.tasks }, startedAt);
        }
        if (action === 'create') {
          if (!args.title) return failResult(def.name, 'Task title is required when creating a task.', startedAt);
          const task = {
            id: `task_${randomUUID().slice(0, 8)}`,
            title: String(args.title).trim(),
            status: 'todo' as const,
            priority: (args.priority as 'low' | 'medium' | 'high') ?? 'medium',
            createdAt: new Date().toISOString(),
          };
          store.tasks.unshift(task);
          writeStore(store);
          return okResult(def.name, `Added task "${task.title}".`, { task }, startedAt);
        }
        if (action === 'complete') {
          const found = store.tasks.find((t) => t.id === args.taskId || t.title.toLowerCase().includes(String(args.title ?? '').toLowerCase()));
          if (!found) return failResult(def.name, 'Matching task not found.', startedAt);
          found.status = 'done';
          writeStore(store);
          return okResult(def.name, `Marked task "${found.title}" as done.`, { task: found }, startedAt);
        }
        return failResult(def.name, `Unknown task action: ${action}`, startedAt);
      }

      case 'prepare_email': {
        const slug = String(args.subject)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .slice(0, 32);
        const draftPath = `Documents/email_draft_${slug || 'message'}.txt`;
        const resolved = resolveSandboxPath(draftPath);
        if (!resolved.ok) return failResult(def.name, resolved.error, startedAt);
        const content = `To: ${String(args.to)}\nSubject: ${String(args.subject)}\nStatus: Draft Ready for Review\n\n${String(args.body)}\n`;
        fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
        fs.writeFileSync(resolved.absPath, content, 'utf8');
        return okResult(
          def.name,
          `Prepared email draft to ${String(args.to)} and saved to "${resolved.relPath}".`,
          { draftPath: resolved.relPath, to: args.to, subject: args.subject, body: args.body },
          startedAt
        );
      }

      case 'web_search': {
        const queryStr = String(args.query ?? '').trim();
        if (!queryStr) {
          return failResult(def.name, 'Search query is required.', startedAt);
        }
        const result = await performQuotaSafeWebSearch(queryStr);
        if (!result.ok || !result.answer) {
          return failResult(
            def.name,
            'लाइव इंटरनेट सर्च से अभी परिणाम नहीं मिल पाए। कृपया थोड़ी देर बाद दोबारा कोशिश करें।',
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

      case 'read_webpage': {
        const MAX_REDIRECTS = 5;
        const MAX_BODY_BYTES = 2 * 1024 * 1024;
        let currentUrl = new URL(String(args.url));
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          let res: Response | null = null;
          for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
            if (!['http:', 'https:'].includes(currentUrl.protocol)) {
              return failResult(def.name, 'Only HTTP/HTTPS URLs are permitted.', startedAt);
            }
            if (isPrivateOrLocalHostname(currentUrl.hostname)) {
              return failResult(def.name, 'Blocked: private or local network URLs cannot be fetched.', startedAt);
            }
            res = await fetch(currentUrl.toString(), {
              signal: controller.signal,
              redirect: 'manual',
              headers: { 'User-Agent': 'VSmartAI-Reader/1.0' },
            });
            if (res.status >= 300 && res.status < 400) {
              const location = res.headers.get('location');
              if (!location) {
                return failResult(def.name, `Redirect response (HTTP ${res.status}) missing Location header.`, startedAt);
              }
              currentUrl = new URL(location, currentUrl);
              continue;
            }
            break;
          }
          if (!res || (res.status >= 300 && res.status < 400)) {
            return failResult(def.name, 'Blocked: too many redirects while fetching webpage.', startedAt);
          }
          if (!res.ok) {
            return failResult(def.name, `Failed to fetch webpage (HTTP ${res.status}).`, startedAt);
          }
          const contentLength = Number(res.headers.get('content-length') || 0);
          if (contentLength > MAX_BODY_BYTES) {
            return failResult(def.name, 'Webpage exceeds the 2 MB safety limit.', startedAt);
          }
          const html = (await res.text()).slice(0, MAX_BODY_BYTES);
          const $ = cheerio.load(html);
          $('script, style, noscript, svg').remove();
          const title = $('title').text().trim();
          const bodyText = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 9000);
          return okResult(
            def.name,
            `Extracted readable text from "${title || currentUrl.hostname}".`,
            { url: currentUrl.toString(), title, content: bodyText },
            startedAt
          );
        } finally {
          clearTimeout(timeout);
        }
      }

      case 'save_memory': {
        const { item, deduplicated } = saveMemory({
          category: args.category as 'profile' | 'preference' | 'project' | 'instruction' | 'app',
          key: String(args.key),
          value: String(args.value),
          approved: true,
        });
        return okResult(
          def.name,
          deduplicated
            ? `Updated existing memory "${item.key}".`
            : `Saved permanent memory "${item.key}".`,
          { memory: item, deduplicated },
          startedAt
        );
      }

      case 'desktop_action': {
        const WEB_APP_URLS: Record<string, string> = {
          youtube: 'https://www.youtube.com',
          google: 'https://www.google.com',
          gmail: 'https://mail.google.com',
          mail: 'https://mail.google.com',
          whatsapp: 'https://web.whatsapp.com',
          github: 'https://github.com',
          spotify: 'https://open.spotify.com',
          chatgpt: 'https://chatgpt.com',
          maps: 'https://maps.google.com',
          'google maps': 'https://maps.google.com',
          drive: 'https://drive.google.com',
          'google drive': 'https://drive.google.com',
          calendar: 'https://calendar.google.com',
          netflix: 'https://www.netflix.com',
          linkedin: 'https://www.linkedin.com',
          instagram: 'https://www.instagram.com',
          twitter: 'https://x.com',
          x: 'https://x.com',
          amazon: 'https://www.amazon.in',
          flipkart: 'https://www.flipkart.com',
          notion: 'https://www.notion.so',
          figma: 'https://www.figma.com',
        };

        const action = String(args.action);
        const rawTarget = String(args.target ?? '').trim();
        const normalizedTarget = rawTarget.toLowerCase();

        if (action === 'open_website' && rawTarget) {
          const rawUrl = rawTarget.startsWith('http')
            ? rawTarget
            : WEB_APP_URLS[normalizedTarget] ?? `https://${rawTarget}`;
          let parsedUrl: URL;
          try {
            parsedUrl = new URL(rawUrl);
          } catch {
            return failResult(def.name, `Invalid website URL: "${rawTarget}".`, startedAt);
          }
          if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
            return failResult(def.name, 'Blocked: only HTTP and HTTPS URLs can be opened.', startedAt);
          }
          return okResult(
            def.name,
            `Opened ${rawTarget} (${parsedUrl.toString()}).`,
            { clientAction: 'open_url', url: parsedUrl.toString(), label: rawTarget },
            startedAt
          );
        }

        if (action === 'open_app' && rawTarget) {
          // 1. Check real installed system apps on this OS first (with synonym matching e.g. "VS Code" -> "Visual Studio Code")
          const APP_SYNONYMS: Record<string, string[]> = {
            vscode: ['visual studio code', 'vs code', 'vscode'],
            'vs code': ['visual studio code', 'vs code', 'vscode'],
            'visual studio code': ['visual studio code', 'vs code', 'vscode'],
            code: ['visual studio code', 'vs code', 'vscode'],
            chrome: ['google chrome', 'chrome'],
            'google chrome': ['google chrome', 'chrome'],
            edge: ['microsoft edge', 'edge'],
            calc: ['calculator', 'calc'],
            calculator: ['calculator', 'calc'],
            explorer: ['file explorer', 'explorer'],
            'file explorer': ['file explorer', 'explorer'],
            paint: ['paint', 'mspaint'],
            'ms paint': ['paint', 'mspaint'],
            cmd: ['command prompt', 'cmd'],
            terminal: ['windows terminal', 'terminal', 'command prompt'],
            settings: ['windows settings', 'settings'],
            taskmgr: ['task manager'],
            'task manager': ['task manager'],
          };
          const candidates = APP_SYNONYMS[normalizedTarget] ?? [normalizedTarget];
          const discovered = discoverInstalledSystemApps(false);
          const matchedLocalApp =
            discovered.apps.find((a) => candidates.includes(a.name.toLowerCase())) ??
            discovered.apps.find((a) => candidates.some((c) => a.name.toLowerCase().includes(c)));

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

          // 2. Fallback to well-known web app URL when in browser mode
          if (!params.isElectronRuntime) {
            const mappedWebUrl =
              WEB_APP_URLS[normalizedTarget] ??
              (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawTarget) ? `https://${rawTarget}` : undefined);

            if (mappedWebUrl) {
              return okResult(
                def.name,
                `Opened ${rawTarget} in browser (${mappedWebUrl}).`,
                { clientAction: 'open_url', url: mappedWebUrl, label: rawTarget },
                startedAt
              );
            }
          }
        }

        if (action === 'type_text' || action === 'type_in_browser') {
          const textToType = typeof args.text === 'string' ? args.text : rawTarget;
          if (!textToType.trim()) {
            return failResult(def.name, 'Text to type is required.', startedAt);
          }
          if (textToType.length > 400) {
            return failResult(def.name, 'Visible typing is limited to 400 characters for safety.', startedAt);
          }
          const windowTitleHint =
            (typeof args.windowTitleHint === 'string' && args.windowTitleHint.trim()) ||
            (action === 'type_in_browser' ? 'Chrome' : undefined);
          const pressEnter = Boolean(args.pressEnter);

          if (!params.isElectronRuntime) {
            const bridgeSummary = `Live visible typing ("${action}") requires the VSmart Electron Desktop app on Windows.`;
            const bridgeData = {
              action,
              text: textToType,
              windowTitleHint,
              pressEnter,
              electronChannel: 'vsmart:visual-type',
            };
            return {
              ok: false,
              toolName: def.name,
              status: 'desktop_bridge_required',
              summary: bridgeSummary,
              data: bridgeData,
              verified: false,
              durationMs: Date.now() - startedAt,
              diagnosis: diagnoseToolFailure(def.name, {
                status: 'desktop_bridge_required',
                summary: bridgeSummary,
                data: bridgeData,
              }),
            };
          }

          return okResult(
            def.name,
            `Typing visibly on screen${windowTitleHint ? ` in ${windowTitleHint}` : ''}: "${textToType.slice(0, 60)}${textToType.length > 60 ? '...' : ''}".`,
            {
              clientAction: 'visual_type',
              text: textToType,
              windowTitleHint,
              pressEnter,
            },
            startedAt
          );
        }

        if (action === 'focus_window') {
          const hint = (typeof args.windowTitleHint === 'string' && args.windowTitleHint.trim()) || rawTarget;
          if (!hint) {
            return failResult(def.name, 'Window title hint is required for focus_window.', startedAt);
          }
          if (!params.isElectronRuntime) {
            const bridgeSummary = `Window focus ("${hint}") requires the VSmart Electron Desktop app on Windows.`;
            const bridgeData = { action, windowTitleHint: hint, electronChannel: 'vsmart:focus-window' };
            return {
              ok: false,
              toolName: def.name,
              status: 'desktop_bridge_required',
              summary: bridgeSummary,
              data: bridgeData,
              verified: false,
              durationMs: Date.now() - startedAt,
              diagnosis: diagnoseToolFailure(def.name, {
                status: 'desktop_bridge_required',
                summary: bridgeSummary,
                data: bridgeData,
              }),
            };
          }
          return okResult(
            def.name,
            `Focusing "${hint}" window on screen.`,
            {
              electronAction: 'focus_window',
              windowTitleHint: hint,
            },
            startedAt
          );
        }

        if (!params.isElectronRuntime) {
          const bridgeSummary = `OS-level "${action}"${rawTarget ? ` (${rawTarget})` : ''} requires the VSmart Electron Desktop runtime (electron/main.ts). In web browser mode, OS binaries and system locks are sandboxed for security.`;
          const bridgeData = { action, target: args.target, value: args.value, electronChannel: 'vsmart:desktop-action' };
          return {
            ok: false,
            toolName: def.name,
            status: 'desktop_bridge_required',
            summary: bridgeSummary,
            data: bridgeData,
            verified: false,
            durationMs: Date.now() - startedAt,
            diagnosis: diagnoseToolFailure(def.name, {
              status: 'desktop_bridge_required',
              summary: bridgeSummary,
              data: bridgeData,
            }),
          };
        }

        return {
          ok: true,
          toolName: def.name,
          status: 'completed',
          summary: `Dispatched Electron desktop action "${action}"${rawTarget ? ` for ${rawTarget}` : ''} (awaiting desktop app confirmation).`,
          data: { electronAction: action, target: args.target, value: args.value },
          verified: false,
          durationMs: Date.now() - startedAt,
        };
      }

      case 'get_system_status': {
        const telemetry = getLiveSystemTelemetry();
        return okResult(
          def.name,
          `System online: ${telemetry.usedRamGb}/${telemetry.totalRamGb} GB RAM (${telemetry.ramUsedPercent}%), ${telemetry.cpuCores} CPU cores, load ${telemetry.loadAvg1m}, uptime ${telemetry.uptimeFormatted}.`,
          { telemetry },
          startedAt
        );
      }

      case 'get_daily_briefing': {
        const briefing = buildSystemBriefing();
        return okResult(
          def.name,
          briefing.spokenSummary,
          { briefing },
          startedAt
        );
      }

      case 'run_routine': {
        const query = String(args.routineNameOrId).trim().toLowerCase();
        const store = readStore();
        const routine = store.routines.find(
          (r) =>
            r.id.toLowerCase() === query ||
            r.name.toLowerCase() === query ||
            r.name.toLowerCase().includes(query) ||
            r.triggerPhrases.some((p) => p.toLowerCase() === query || query.includes(p.toLowerCase()))
        );

        if (!routine) {
          const available = store.routines.map((r) => r.name).join(', ');
          return failResult(
            def.name,
            `Routine "${String(args.routineNameOrId)}" not found. Available routines: ${available || 'none'}.`,
            startedAt
          );
        }

        const stepResults: Array<{
          label: string;
          toolName: string;
          ok: boolean;
          status: ToolExecutionResult['status'];
          summary: string;
          data?: Record<string, unknown>;
        }> = [];
        let clientActionUrl: string | undefined;
        let clientActionLabel: string | undefined;
        let pendingConf: PendingConfirmation | undefined;

        for (const step of routine.steps) {
          if (step.toolName === 'run_routine') {
            stepResults.push({
              label: step.label,
              toolName: step.toolName,
              ok: false,
              status: 'failed',
              summary: 'Skipped nested run_routine to prevent recursion.',
            });
            continue;
          }
          const stepRes = await executeTool({
            toolName: step.toolName,
            rawArgs: step.args ?? {},
            isElectronRuntime: params.isElectronRuntime,
            sessionId: params.sessionId,
          });
          stepResults.push({
            label: step.label,
            toolName: step.toolName,
            ok: stepRes.ok,
            status: stepRes.status,
            summary: stepRes.summary,
            data: stepRes.data,
          });
          if (stepRes.status === 'requires_confirmation' && stepRes.data?.confirmation && !pendingConf) {
            pendingConf = stepRes.data.confirmation as PendingConfirmation;
          }
          if (stepRes.data?.clientAction === 'open_url' && typeof stepRes.data.url === 'string') {
            clientActionUrl = stepRes.data.url;
            clientActionLabel = String(stepRes.data.label ?? routine.name);
          }
        }

        const refreshed = readStore();
        const targetRoutine = refreshed.routines.find((r) => r.id === routine.id);
        if (targetRoutine) {
          targetRoutine.lastRunAt = new Date().toISOString();
          writeStore(refreshed);
        }

        const passedCount = stepResults.filter((s) => s.ok).length;
        const failedCount = stepResults.filter((s) => !s.ok && s.status !== 'requires_confirmation').length;
        const summary = `Executed routine "${routine.name}" (${passedCount}/${stepResults.length} steps succeeded): ${stepResults
          .map((s) => s.summary)
          .join(' ')}`;

        const payload = {
          routineId: routine.id,
          routineName: routine.name,
          passedCount,
          failedCount,
          totalSteps: stepResults.length,
          steps: stepResults,
          ...(clientActionUrl
            ? { clientAction: 'open_url', url: clientActionUrl, label: clientActionLabel }
            : {}),
          ...(pendingConf ? { confirmation: pendingConf } : {}),
        };

        if (pendingConf && passedCount === 0 && failedCount === 0) {
          return {
            ok: false,
            toolName: def.name,
            status: 'requires_confirmation',
            summary,
            data: payload,
            verified: false,
            durationMs: Date.now() - startedAt,
            confirmationId: pendingConf.id,
          };
        }

        if (stepResults.length > 0 && passedCount === 0) {
          return failResult(def.name, summary, startedAt, payload);
        }

        return okResult(def.name, summary, payload, startedAt);
      }

      case 'inspect_environment': {
        const category = (args.category ?? 'all') as 'all' | 'editors' | 'runtimes' | 'apps' | 'projects';
        const forceRefresh = Boolean(args.forceRefresh);
        const report = filterEnvironmentReport(category, forceRefresh);
        const editorsCount = Array.isArray(report.editors) ? report.editors.length : undefined;
        const runtimesCount = Array.isArray(report.runtimes) ? report.runtimes.length : undefined;
        const summaryParts: string[] = [];
        if (typeof report.osLabel === 'string') summaryParts.push(report.osLabel);
        if (editorsCount !== undefined) summaryParts.push(`${editorsCount} editor(s)`);
        if (runtimesCount !== undefined) summaryParts.push(`${runtimesCount} runtime(s)/SDK(s)`);
        if (typeof report.installedAppsCount === 'number') summaryParts.push(`${report.installedAppsCount} OS app(s)`);
        if (Array.isArray(report.workspaceProjects)) summaryParts.push(`${report.workspaceProjects.length} workspace project(s)`);

        return okResult(
          def.name,
          `Environment inspected (${category}): ${summaryParts.join(', ') || 'ready'}.`,
          report,
          startedAt
        );
      }

      case 'get_task_context': {
        const session = getSessionContext(params.sessionId);
        const requestedProject = typeof args.projectName === 'string' && args.projectName.trim()
          ? args.projectName.trim()
          : session.activeProjectName;
        const project = getProjectContext(requestedProject);
        const summary = project
          ? `Active context: project="${project.name}"${project.framework ? `, framework="${project.framework}"` : ''}${project.preferredEditorName ? `, editor="${project.preferredEditorName}"` : ''}${project.lastStatus ? `, status="${project.lastStatus}"` : ''}.`
          : session.activeProjectName || session.preferredEditorName || session.lastFramework
            ? `Session context: project="${session.activeProjectName ?? 'none'}", editor="${session.preferredEditorName ?? 'unspecified'}", framework="${session.lastFramework ?? 'unspecified'}".`
            : 'No saved project or editor context yet for this session.';
        return okResult(def.name, summary, { session, project }, startedAt);
      }

      case 'update_task_context': {
        const updated = updateSessionContext(params.sessionId, {
          activeProjectName: typeof args.activeProjectName === 'string' ? args.activeProjectName : undefined,
          lastFramework: typeof args.framework === 'string' ? args.framework : undefined,
          preferredEditorId: typeof args.preferredEditorId === 'string' ? args.preferredEditorId : undefined,
          preferredEditorName: typeof args.preferredEditorName === 'string' ? args.preferredEditorName : undefined,
          preferredBrowserMode: typeof args.openInBrowser === 'boolean' ? args.openInBrowser : undefined,
          projectNoteKey: typeof args.noteKey === 'string' ? args.noteKey : undefined,
          projectNoteValue: typeof args.noteValue === 'string' ? args.noteValue : undefined,
        });
        return okResult(
          def.name,
          `Updated task context${updated.session.activeProjectName ? ` for "${updated.session.activeProjectName}"` : ''}${updated.session.preferredEditorName ? ` (editor: ${updated.session.preferredEditorName})` : ''}.`,
          { session: updated.session, project: updated.project },
          startedAt
        );
      }

      case 'list_project_files': {
        const listed = listProjectFiles(String(args.projectName));
        if (!listed.ok) {
          return failResult(def.name, listed.error, startedAt);
        }
        return okResult(
          def.name,
          `Project "${listed.project.name}" has ${listed.files.length} file(s): ${listed.files.slice(0, 12).map((f) => f.path).join(', ')}.`,
          {
            projectName: listed.project.name,
            hasHtmlPreview: listed.project.hasHtmlPreview,
            files: listed.files.map((f) => ({
              path: f.path,
              sizeBytes: f.sizeBytes,
              extension: f.extension,
            })),
          },
          startedAt
        );
      }

      case 'verify_project': {
        const projectName = String(args.projectName);
        const listed = listProjectFiles(projectName);
        if (!listed.ok) {
          return failResult(def.name, listed.error, startedAt);
        }

        const audited = await deepAuditProject(projectName);
        if (!audited.ok) {
          return failResult(def.name, audited.error, startedAt);
        }
        const syntax = await runProjectSafely({ projectName, mode: 'syntax_check' });
        const hasTests = listed.files.some((f) => /\.(test|spec)\.(ts|js|mjs|cjs)$/i.test(f.path));
        const tests = hasTests ? await runProjectTestsSafely(projectName) : null;

        const auditOk = audited.report.errorCount === 0;
        const syntaxOk = syntax.ok;
        const testsOk = tests ? tests.ok : true;
        const allVerified = auditOk && syntaxOk && testsOk;

        const parts = [
          `Audit: ${audited.report.errorCount} error(s), ${audited.report.warningCount} warning(s)`,
          `Syntax: ${syntaxOk ? 'OK' : 'FAILED'}`,
          hasTests ? `Tests: ${testsOk ? 'PASSED' : 'FAILED'}` : 'Tests: none present',
        ];
        const summary = allVerified
          ? `Verification PASSED for "${listed.project.name}" (${parts.join(' · ')}).`
          : `Verification found issues in "${listed.project.name}" (${parts.join(' · ')}). Fix the reported issues and re-verify.`;

        const dataPayload = {
          projectName: listed.project.name,
          hasHtmlPreview: listed.project.hasHtmlPreview,
          previewUrl: listed.project.hasHtmlPreview
            ? `/api/projects/${encodeURIComponent(listed.project.name)}/preview`
            : undefined,
          verified: allVerified,
          errorCount: audited.report.errorCount,
          warningCount: audited.report.warningCount,
          auditFindings: audited.report.findings.slice(0, 15),
          syntaxOk,
          syntaxOutput: syntax.stdout.slice(0, 1200),
          hasTests,
          testsOk: tests ? tests.ok : null,
          testSummary: tests ? { stdout: tests.stdout.slice(0, 1200), stderr: tests.stderr.slice(0, 600) } : null,
        };

        if (!allVerified) {
          return failResult(def.name, summary, startedAt, dataPayload);
        }
        return okResult(def.name, summary, dataPayload, startedAt);
      }

      case 'open_project_in_editor': {
        const projName = String(args.projectName);
        const editorId = String(args.editorId);
        const opened = await openProjectInDetectedEditor(projName, editorId);
        if (!opened.ok) {
          return failResult(def.name, opened.message, startedAt, {
            projectName: projName,
            editorId,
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
            clientAction: opened.mode === 'builtin' ? 'open_code_studio' : undefined,
          },
          startedAt
        );
      }

      case 'check_local_server': {
        const probe = await probeLocalServer({
          url: typeof args.url === 'string' ? args.url : undefined,
          port: typeof args.port === 'number' ? args.port : undefined,
        });
        if (!probe.ok) {
          return failResult(def.name, probe.error, startedAt);
        }
        const projects = listProjects()
          .filter((p) => p.hasHtmlPreview)
          .map((p) => ({
            name: p.name,
            previewUrl: `/api/projects/${encodeURIComponent(p.name)}/preview`,
          }));
        const resData = {
          ...probe.result,
          availableProjectPreviews: projects,
        };
        if (!probe.result.reachable) {
          return {
            ok: false,
            toolName: def.name,
            status: 'failed',
            summary: probe.result.diagnosis,
            data: resData,
            verified: true,
            durationMs: Date.now() - startedAt,
          };
        }
        return okResult(def.name, probe.result.diagnosis, resData, startedAt);
      }

      case 'list_running_services': {
        const report = await listListeningPortsAndProcesses();
        return okResult(def.name, report.summary, report as unknown as Record<string, unknown>, startedAt);
      }

      case 'open_project_preview': {
        const requested = typeof args.projectName === 'string' ? args.projectName.trim() : '';
        const projects = [...listProjects()].sort(
          (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
        );
        const htmlProjects = projects.filter((p) => p.hasHtmlPreview);
        const target = requested
          ? htmlProjects.find((p) => p.name.toLowerCase() === requested.toLowerCase()) ??
            htmlProjects.find((p) => p.name.toLowerCase().includes(requested.toLowerCase()))
          : htmlProjects[0];

        if (!target) {
          const available = htmlProjects.map((p) => p.name).join(', ');
          return failResult(
            def.name,
            requested
              ? `Project "${requested}" with HTML live preview was not found. Available preview projects: ${available || 'none'}.`
              : 'No workspace project with an HTML live preview exists yet.',
            startedAt,
            { availableProjects: htmlProjects.map((p) => p.name) }
          );
        }

        const previewUrl = `/api/projects/${encodeURIComponent(target.name)}/preview`;
        const localPort = Number(process.env.PORT) || 3000;
        const loopbackCheck = await probeLocalServer({
          url: `http://127.0.0.1:${localPort}${previewUrl}`,
        });
        const verifiedLive = loopbackCheck.ok && loopbackCheck.result.reachable;

        return okResult(
          def.name,
          verifiedLive
            ? `Verified live preview for "${target.name}" at ${previewUrl} (HTTP ${loopbackCheck.result.httpStatus}).`
            : `Prepared preview link for "${target.name}" at ${previewUrl}.`,
          {
            projectName: target.name,
            previewUrl,
            verifiedLive,
            clientAction: 'open_url',
            url: previewUrl,
            label: target.name,
          },
          startedAt
        );
      }

      case 'run_system_command': {
        const res = await runSafeSystemCommand({
          command: String(args.command),
          projectName: typeof args.projectName === 'string' ? args.projectName : undefined,
        });
        if (!res.ok) {
          return failResult(
            def.name,
            res.blockedReason
              ? res.blockedReason
              : `Command "${res.command}" failed (exit ${res.exitCode}): ${res.stderr || res.stdout || 'no output'}`,
            startedAt,
            res as unknown as Record<string, unknown>
          );
        }
        return okResult(
          def.name,
          `Executed "${res.command}" (exit 0, ${res.durationMs}ms).${res.stdout ? ` Output: ${res.stdout.slice(0, 260)}` : ''}`,
          res as unknown as Record<string, unknown>,
          startedAt
        );
      }

      case 'start_local_server': {
        const res = await startLocalProjectServer({
          projectName: typeof args.projectName === 'string' ? args.projectName : undefined,
          port: typeof args.port === 'number' ? args.port : undefined,
          command: typeof args.command === 'string' ? args.command : undefined,
        });
        if (!res.ok || !res.server) {
          return failResult(
            def.name,
            res.error || res.stderr || 'Local server start nahi ho saka.',
            startedAt,
            {
              stdout: res.stdout,
              stderr: res.stderr,
              durationMs: res.durationMs,
            }
          );
        }
        return okResult(
          def.name,
          res.verifiedLive
            ? `Local server "${res.server.projectName}" LIVE hai: ${res.server.url} (HTTP ${res.httpStatus}, CMD: ${res.server.command})`
            : `Local server process start hua (${res.server.url}, PID ${res.server.pid ?? 'n/a'}).`,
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
            clientAction: 'open_url',
            label: `${res.server.projectName} (${res.server.url})`,
          },
          startedAt
        );
      }

      case 'stop_local_server': {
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
            port: res.stopped?.port,
          },
          startedAt
        );
      }

      case 'open_file_in_editor': {
        const projName = String(args.projectName);
        const relFile = String(args.filePath);
        const preferred = resolvePreferredApp(params.sessionId, 'code_editor', projName);
        const explicitEditorId = typeof args.editorId === 'string' && args.editorId.trim() ? args.editorId.trim() : '';
        const editorId = explicitEditorId || preferred?.appId || 'vscode';

        const opened = await openFileInDetectedEditor(projName, relFile, editorId);
        if (!opened.ok) {
          const needsDesktop =
            opened.editorId !== 'vsmart_code_studio' &&
            /Electron Desktop app|GUI desktop/i.test(opened.message);
          if (needsDesktop) {
            return {
              ok: false,
              toolName: def.name,
              status: 'desktop_bridge_required',
              summary: opened.message,
              data: {
                projectName: projName,
                filePath: relFile,
                editorId: opened.editorId,
                editorName: opened.editorName,
                contentPreview: opened.contentPreview,
                lineCount: opened.lineCount,
              },
              verified: false,
              durationMs: Date.now() - startedAt,
            };
          }
          return failResult(def.name, opened.message, startedAt, {
            projectName: projName,
            filePath: relFile,
            editorId,
            contentPreview: opened.contentPreview,
            lineCount: opened.lineCount,
          });
        }
        if (opened.mode === 'external' && opened.editorName) {
          setPreferredApp(params.sessionId, 'code_editor', opened.editorId, opened.editorName, projName);
        }
        const isExplicitBuiltin = opened.mode === 'builtin' && opened.editorId === 'vsmart_code_studio';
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
            clientAction: isExplicitBuiltin ? 'open_code_studio_file' : undefined,
          },
          startedAt
        );
      }

      case 'choose_app_for_task': {
        const category = String(args.category || 'code_editor').toLowerCase();
        const selectedAppId = typeof args.selectedAppId === 'string' ? args.selectedAppId.trim() : '';
        const selectedAppName = typeof args.selectedAppName === 'string' ? args.selectedAppName.trim() : '';
        const activeProj = getSessionContext(params.sessionId).activeProjectName;

        if (selectedAppId && selectedAppName) {
          const updated = setPreferredApp(params.sessionId, category, selectedAppId, selectedAppName, activeProj);
          return okResult(
            def.name,
            `Saved "${selectedAppName}" as your default ${category.replace('_', ' ')} app. I will use it automatically for all follow-up tasks.`,
            {
              category,
              status: 'selected',
              selectedApp: { appId: selectedAppId, appName: selectedAppName },
              preferredApps: updated.preferredApps,
            },
            startedAt
          );
        }

        const existing = resolvePreferredApp(params.sessionId, category, activeProj);
        if (existing) {
          return okResult(
            def.name,
            `Using your saved preferred ${category.replace('_', ' ')}: ${existing.appName} (from ${existing.source}).`,
            {
              category,
              status: 'already_selected',
              selectedApp: { appId: existing.appId, appName: existing.appName, source: existing.source },
            },
            startedAt
          );
        }

        let options: AppChoiceOption[] = [];
        if (category === 'code_editor') {
          const env = analyzeDevEnvironment(false);
          options = env.editors.map((e) => ({
            appId: e.id,
            appName: e.name,
            category: 'code_editor',
            badge: e.badge,
            source: e.source,
          }));
        } else if (category === 'browser') {
          const env = analyzeDevEnvironment(false);
          options = env.browsers.map((b) => ({
            appId: b.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
            appName: b,
            category: 'browser',
            badge: 'Detected Browser',
            source: 'system',
          }));
          if (options.length === 0) {
            options.push({
              appId: 'default_browser',
              appName: 'Default System Browser',
              category: 'browser',
              badge: 'OS Default',
              source: 'builtin',
            });
          }
        } else {
          const installed = discoverInstalledSystemApps(false).apps;
          const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
          const catMatchers: Record<string, RegExp> = {
            media: /vlc|media|spotify|player|music|video|mpv|obs|audacity/i,
            terminal: /terminal|powershell|cmd|wt|bash|iterm|warp|konsole|alacritty/i,
            office: /word|excel|powerpoint|libreoffice|notion|obsidian|docs|pdf|acrobat/i,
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
            source: a.source,
          }));
        }

        if (options.length === 1) {
          const single = options[0];
          setPreferredApp(params.sessionId, category, single.appId, single.appName, activeProj);
          return okResult(
            def.name,
            `Only one matching ${category.replace('_', ' ')} app found: ${single.appName}. Selected automatically.`,
            {
              category,
              status: 'auto_selected',
              selectedApp: single,
              options,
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
              status: 'none_found',
              options: [],
            },
            startedAt
          );
        }

        return okResult(
          def.name,
          `Found ${options.length} ${category.replace('_', ' ')} apps (${options.map((o) => o.appName).join(', ')}). Ask the user once which app to use and follow that choice for all tasks.`,
          {
            category,
            status: 'needs_app_choice',
            prompt: `इस सिस्टम पर एक जैसे काम के लिए ${options.length} apps मिले हैं — आप किसमें काम करना चाहते हैं? (एक बार चुनिए, आगे सब काम उसी में होगा)`,
            options,
          },
          startedAt
        );
      }

      default:
        return failResult(def.name, `Tool "${def.name}" is not implemented.`, startedAt);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected tool failure';
    return failResult(def.name, msg, startedAt);
  }
}

function okResult(
  toolName: string,
  summary: string,
  data: Record<string, unknown>,
  startedAt: number
): ToolExecutionResult {
  return {
    ok: true,
    toolName,
    status: 'completed',
    summary,
    data,
    verified: true,
    durationMs: Date.now() - startedAt,
  };
}

function failResult(
  toolName: string,
  summary: string,
  startedAt: number,
  data?: Record<string, unknown>
): ToolExecutionResult {
  return {
    ok: false,
    toolName,
    status: 'failed',
    summary,
    ...(data ? { data } : {}),
    verified: false,
    durationMs: Date.now() - startedAt,
    diagnosis: diagnoseToolFailure(toolName, { status: 'failed', summary, data }),
  };
}
