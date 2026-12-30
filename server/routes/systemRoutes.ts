import { randomUUID } from 'node:crypto';
import type express from 'express';
import { z } from 'zod';
import type { ChatSession, RoutineItem } from '../../shared/types.ts';
import { analyzeDevEnvironment } from '../services/codeEditorService.ts';
import { setPreferredApp } from '../services/contextManager.ts';
import { saveAndExtractUploadedDocument } from '../services/documentParserService.ts';
import {
  captureNativeOsScreenshot,
  listSavedScreenshots,
  saveScreenshotDataUrl,
} from '../services/screenshotService.ts';
import { readStore, writeStore } from '../services/store.ts';
import {
  discoverInstalledSystemApps,
  launchDiscoveredSystemApp,
} from '../services/systemAppsService.ts';
import { buildSystemBriefing } from '../services/systemBriefing.ts';
import { getManagedServers, stopLocalProjectServer } from '../services/systemDiagnosticsService.ts';
import { executeTool } from '../services/toolExecutor.ts';
import { getToolDefinition } from '../services/toolRegistry.ts';
import {
  clearGeminiApiKey,
  getGeminiKeyStatus,
  saveGeminiApiKey,
} from '../services/geminiKeyConfigService.ts';
import { checkForSoftwareUpdates } from '../services/updateService.ts';

const saveGeminiKeySchema = z.object({
  apiKey: z.string().trim().min(1).max(260),
});

const launchSystemAppSchema = z.object({
  appId: z.string().trim().min(2).max(120),
});

const appPrefSchema = z.object({
  sessionId: z.string().max(120).optional(),
  category: z.string().min(2).max(40),
  appId: z.string().min(1).max(80),
  appName: z.string().min(1).max(80),
  projectName: z.string().max(64).optional(),
});

const saveScreenshotSchema = z.object({
  dataUrl: z.string().min(32).max(15_000_000),
});

const extractDocumentSchema = z.object({
  filename: z.string().trim().min(1).max(160),
  contentBase64: z.string().min(4).max(12_000_000),
});

const createRoutineSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(240),
  triggerPhrases: z.array(z.string().trim().min(2).max(80)).min(1).max(8),
  steps: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(120),
        toolName: z.string().trim().min(1),
        args: z.record(z.string(), z.unknown()).default({}),
      })
    )
    .min(1)
    .max(6),
});

const saveSessionSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  messages: z.array(z.record(z.string(), z.unknown())).max(100),
});

