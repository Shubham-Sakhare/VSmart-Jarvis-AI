import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { z } from 'zod';
import type { WorkspaceFileEntry } from '../../shared/types.ts';
import { openProjectInDetectedEditor } from '../services/codeEditorService.ts';
import {
  createProjectSnapshot,
  diffSnapshotAgainstCurrent,
  listProjectSnapshots,
  restoreProjectSnapshot,
} from '../services/projectSnapshotService.ts';
import {
  deepAuditProject,
  deleteProjectFile,
  deleteProjectSafely,
  exportProjectBundle,
  exportProjectZip,
  getPreviewMimeType,
  listProjectFiles,
  listProjects,
  readProjectFile,
  resolveProjectFilePath,
  runProjectSafely,
  sanitizeProjectName,
  scaffoldProjectFiles,
  searchCodebase,
  writeProjectFile,
} from '../services/projectStudioService.ts';
import { resolveSandboxPath } from '../services/store.ts';

const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(64),
  template: z.enum(['web', 'node_ts', 'empty']).default('web'),
});

const writeProjectFileSchema = z.object({
  path: z.string().trim().min(1).max(200),
  content: z.string(),
});

const runProjectSchema = z.object({
  mode: z.enum(['run', 'syntax_check', 'tests']).default('run'),
  entryFile: z.string().trim().max(200).optional(),
});

const searchProjectSchema = z.object({
  query: z.string().trim().min(1).max(120),
  caseSensitive: z.boolean().default(false),
});

const importProjectSchema = z.object({
  projectName: z.string().trim().min(1).max(64),
  files: z
    .array(
      z.object({
        path: z.string().trim().min(1).max(200),
        content: z.string(),
      })
    )
    .min(1)
    .max(25),
});

const openProjectEditorSchema = z.object({
  editorId: z.string().trim().min(2).max(64),
});

const PREVIEW_ERROR_BRIDGE_SCRIPT = `<script>(function(){function send(level,msg,source,line){try{window.parent&&window.parent!==window&&window.parent.postMessage({type:'vsmart_preview_error',level:String(level||'error'),message:String(msg||'').slice(0,500),source:String(source||'').slice(0,160),line:Number(line||0)},'*');}catch(_){}}window.addEventListener('error',function(e){send('error',e.message||'Runtime error',e.filename||'',e.lineno||0);});window.addEventListener('unhandledrejection',function(e){var r=e.reason;send('error',r&&r.message?r.message:String(r||'Unhandled promise rejection'),'',0);});var origErr=console.error;console.error=function(){try{var txt=Array.prototype.slice.call(arguments).map(function(a){return typeof a==='string'?a:(a&&a.message?a.message:JSON.stringify(a));}).join(' ');send('console_error',txt,'console',0);}catch(_){}return origErr.apply(console,arguments);};})();</script>`;

