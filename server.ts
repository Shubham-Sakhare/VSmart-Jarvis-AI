import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { z } from 'zod';
import type { AppSettings, WorkspaceFileEntry } from './shared/types.ts';
import {
  apiOriginGuardMiddleware,
  createRateLimiter,
  globalErrorHandler,
  securityHeadersMiddleware,
} from './server/middleware/security.ts';
import { registerLicenseRoutes } from './server/routes/licenseRoutes.ts';
import { registerMemoryAndProductivityRoutes } from './server/routes/memoryAndProductivityRoutes.ts';
import { registerWorkspaceAndProjectRoutes } from './server/routes/projectsRoutes.ts';
import { registerSystemRoutes } from './server/routes/systemRoutes.ts';
import { registerVoiceAndVisionRoutes } from './server/routes/voiceAndVisionRoutes.ts';
import { getActiveTasksSnapshot, runOrchestrator } from './server/services/aiOrchestrator.ts';
import {
  clearSessionContext,
  getProjectContext,
  getSessionContext,
  listProjectContexts,
  recordToolOutcomeInContext,
  updateSessionContext,
} from './server/services/contextManager.ts';
import { getFullEnvironmentReport } from './server/services/environmentAnalyzer.ts';
import { isGeminiConfigured } from './server/services/geminiClient.ts';
import { getCurrentDeviceLicenseStatus } from './server/services/licenseService.ts';
import { logger } from './server/services/logger.ts';
import { detectOllamaStatus, getHardwareProfile } from './server/services/ollamaService.ts';
import { ensureInitialized, readStore, resolveSandboxPath, WORKSPACE_ROOT, writeStore } from './server/services/store.ts';
import { getManagedServers } from './server/services/systemDiagnosticsService.ts';
import { buildSystemBriefing } from './server/services/systemBriefing.ts';
import { executeTool } from './server/services/toolExecutor.ts';
import { getToolCatalog } from './server/services/toolRegistry.ts';

const DEFAULT_PORT = 3000;

export interface StartServerOptions {
  port?: number;
  host?: string;
  distDir?: string;
  allowFallbackPort?: boolean;
}

export interface StartedServerHandle {
  server: import('node:http').Server;
  port: number;
  url: string;
}