export function registerSystemRoutes(app: express.Express): void {
  // Live JARVIS System Briefing & Telemetry
  app.get('/api/system/briefing', (_req, res) => {
    res.json(buildSystemBriefing());
  });

  // Real Installed System Apps Discovery & Server-Validated Launcher
  app.get('/api/system/apps', (req, res) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    res.json(discoverInstalledSystemApps(forceRefresh));
  });

  app.post('/api/system/apps/launch', async (req, res) => {
    const parsed = launchSystemAppSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'Valid appId is required.' });
      return;
    }
    const result = await launchDiscoveredSystemApp(parsed.data.appId);
    res.status(result.ok ? 200 : 400).json(result);
  });

  // PC Code Editor & Dev Environment Analyzer
  app.get('/api/system/editors', (req, res) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    res.json(analyzeDevEnvironment(forceRefresh));
  });

  // Managed Local Servers (live list & stop)
  app.get('/api/system/managed-servers', (_req, res) => {
    res.json({ servers: getManagedServers() });
  });

  app.post('/api/system/managed-servers/stop', async (req, res) => {
    const target =
      typeof req.body?.target === 'string' || typeof req.body?.target === 'number'
        ? req.body.target
        : '';
    if (!String(target).trim()) {
      res.status(400).json({ ok: false, message: 'Server project name or port is required.' });
      return;
    }
    const result = await stopLocalProjectServer(target);
    res.status(result.ok ? 200 : 404).json(result);
  });

  // Persist user's chosen app/software for a category
  app.post('/api/context/app-preference', (req, res) => {
    const parsed = appPrefSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'Invalid app preference payload.' });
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

  // Screenshot Capture & Sandboxed Save
  app.post('/api/system/screenshot/capture', async (_req, res) => {
    const result = await captureNativeOsScreenshot();
    if (!result.ok) {
      res.status(422).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/system/screenshot/save', (req, res) => {
    const parsed = saveScreenshotSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Valid base64 screenshot dataUrl is required.' });
      return;
    }
    const saved = saveScreenshotDataUrl(parsed.data.dataUrl);
    if (!saved.ok) {
      res.status(400).json(saved);
      return;
    }
    res.status(201).json(saved);
  });

  app.get('/api/system/screenshots', (_req, res) => {
    res.json({ screenshots: listSavedScreenshots() });
  });

  // Document & PDF Upload + Text Extraction
  app.post('/api/documents/extract', async (req, res) => {
    const parsed = extractDocumentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Valid filename and base64 file content are required.' });
      return;
    }
    const result = await saveAndExtractUploadedDocument(parsed.data);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json(result);
  });

  // Desktop Auto-Updater & Version Status Check
  app.get('/api/system/updates', async (_req, res) => {
    const status = await checkForSoftwareUpdates();
    res.json(status);
  });

  // Local Gemini API Key Management (saved atomically in AppData/.env, never returns raw key)
  app.get('/api/config/gemini-key', (_req, res) => {
    res.json(getGeminiKeyStatus());
  });

  app.post('/api/config/gemini-key', (req, res) => {
    const parsed = saveGeminiKeySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Valid Gemini API key is required.' });
      return;
    }
    const result = saveGeminiApiKey(parsed.data.apiKey);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.delete('/api/config/gemini-key', (_req, res) => {
    const status = clearGeminiApiKey();
    res.json({ ok: true, status });
  });

  // JARVIS Routines / Multi-Action Macros CRUD + Execution
  app.get('/api/routines', (_req, res) => {
    const store = readStore();
    res.json(store.routines);
  });

  app.post('/api/routines', (req, res) => {
    const parsed = createRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      });
      return;
    }

    for (const step of parsed.data.steps) {
      if (step.toolName === 'run_routine' || !getToolDefinition(step.toolName)) {
        res.status(400).json({ error: `Tool "${step.toolName}" is not allowed inside a routine.` });
        return;
      }
    }

    const store = readStore();
    const item: RoutineItem = {
      id: `routine_${randomUUID().slice(0, 8)}`,
      name: parsed.data.name,
      description: parsed.data.description,
      triggerPhrases: parsed.data.triggerPhrases.map((p) => p.toLowerCase()),
      steps: parsed.data.steps,
      builtIn: false,
      createdAt: new Date().toISOString(),
    };
    store.routines.unshift(item);
    writeStore(store);
    res.status(201).json(item);
  });

  app.delete('/api/routines/:id', (req, res) => {
    const store = readStore();
    const before = store.routines.length;
    store.routines = store.routines.filter((r) => r.id !== req.params.id);
    if (store.routines.length === before) {
      res.status(404).json({ error: 'Routine not found.' });
      return;
    }
    writeStore(store);
    res.json({ ok: true });
  });

  app.post('/api/routines/:id/run', async (req, res) => {
    const isElectronRuntime = Boolean((req.body as { isElectronRuntime?: boolean })?.isElectronRuntime);
    const result = await executeTool({
      toolName: 'run_routine',
      rawArgs: { routineNameOrId: req.params.id },
      isElectronRuntime,
    });
    res.json(result);
  });

  // Persistent Chat Sessions CRUD
  app.get('/api/sessions', (_req, res) => {
    const store = readStore();
    res.json(store.sessions);
  });

  app.put('/api/sessions/:id', (req, res) => {
    const sessionId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!sessionId) {
      res.status(400).json({ error: 'Invalid session id.' });
      return;
    }
    const parsed = saveSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid session payload.' });
      return;
    }
    const store = readStore();
    const now = new Date().toISOString();
    const existing = store.sessions.find((s) => s.id === sessionId);
    const msgs = parsed.data.messages as unknown as ChatSession['messages'];
    const inferredTitle =
      parsed.data.title ||
      msgs.find((m) => m.role === 'user')?.content?.slice(0, 56) ||
      'JARVIS Session';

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
        updatedAt: now,
      });
      store.sessions = store.sessions.slice(0, 20);
    }
    writeStore(store);
    res.json({ ok: true, id: sessionId, title: inferredTitle, updatedAt: now });
  });

  app.delete('/api/sessions/:id', (req, res) => {
    const store = readStore();
    store.sessions = store.sessions.filter((s) => s.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });
}
