import fs from 'node:fs';
import path from 'node:path';
import { getSessionContext, updateSessionContext } from '../contextManager.ts';
import { getGeminiClient, isGeminiConfigured } from '../geminiClient.ts';
import { createProjectSnapshot } from '../projectSnapshotService.ts';
import { deleteProjectSafely } from '../projectStudioService.ts';
import { resolveSandboxPath } from '../store.ts';
import { deleteSystemPath, listSystemFolder, revealInSystemFileManager } from '../systemFsService.ts';
import { failResult, okResult, type ToolHandler } from './types.ts';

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

export const fileToolHandlers: Record<string, ToolHandler> = {
  list_files: ({ toolName, args, startedAt }) => {
    const resolved = resolveSandboxPath(String(args.directory ?? '.'));
    if (!resolved.ok) {
      return failResult(toolName, resolved.error, startedAt);
    }
    if (!fs.existsSync(resolved.absPath)) {
      return failResult(toolName, `Directory "${resolved.relPath}" does not exist in workspace.`, startedAt);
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
      toolName,
      `Found ${entries.length} item(s) in "${resolved.relPath}".`,
      { directory: resolved.relPath, entries },
      startedAt
    );
  },

  search_files: ({ toolName, args, startedAt }) => {
    const resolved = resolveSandboxPath(String(args.directory ?? '.'));
    if (!resolved.ok) return failResult(toolName, resolved.error, startedAt);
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
      toolName,
      `Search for "${args.query}" returned ${matches.length} match(es).`,
      { query: args.query, matches: matches.slice(0, 25) },
      startedAt
    );
  },

  read_document: async ({ toolName, args, startedAt }) => {
    const resolved = resolveSandboxPath(String(args.filePath));
    if (!resolved.ok) return failResult(toolName, resolved.error, startedAt);
    if (!fs.existsSync(resolved.absPath)) {
      return failResult(toolName, `File "${resolved.relPath}" not found in workspace.`, startedAt);
    }
    const stat = fs.statSync(resolved.absPath);
    if (stat.isDirectory()) {
      return failResult(toolName, `"${resolved.relPath}" is a directory, not a file.`, startedAt);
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
        return failResult(toolName, 'Could not extract readable text from this PDF.', startedAt);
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
      toolName,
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
  },

  create_folder: ({ toolName, args, startedAt }) => {
    const resolved = resolveSandboxPath(String(args.folderPath));
    if (!resolved.ok) return failResult(toolName, resolved.error, startedAt);
    fs.mkdirSync(resolved.absPath, { recursive: true });
    return okResult(toolName, `Created folder "${resolved.relPath}".`, { folderPath: resolved.relPath }, startedAt);
  },

  write_file: ({ toolName, args, startedAt }) => {
    const resolved = resolveSandboxPath(String(args.filePath));
    if (!resolved.ok) return failResult(toolName, resolved.error, startedAt);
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
      toolName,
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
  },

  rename_or_move_file: ({ toolName, args, startedAt }) => {
    const src = resolveSandboxPath(String(args.sourcePath));
    const dst = resolveSandboxPath(String(args.destinationPath));
    if (!src.ok) return failResult(toolName, src.error, startedAt);
    if (!dst.ok) return failResult(toolName, dst.error, startedAt);
    if (!fs.existsSync(src.absPath)) {
      return failResult(toolName, `Source "${src.relPath}" does not exist.`, startedAt);
    }
    fs.mkdirSync(path.dirname(dst.absPath), { recursive: true });
    fs.renameSync(src.absPath, dst.absPath);
    return okResult(
      toolName,
      `Moved "${src.relPath}" to "${dst.relPath}".`,
      { sourcePath: src.relPath, destinationPath: dst.relPath },
      startedAt
    );
  },

  delete_file: ({ toolName, args, startedAt }) => {
    const rawTarget = String(args.filePath ?? '').trim();
    const resolved = resolveSandboxPath(rawTarget);
    if (resolved.ok && fs.existsSync(resolved.absPath)) {
      const stat = fs.statSync(resolved.absPath);
      if (stat.isDirectory()) {
        fs.rmSync(resolved.absPath, { recursive: true, force: false });
      } else {
        fs.unlinkSync(resolved.absPath);
      }
      return okResult(toolName, `Deleted "${resolved.relPath}".`, { filePath: resolved.relPath }, startedAt);
    }
    const sysDeleted = deleteSystemPath(rawTarget);
    if (!sysDeleted.ok) {
      return failResult(toolName, sysDeleted.error, startedAt);
    }
    return okResult(
      toolName,
      `Deleted ${sysDeleted.deletedType} "${sysDeleted.deletedPath}".`,
      { filePath: sysDeleted.deletedPath, deletedType: sysDeleted.deletedType },
      startedAt
    );
  },

  delete_project: ({ toolName, args, startedAt, sessionId }) => {
    const targetName = String(args.projectName ?? '').trim();
    const deleted = deleteProjectSafely(targetName);
    if (!deleted.ok) {
      return failResult(toolName, deleted.error, startedAt);
    }
    const sess = getSessionContext(sessionId);
    if (sess.activeProjectName?.toLowerCase() === deleted.projectName.toLowerCase()) {
      updateSessionContext(sessionId, { activeProjectName: '' });
    }
    return okResult(
      toolName,
      `Project "${deleted.projectName}" (${deleted.relDir}) has been permanently deleted.`,
      { projectName: deleted.projectName, relDir: deleted.relDir, deleted: true },
      startedAt
    );
  },

  list_system_folder: ({ toolName, args, startedAt }) => {
    const folderRes = listSystemFolder(String(args.folder ?? 'Desktop'));
    if (!folderRes.ok) {
      return failResult(toolName, folderRes.error, startedAt);
    }
    return okResult(
      toolName,
      `Found ${folderRes.entries.length} item(s) in "${folderRes.displayPath}".`,
      { directory: folderRes.displayPath, entries: folderRes.entries },
      startedAt
    );
  },

  reveal_in_file_manager: ({ toolName, args, startedAt }) => {
    const revealed = revealInSystemFileManager(String(args.targetPath ?? 'Projects'));
    if (!revealed.ok) {
      if (revealed.desktopBridgeRequired) {
        return {
          ok: false,
          toolName,
          status: 'desktop_bridge_required',
          summary: revealed.message,
          data: { targetPath: revealed.displayPath ?? args.targetPath, electronAction: 'reveal_path' },
          verified: false,
          durationMs: Date.now() - startedAt,
        };
      }
      return failResult(toolName, revealed.message, startedAt);
    }
    return okResult(
      toolName,
      revealed.message,
      { targetPath: revealed.displayPath, electronAction: 'reveal_path' },
      startedAt
    );
  },

  organize_files: ({ toolName, args, startedAt }) => {
    const resolved = resolveSandboxPath(String(args.directory ?? 'Downloads'));
    if (!resolved.ok) return failResult(toolName, resolved.error, startedAt);
    if (!fs.existsSync(resolved.absPath)) {
      return failResult(toolName, `Directory "${resolved.relPath}" not found.`, startedAt);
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
      toolName,
      `Organized ${moved.length} file(s) inside "${resolved.relPath}".`,
      { directory: resolved.relPath, moved },
      startedAt
    );
  },
};