export function registerWorkspaceAndProjectRoutes(app: express.Express): void {
  // Workspace File Explorer & Upload
  app.get('/api/workspace/files', (req, res) => {
    const dir = typeof req.query.dir === 'string' ? req.query.dir : '.';
    const resolved = resolveSandboxPath(dir);
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }
    if (!fs.existsSync(resolved.absPath)) {
      res.status(404).json({ error: 'Directory not found.' });
      return;
    }

    const entries: WorkspaceFileEntry[] = fs
      .readdirSync(resolved.absPath, { withFileTypes: true })
      .map((entry) => {
        const abs = path.join(resolved.absPath, entry.name);
        const stat = fs.statSync(abs);
        const rel = resolved.relPath === '.' ? entry.name : `${resolved.relPath}/${entry.name}`;
        return {
          name: entry.name,
          path: rel,
          type: entry.isDirectory() ? 'directory' : 'file',
          sizeBytes: stat.size,
          extension: entry.isFile() ? path.extname(entry.name).toLowerCase() : undefined,
          modifiedAt: stat.mtime.toISOString(),
        };
      });

    entries.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    res.json({ currentDir: resolved.relPath, entries });
  });

  app.post('/api/workspace/upload', (req, res) => {
    const { filename, contentBase64, folder = 'Downloads' } = req.body as {
      filename?: string;
      contentBase64?: string;
      folder?: string;
    };

    if (!filename || !contentBase64) {
      res.status(400).json({ error: 'filename and contentBase64 are required.' });
      return;
    }

    const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    const resolved = resolveSandboxPath(`${folder}/${safeName}`);
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }

    fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
    const cleaned = contentBase64.includes(',') ? contentBase64.split(',')[1] : contentBase64;
    const buffer = Buffer.from(cleaned, 'base64');
    fs.writeFileSync(resolved.absPath, buffer);
    res.json({ ok: true, path: resolved.relPath, sizeBytes: buffer.length });
  });

  // Coding Studio: Sandboxed Projects CRUD, Live Web Preview & Isolated Code Runner
  app.get('/api/projects', (_req, res) => {
    res.json({ projects: listProjects() });
  });

  app.post('/api/projects', (req, res) => {
    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid project name is required.' });
      return;
    }

    const { name, template } = parsed.data;
    const safeName = sanitizeProjectName(name);
    if (!safeName) {
      res.status(400).json({ error: 'Project name must contain letters or numbers.' });
      return;
    }
    const starterFiles =
      template === 'node_ts'
        ? [
            {
              path: 'index.ts',
              content: `const greeting = "Hello from ${safeName}!";\nconsole.log(greeting);\nconsole.log("Timestamp:", new Date().toISOString());\n`,
            },
            {
              path: 'README.md',
              content: `# ${safeName}\n\nCreated in VSmart Code Studio.\n`,
            },
          ]
        : template === 'empty'
          ? [
              {
                path: 'README.md',
                content: `# ${safeName}\n\nCreated in VSmart Code Studio.\n`,
              },
            ]
          : [
              {
                path: 'index.html',
                content: `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${safeName}</title>\n  <link rel="stylesheet" href="styles.css" />\n</head>\n<body>\n  <main class="card">\n    <h1>${safeName}</h1>\n    <p>Built with VSmart AI Code Studio.</p>\n    <button id="actionBtn">Click Me</button>\n    <p id="statusText"></p>\n  </main>\n  <script src="app.js"></script>\n</body>\n</html>\n`,
              },
              {
                path: 'styles.css',
                content: `* { box-sizing: border-box; margin: 0; padding: 0; }\nbody { min-height: 100vh; display: grid; place-items: center; background: #070d24; color: #f8fafc; font-family: system-ui, sans-serif; }\n.card { padding: 2rem; border-radius: 1rem; background: #0f1c47; border: 1px solid rgba(56, 189, 248, 0.45); text-align: center; max-width: 420px; width: 90%; }\nh1 { margin-bottom: 0.75rem; color: #38bdf8; }\nbutton { margin-top: 1.25rem; padding: 0.65rem 1.4rem; border: none; border-radius: 999px; background: linear-gradient(90deg, #2563eb, #06b6d4); color: white; font-weight: 600; cursor: pointer; }\n#statusText { margin-top: 1rem; color: #7dd3fc; font-size: 0.9rem; }\n`,
              },
              {
                path: 'app.js',
                content: `let count = 0;\ndocument.getElementById('actionBtn')?.addEventListener('click', () => {\n  count += 1;\n  const el = document.getElementById('statusText');\n  if (el) el.textContent = \`Clicked \${count} time\${count === 1 ? '' : 's'}!\`;\n});\n`,
              },
            ];

    const created = scaffoldProjectFiles({ projectName: safeName, files: starterFiles });
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }
    res.status(201).json(created);
  });

  app.delete('/api/projects/:projectName', (req, res) => {
    const deleted = deleteProjectSafely(req.params.projectName);
    if (!deleted.ok) {
      res.status(404).json({ error: deleted.error });
      return;
    }
    res.json(deleted);
  });

  app.get('/api/projects/:projectName/files', (req, res) => {
    const listed = listProjectFiles(req.params.projectName);
    if (!listed.ok) {
      res.status(404).json({ error: listed.error });
      return;
    }
    res.json(listed);
  });

  app.get('/api/projects/:projectName/file', (req, res) => {
    const filePath = typeof req.query.path === 'string' ? req.query.path : '';
    const file = readProjectFile(req.params.projectName, filePath);
    if (!file.ok) {
      res.status(404).json({ error: file.error });
      return;
    }
    res.json(file);
  });

  app.put('/api/projects/:projectName/file', (req, res) => {
    const parsed = writeProjectFileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid file path and content are required.' });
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

  app.delete('/api/projects/:projectName/file', (req, res) => {
    const filePath = typeof req.query.path === 'string' ? req.query.path : '';
    createProjectSnapshot(req.params.projectName, `Before deleting: ${filePath}`);
    const deleted = deleteProjectFile(req.params.projectName, filePath);
    if (!deleted.ok) {
      res.status(400).json({ error: deleted.error });
      return;
    }
    res.json(deleted);
  });

  app.post('/api/projects/import', (req, res) => {
    const parsed = importProjectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide projectName and 1 to 25 valid text/code files.' });
      return;
    }
    const safeName = sanitizeProjectName(parsed.data.projectName);
    if (!safeName) {
      res.status(400).json({ error: 'Invalid project name.' });
      return;
    }
    createProjectSnapshot(safeName, 'Before project import');
    const imported = scaffoldProjectFiles({ projectName: safeName, files: parsed.data.files });
    if (!imported.ok) {
      res.status(400).json({ error: imported.error });
      return;
    }
    res.status(201).json(imported);
  });

  app.get('/api/projects/:projectName/snapshots', (req, res) => {
    res.json({ snapshots: listProjectSnapshots(req.params.projectName) });
  });

  app.get('/api/projects/:projectName/snapshots/:snapshotId/diff', (req, res) => {
    const diff = diffSnapshotAgainstCurrent(req.params.projectName, req.params.snapshotId);
    if (!diff.ok) {
      res.status(404).json({ error: diff.error });
      return;
    }
    res.json(diff);
  });

  app.post('/api/projects/:projectName/snapshots/:snapshotId/restore', (req, res) => {
    const restored = restoreProjectSnapshot(req.params.projectName, req.params.snapshotId);
    if (!restored.ok) {
      res.status(400).json({ error: restored.error });
      return;
    }
    res.json(restored);
  });

  app.post('/api/projects/:projectName/search', (req, res) => {
    const parsed = searchProjectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid search query is required.' });
      return;
    }
    const result = searchCodebase({
      projectName: req.params.projectName,
      query: parsed.data.query,
      caseSensitive: parsed.data.caseSensitive,
    });
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/projects/:projectName/audit', async (req, res) => {
    const audited = await deepAuditProject(req.params.projectName);
    if (!audited.ok) {
      res.status(404).json({ error: audited.error });
      return;
    }
    res.json(audited.report);
  });

  app.get('/api/projects/:projectName/export', (req, res) => {
    const rawFormat = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'json';
    if (rawFormat === 'zip') {
      const zipped = exportProjectZip(req.params.projectName);
      if (!zipped.ok) {
        res.status(404).json({ error: zipped.error });
        return;
      }
      const safeDownloadName = zipped.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', zipped.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Length', String(zipped.buffer.length));
      res.send(zipped.buffer);
      return;
    }

    const format = rawFormat === 'html' ? 'html' : 'json';
    const exported = exportProjectBundle(req.params.projectName, format);
    if (!exported.ok) {
      res.status(404).json({ error: exported.error });
      return;
    }
    const safeDownloadName = exported.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', exported.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(exported.content);
  });

  app.post('/api/projects/:projectName/run', async (req, res) => {
    const parsed = runProjectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid run options.' });
      return;
    }
    const result = await runProjectSafely({
      projectName: req.params.projectName,
      mode: parsed.data.mode,
      entryFile: parsed.data.entryFile,
    });
    res.json(result);
  });

  app.post('/api/projects/:projectName/open-editor', async (req, res) => {
    const parsed = openProjectEditorSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'Valid editorId is required.' });
      return;
    }
    const result = await openProjectInDetectedEditor(req.params.projectName, parsed.data.editorId);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.get(['/api/projects/:projectName/preview', '/api/projects/:projectName/preview/*'], (req, res) => {
    const wildcard = (req.params as Record<string, string>)['0'] || 'index.html';
    const assetPath = wildcard.replace(/^\/+/, '') || 'index.html';
    const resolved = resolveProjectFilePath(req.params.projectName, assetPath);
    if (!resolved.ok) {
      res.status(400).send('Invalid preview path.');
      return;
    }
    if (!fs.existsSync(resolved.absPath) || !fs.statSync(resolved.absPath).isFile()) {
      res.status(404).send('Preview asset not found.');
      return;
    }
    const mime = getPreviewMimeType(resolved.absPath);
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    if (mime.startsWith('text/html')) {
      const html = fs.readFileSync(resolved.absPath, 'utf8');
      const injected = /<\/head>/i.test(html)
        ? html.replace(/<\/head>/i, `${PREVIEW_ERROR_BRIDGE_SCRIPT}</head>`)
        : `${PREVIEW_ERROR_BRIDGE_SCRIPT}${html}`;
      res.send(injected);
      return;
    }
    res.sendFile(resolved.absPath);
  });
}