export async function startServer(options: StartServerOptions = {}): Promise<StartedServerHandle> {
  ensureInitialized();
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use(apiOriginGuardMiddleware);
  app.use(express.json({ limit: '25mb' }));

  const aiRateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 60,
    keyPrefix: 'ai_stream',
  });
  const toolRateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 120,
    keyPrefix: 'tool_exec',
  });

  // Health & runtime diagnostics
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      workspaceRoot: WORKSPACE_ROOT,
      timestamp: new Date().toISOString(),
    });
  });

  // Combined bootstrap / sync endpoint (replaces 9+ parallel GETs to prevent proxy rate-limiting)
  app.get('/api/bootstrap', async (req, res) => {
    const store = readStore();
    const lite = req.query.lite === '1' || req.query.lite === 'true';
    const downloads = resolveSandboxPath('Downloads');
    let workspaceFiles: WorkspaceFileEntry[] = [];
    if (downloads.ok && fs.existsSync(downloads.absPath)) {
      workspaceFiles = fs
        .readdirSync(downloads.absPath, { withFileTypes: true })
        .map((entry) => {
          const abs = path.join(downloads.absPath, entry.name);
          const stat = fs.statSync(abs);
          return {
            name: entry.name,
            path: `Downloads/${entry.name}`,
            type: (entry.isDirectory() ? 'directory' : 'file') as 'directory' | 'file',
            sizeBytes: stat.size,
            extension: entry.isFile() ? path.extname(entry.name).toLowerCase() : undefined,
            modifiedAt: stat.mtime.toISOString(),
          };
        })
        .sort((a, b) => (a.type !== b.type ? (a.type === 'directory' ? -1 : 1) : a.name.localeCompare(b.name)));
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
        managedServers: getManagedServers(),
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
      licenseStatus,
    });
  });

  // Settings CRUD
  app.get('/api/settings', (_req, res) => {
    const store = readStore();
    res.json(store.settings);
  });

  app.put('/api/settings', (req, res) => {
    const store = readStore();
    const body = req.body as Partial<AppSettings>;
    store.settings = {
      ai: { ...store.settings.ai, ...body.ai },
      voice: { ...store.settings.voice, ...body.voice },
      tts: { ...store.settings.tts, ...body.tts },
      desktop: { ...store.settings.desktop, ...body.desktop },
      assistant: {
        ...store.settings.assistant,
        ...body.assistant,
        name: (body.assistant?.name ?? store.settings.assistant.name).trim().slice(0, 32) || 'JARVIS',
      },
    };
    writeStore(store);
    res.json(store.settings);
  });

  // Ollama & Hardware Advisor
  app.get('/api/ollama/status', async (req, res) => {
    const store = readStore();
    const targetUrl =
      typeof req.query.url === 'string' && req.query.url.trim()
        ? req.query.url.trim()
        : store.settings.ai.ollamaUrl;
    const [ollama, hardware] = await Promise.all([
      detectOllamaStatus(targetUrl),
      Promise.resolve(getHardwareProfile()),
    ]);
    res.json({ ollama, hardware });
  });

  // Streaming AI Chat & Tool Orchestration (SSE)
  app.post('/api/chat/stream', aiRateLimiter, async (req, res) => {
    const {
      message,
      history = [],
      screenImageBase64,
      isElectronRuntime = false,
      sessionId,
      activeProjectName,
      settingsOverride,
    } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      screenImageBase64?: string;
      isElectronRuntime?: boolean;
      sessionId?: string;
      activeProjectName?: string;
      settingsOverride?: Partial<AppSettings>;
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const store = readStore();
    const effectiveSettings: AppSettings = settingsOverride
      ? {
          ai: { ...store.settings.ai, ...settingsOverride.ai },
          voice: { ...store.settings.voice, ...settingsOverride.voice },
          tts: { ...store.settings.tts, ...settingsOverride.tts },
          desktop: { ...store.settings.desktop, ...settingsOverride.desktop },
          assistant: { ...store.settings.assistant, ...settingsOverride.assistant },
        }
      : store.settings;

    const controller = new AbortController();
    // In Node 18+, req 'close' fires as soon as the POST body finishes reading;
    // listen on res 'close' so we only abort if the client disconnects mid-stream.
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const writeEvent = (event: unknown) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    };

    await runOrchestrator({
      userMessage: message.trim(),
      history,
      settings: effectiveSettings,
      screenImageBase64,
      isElectronRuntime,
      sessionId: typeof sessionId === 'string' ? sessionId : undefined,
      activeProjectName: typeof activeProjectName === 'string' ? activeProjectName : undefined,
      signal: controller.signal,
      emit: writeEvent,
    });

    if (!res.writableEnded) {
      res.end();
    }
  });

  // Confirmation Gate for Sensitive Tools
  app.post('/api/tools/confirm', async (req, res) => {
    const { confirmationId, approved, isElectronRuntime = false, sessionId } = req.body as {
      confirmationId?: string;
      approved?: boolean;
      isElectronRuntime?: boolean;
      sessionId?: string;
    };

    if (!confirmationId) {
      res.status(400).json({ error: 'confirmationId is required.' });
      return;
    }

    const store = readStore();
    const pending = store.pendingConfirmations[confirmationId];
    if (!pending) {
      res.status(404).json({ error: 'Confirmation request not found or already resolved.' });
      return;
    }

    delete store.pendingConfirmations[confirmationId];
    writeStore(store);

    if (!approved) {
      const isHindi = store.settings.voice.language === 'hi-IN' || store.settings.voice.language === 'auto';
      res.json({
        ok: false,
        cancelled: true,
        toolName: pending.toolName,
        summary: isHindi
          ? 'ठीक है बॉस, यह एक्शन रद्द कर दिया गया है। कोई बदलाव नहीं किया गया।'
          : `Cancelled "${pending.toolName}" as requested. No changes were made.`,
      });
      return;
    }

    const result = await executeTool({
      toolName: pending.toolName,
      rawArgs: pending.args,
      bypassConfirmation: true,
      isElectronRuntime,
      sessionId: typeof sessionId === 'string' ? sessionId : undefined,
    });
    recordToolOutcomeInContext(
      typeof sessionId === 'string' ? sessionId : undefined,
      pending.toolName,
      pending.args,
      result.ok,
      result.summary,
      result.data
    );
    res.json(result);
  });

  // Direct Tool Execution (Automation Console)
  app.post('/api/tools/execute', toolRateLimiter, async (req, res) => {
    const { toolName, args = {}, isElectronRuntime = false, sessionId } = req.body as {
      toolName?: string;
      args?: Record<string, unknown>;
      isElectronRuntime?: boolean;
      sessionId?: string;
    };
    if (!toolName) {
      res.status(400).json({ error: 'toolName is required.' });
      return;
    }
    const result = await executeTool({
      toolName,
      rawArgs: args,
      isElectronRuntime,
      sessionId: typeof sessionId === 'string' ? sessionId : undefined,
    });
    res.json(result);
  });

  app.get('/api/tools/catalog', (_req, res) => {
    res.json(getToolCatalog());
  });

  // Extended Environment Awareness, Context Memory & Live Execution Telemetry
  app.get('/api/system/environment', (req, res) => {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    res.json(getFullEnvironmentReport(refresh));
  });

  app.get('/api/agent/tasks', (_req, res) => {
    res.json({ tasks: getActiveTasksSnapshot() });
  });

  app.get('/api/agent/context/:sessionId', (req, res) => {
    const session = getSessionContext(req.params.sessionId);
    const activeProject = getProjectContext(session.activeProjectName);
    res.json({
      session,
      activeProject,
      projects: listProjectContexts(),
    });
  });

  const updateContextSchema = z.object({
    activeProjectName: z.string().max(64).optional(),
    preferredEditorId: z.string().max(64).optional(),
    preferredEditorName: z.string().max(80).optional(),
    preferredBrowserMode: z.boolean().optional(),
    lastFramework: z.string().max(80).optional(),
  });

  app.put('/api/agent/context/:sessionId', (req, res) => {
    const parsed = updateContextSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid context update payload.' });
      return;
    }
    const updated = updateSessionContext(req.params.sessionId, parsed.data);
    res.json(updated);
  });

  app.delete('/api/agent/context/:sessionId', (req, res) => {
    const cleared = clearSessionContext(req.params.sessionId);
    res.json({ ok: true, cleared });
  });

  // Modular API Route Groups
  registerVoiceAndVisionRoutes(app);
  registerMemoryAndProductivityRoutes(app);
  registerSystemRoutes(app);
  registerWorkspaceAndProjectRoutes(app);
  registerLicenseRoutes(app);

  // Global Express Error Handler for /api/* routes (prevents stack trace leaks in production)
  app.use('/api', globalErrorHandler);

  // Mount Static Production Build or Vite Dev Middleware
  const distDir = options.distDir?.trim()
    ? path.resolve(options.distDir.trim())
    : process.env.VSMART_DIST_DIR?.trim()
      ? path.resolve(process.env.VSMART_DIST_DIR.trim())
      : path.resolve(process.cwd(), 'dist');

  const isDistFresh = (): boolean => {
    const distIndex = path.join(distDir, 'index.html');
    if (!fs.existsSync(distIndex)) return false;
    const distMtime = fs.statSync(distIndex).mtimeMs;
    const rootIndex = path.resolve(process.cwd(), 'index.html');
    if (fs.existsSync(rootIndex) && fs.statSync(rootIndex).mtimeMs > distMtime) {
      return false;
    }
    const srcDir = path.resolve(process.cwd(), 'src');
    const stack = [srcDir];
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (!fs.existsSync(current)) continue;
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (fs.statSync(full).mtimeMs > distMtime) {
          return false;
        }
      }
    }
    return true;
  };

  // Serve prebuilt dist/ in production OR in HMR-disabled preview when dist/ is up-to-date
  // (reduces initial browser load from 56+ unbundled ES module requests to ~3 cached requests)
  const servePrebuiltDist =
    process.env.NODE_ENV === 'production' ||
    (process.env.DISABLE_HMR === 'true' && isDistFresh());

  if (!servePrebuiltDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}aistudio${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(globalErrorHandler);

  const preferredPort = options.port ?? (Number(process.env.PORT) || DEFAULT_PORT);
  // Default to loopback (127.0.0.1) to prevent unauthenticated LAN exposure.
  // Set HOST=0.0.0.0 explicitly if running inside a container or reverse proxy.
  const host = options.host ?? (process.env.HOST?.trim() || '127.0.0.1');

  const listenOnPort = (portToTry: number) =>
    new Promise<import('node:http').Server>((resolve, reject) => {
      const srv = app.listen(portToTry, host);
      const onListening = () => {
        srv.off('error', onError);
        resolve(srv);
      };
      const onError = (err: NodeJS.ErrnoException) => {
        srv.off('listening', onListening);
        reject(err);
      };
      srv.once('listening', onListening);
      srv.once('error', onError);
    });

  let server: import('node:http').Server;
  try {
    server = await listenOnPort(preferredPort);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (options.allowFallbackPort && code === 'EADDRINUSE' && preferredPort !== 0) {
      server = await listenOnPort(0);
    } else {
      throw err;
    }
  }

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : preferredPort;
  const displayHost = host === '0.0.0.0' ? 'localhost' : host;
  const url = `http://${displayHost}:${actualPort}`;
  logger.info('VSmart AI server started', { url, host, port: actualPort });
  return { server, port: actualPort, url };
}

if (process.env.VSMART_EMBEDDED_SERVER !== '1') {
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection in server process', { error: reason });
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception in server process', { error: err });
    process.exit(1);
  });

  startServer().catch((err) => {
    logger.error('Failed to start VSmart AI server', { error: err });
    process.exit(1);
  });
}
