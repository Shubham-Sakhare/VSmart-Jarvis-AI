import 'dotenv/config';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import type { AppSettings, ChatSession, RoutineItem, WorkspaceFileEntry } from './shared/types.ts';
import { getActiveTasksSnapshot, runOrchestrator } from './server/services/aiOrchestrator.ts';
import {
  clearSessionContext,
  getProjectContext,
  getSessionContext,
  listProjectContexts,
  recordToolOutcomeInContext,
  setPreferredApp,
  updateSessionContext,
} from './server/services/contextManager.ts';
import { getFullEnvironmentReport } from './server/services/environmentAnalyzer.ts';
import { getGeminiClient, getGeminiTtsClient, isGeminiConfigured } from './server/services/geminiClient.ts';
import {
  activateCurrentDevice,
  activateLicenseLocally,
  deactivateCurrentDevice,
  deactivateLicenseLocally,
  getCurrentDeviceLicenseStatus,
  issueLicenseRecord,
  listIssuedLicenses,
  maskLicenseKey,
  revokeLicenseRecord,
} from './server/services/licenseService.ts';
import { pcm24kMonoToWavBase64, streamNativeLiveAudio } from './server/services/liveAudioService.ts';
import { deleteMemory, listMemories, saveMemory, updateMemory } from './server/services/memoryManager.ts';
import { detectOllamaStatus, getHardwareProfile } from './server/services/ollamaService.ts';
import {
  createProjectSnapshot,
  diffSnapshotAgainstCurrent,
  listProjectSnapshots,
  restoreProjectSnapshot,
} from './server/services/projectSnapshotService.ts';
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
} from './server/services/projectStudioService.ts';
import { saveAndExtractUploadedDocument } from './server/services/documentParserService.ts';
import {
  captureNativeOsScreenshot,
  listSavedScreenshots,
  saveScreenshotDataUrl,
} from './server/services/screenshotService.ts';
import { ensureInitialized, readStore, resolveSandboxPath, WORKSPACE_ROOT, writeStore } from './server/services/store.ts';
import {
  discoverInstalledSystemApps,
  launchDiscoveredSystemApp,
} from './server/services/systemAppsService.ts';
import {
  getManagedServers,
  stopLocalProjectServer,
} from './server/services/systemDiagnosticsService.ts';
import { buildSystemBriefing } from './server/services/systemBriefing.ts';
import {
  analyzeDevEnvironment,
  openProjectInDetectedEditor,
} from './server/services/codeEditorService.ts';
import { executeTool } from './server/services/toolExecutor.ts';
import { getToolCatalog, getToolDefinition } from './server/services/toolRegistry.ts';
import { checkForSoftwareUpdates } from './server/services/updateService.ts';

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
  app.use(express.json({ limit: '25mb' }));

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

  // ─── External Folder (Open Folder) API ────────────────────────────────────
  // List all trusted external folders
  app.get('/api/workspace/folders', (_req, res) => {
    const store = readStore();
    res.json({ folders: store.trustedExternalFolders ?? [] });
  });

  // Add a new trusted external folder
  app.post('/api/workspace/folders', (req, res) => {
    const { absPath, label } = req.body as { absPath?: string; label?: string };
    if (!absPath || typeof absPath !== 'string') {
      res.status(400).json({ error: 'absPath is required.' });
      return;
    }
    const cleanPath = path.resolve(absPath.trim());
    if (!fs.existsSync(cleanPath)) {
      res.status(400).json({ error: `Folder not found: "${cleanPath}"` });
      return;
    }
    const stat = fs.statSync(cleanPath);
    if (!stat.isDirectory()) {
      res.status(400).json({ error: `Path is not a folder: "${cleanPath}"` });
      return;
    }
    const store = readStore();
    const existing = (store.trustedExternalFolders ?? []).find((f) => path.resolve(f.absPath) === cleanPath);
    if (existing) {
      res.json({ ok: true, folder: existing, alreadyAdded: true });
      return;
    }
    const folderLabel = label?.trim() || path.basename(cleanPath);
    const newFolder = {
      id: `ext_${Date.now()}`,
      absPath: cleanPath,
      label: folderLabel,
      addedAt: new Date().toISOString(),
    };
    store.trustedExternalFolders = [...(store.trustedExternalFolders ?? []), newFolder];
    writeStore(store);
    res.json({ ok: true, folder: newFolder });
  });

  // Remove a trusted external folder
  app.delete('/api/workspace/folders/:id', (req, res) => {
    const { id } = req.params;
    const store = readStore();
    const before = (store.trustedExternalFolders ?? []).length;
    store.trustedExternalFolders = (store.trustedExternalFolders ?? []).filter((f) => f.id !== id);
    if (store.trustedExternalFolders.length === before) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }
    writeStore(store);
    res.json({ ok: true });
  });

  // List files inside a trusted external folder
  app.get('/api/workspace/folders/:id/files', (req, res) => {
    const { id } = req.params;
    const store = readStore();
    const folder = (store.trustedExternalFolders ?? []).find((f) => f.id === id);
    if (!folder) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }
    try {
      const entries = fs.readdirSync(folder.absPath, { withFileTypes: true })
        .filter((e) => !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== '.git')
        .map((e) => ({
          name: e.name,
          type: e.isDirectory() ? 'directory' : 'file',
          path: path.join(folder.absPath, e.name),
          sizeBytes: e.isFile() ? fs.statSync(path.join(folder.absPath, e.name)).size : 0,
        }))
        .sort((a, b) => (a.type !== b.type ? (a.type === 'directory' ? -1 : 1) : a.name.localeCompare(b.name)));
      res.json({ ok: true, folder, entries });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not read folder.' });
    }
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
  app.post('/api/chat/stream', async (req, res) => {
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
  app.post('/api/tools/execute', async (req, res) => {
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

  // Voice STT (Gemini 3.5 Transcribe + Gemini 4 Hydrogen fallback + optional local Whisper)
  app.post('/api/voice/transcribe', async (req, res) => {
    const {
      audioBase64,
      mimeType = 'audio/webm',
      languageHint = 'auto',
      voicePreset = 'standard',
    } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      languageHint?: string;
      voicePreset?: string;
    };

    if (!audioBase64) {
      res.status(400).json({ error: 'audioBase64 is required.' });
      return;
    }

    const normalizedMime = mimeType.split(';')[0].trim() || 'audio/webm';
    const cleaned = audioBase64.replace(/^data:audio\/[a-zA-Z0-9.+;= -]+;base64,/, '').trim();
    if (!cleaned || cleaned.length < 3200) {
      res.json({ transcript: '' });
      return;
    }

    const SERVER_HALLUCINATION_RE =
      /^(?:thank you(?: so much| very much)?(?: for watching)?|thanks(?: a lot| so much)?(?: for watching)?|please subscribe|like and subscribe|subtitles? by.*|amara\.org.*|captioning by.*|transcribed by.*|bye(?: bye)?|goodbye|foreign|applause|laughter|music|you|uh+|um+|hmm+|धन्यवाद|वीडियो देखने के लिए धन्यवाद|सब्सक्राइब(?: करें)?|सदस्यता लें|चैनल को सब्सक्राइब(?: करें)?|लाइक और सब्सक्राइब(?: करें)?|लाइक और शेयर(?: करें)?|बेल आइकन दबाएं|आभार|अलविदा|बाय(?: बाय)?|\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?)$/i;

    const cleanTranscript = (raw: string): string => {
      const trimmed = raw
        .replace(/^["'`]+|["'`]+$/g, '')
        .replace(/\[(silence|inaudible|noise|background noise|music|blank_audio|applause|laughter)\]/gi, '')
        .replace(/\((silence|inaudible|noise|background noise|music|applause|laughter)\)/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const stripped = trimmed.replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').trim();
      if (stripped.length < 2) return '';
      if (SERVER_HALLUCINATION_RE.test(trimmed) || SERVER_HALLUCINATION_RE.test(stripped)) {
        return '';
      }
      return trimmed;
    };

    // If Gemini is not configured, try local Whisper server if running (fast 3s timeout)
    if (!isGeminiConfigured()) {
      const whisperUrl = readStore().settings.ai.whisperUrl?.trim();
      if (whisperUrl) {
        try {
          const audioBuf = Buffer.from(cleaned, 'base64');
          const form = new FormData();
          form.append('audio_file', new Blob([audioBuf], { type: normalizedMime }), 'speech.webm');
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 3000);
          try {
            const wRes = await fetch(whisperUrl, {
              method: 'POST',
              body: form,
              signal: ctrl.signal,
            });
            if (wRes.ok) {
              const contentType = wRes.headers.get('content-type') || '';
              const text = contentType.includes('application/json')
                ? String(((await wRes.json()) as { text?: string; transcript?: string }).text ?? '')
                : await wRes.text();
              res.json({ transcript: cleanTranscript(text) });
              return;
            }
          } finally {
            clearTimeout(timer);
          }
        } catch {
          // Local Whisper not running; fall through cleanly
        }
      }
      res.status(503).json({
        transcript: '',
        error: 'Server audio transcription requires GEMINI_API_KEY. Browser speech recognition remains active.',
      });
      return;
    }

    const promptHint =
      voicePreset === 'indian_contextual_english'
        ? 'Transcribe accurately for a speaker with a regional Indian English accent. Pay careful attention to Indian English cadence, consonant clusters, and Indian names/terms while keeping standard English spelling. Output ONLY the clean spoken transcript. If there is only silence or background noise, output an empty string.'
        : languageHint === 'hi-IN'
          ? 'Transcribe accurately in natural Hindi (Devanagari script) or everyday Hinglish exactly as spoken by an Indian user giving voice assistant commands (like opening apps, creating folders/notes/reminders, or asking questions). Output ONLY the clean spoken transcript with no commentary. If there is only silence or background noise, output an empty string.'
          : languageHint === 'mr-IN'
            ? 'Transcribe accurately in Marathi/English as spoken. Output ONLY the clean transcript. If there is only silence or noise, output an empty string.'
            : 'Transcribe accurately. The speaker speaks natural Hindi, Hinglish, Indian English, or Marathi. Output ONLY the clean transcript. If there is only silence or background noise, output an empty string.';

    const cleanTranscriptWithTimestamps = (raw: string): string => {
      const cleanedText = cleanTranscript(raw).replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?$/g, '').trim();
      return cleanedText.length >= 2 ? cleanedText : '';
    };

    // gemini-3.5-transcribe requires v1beta (SDK 3.x default client uses v1 which returns 404).
    const aiBeta = getGeminiTtsClient();
    const aiV1 = getGeminiClient();
    const sttCandidates: Array<{ model: string; client: typeof aiBeta; thinkingMinimal?: boolean }> = [
      { model: 'gemini-3.5-transcribe', client: aiBeta },
      { model: 'gemini-3.5-flash-lite', client: aiV1, thinkingMinimal: true },
      { model: 'gemini-helium', client: aiV1, thinkingMinimal: true },
    ];
    let lastError = 'Transcription failed';
    let lastStatus = 500;
    let attempted = 0;

    for (const candidate of sttCandidates) {
      if (isTtsModelCoolingDown(candidate.model)) continue;
      attempted++;
      try {
        const response = await candidate.client.models.generateContent({
          model: candidate.model,
          contents: {
            parts: [
              { inlineData: { mimeType: normalizedMime, data: cleaned } },
              { text: promptHint },
            ],
          },
          ...(candidate.thinkingMinimal
            ? { config: { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } }
            : {}),
        });
        res.json({ transcript: cleanTranscriptWithTimestamps(response.text ?? '') });
        return;
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastError = err instanceof Error ? err.message : lastError;
        if (status === 429) {
          ttsModelCooldownUntil.set(candidate.model, Date.now() + 2 * 60_000);
        } else if (status === 503) {
          ttsModelCooldownUntil.set(candidate.model, Date.now() + 45_000);
        }
      }
    }

    if (attempted === 0) {
      lastStatus = 429;
    }

    res.status(lastStatus === 429 ? 429 : lastStatus === 503 ? 503 : 500).json({
      transcript: '',
      error:
        lastStatus === 429
          ? 'Voice transcription rate limit reached. Using browser speech fallback.'
          : lastError,
    });
  });

  const ttsCache = new Map<string, string>();
  const ALLOWED_TTS_VOICES = new Set(['KoreExpressive', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
  const MALE_TTS_VOICES = new Set(['Charon', 'Puck', 'Fenrir']);
  const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
  const EXPRESSIVE_TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;
  const ttsModelCooldownUntil = new Map<string, number>();

  type SpeechEmotion = 'funny' | 'empathetic' | 'excited' | 'warm';

  const FUNNY_EMOTION_RE =
    /(हाहा+|हहा+|हीही+|हंसी|हँसी|मज़ाक|मजाक|फनी|जोक|चुटकुला|मुस्कुरा|\bhaha+\b|\bhehe+\b|\bhihi+\b|\blol\b|\bfunny\b|\bjoke\b|\bhilarious\b|[😂🤣😄😆😁😉])/i;
  const EMPATHETIC_EMOTION_RE =
    /(उदास|थक|थकान|टेंशन|परेशान|दुख|चिंता|फिक्र|माफ़|माफ|सॉरी|अकेला|तनाव|आराम कर|हिम्मत|\bsad\b|\btired\b|\bstress|\bworried\b|\bsorry\b|\bupset\b|\blonely\b|\bexhausted\b)/i;
  const EXCITED_EMOTION_RE =
    /(वाह|कमाल|शानदार|ज़बरदस्त|जबरदस्त|बधाई|मज़ा आ|सुपर|जीत गए|\bcongrats\b|\bawesome\b|\bamazing\b|\bfantastic\b|\bwoohoo\b|[🎉✨🥳])/i;

  function detectSpeechEmotion(text: string): SpeechEmotion {
    if (FUNNY_EMOTION_RE.test(text)) return 'funny';
    if (EMPATHETIC_EMOTION_RE.test(text)) return 'empathetic';
    if (EXCITED_EMOTION_RE.test(text)) return 'excited';
    return 'warm';
  }

  function isTtsModelCoolingDown(model: string): boolean {
    const until = ttsModelCooldownUntil.get(model);
    if (!until) return false;
    if (Date.now() >= until) {
      ttsModelCooldownUntil.delete(model);
      return false;
    }
    return true;
  }

  function getTtsErrorStatus(err: unknown): number {
    const msg = err instanceof Error ? err.message : String(err);
    if (/(429|RESOURCE_EXHAUSTED|rate[\s_-]*(?:limit|exceed)|quota|too many requests)/i.test(msg)) return 429;
    if (/(503|UNAVAILABLE|overloaded)/i.test(msg)) return 503;
    return 500;
  }

  function resolvePrebuiltVoice(voiceName: string): string {
    if (voiceName === 'KoreExpressive') return 'Kore';
    return ALLOWED_TTS_VOICES.has(voiceName) ? voiceName : 'Kore';
  }

  function buildServerTtsStyle(voiceName: string, emotion: SpeechEmotion, clientStyle?: string): string {
    const isExpressive = voiceName === 'KoreExpressive';
    if (MALE_TTS_VOICES.has(voiceName)) {
      if (clientStyle?.trim()) return clientStyle.trim();
      return 'Clear, confident, warm Indian male voice with fluent native Hindi and English pronunciation, steady natural pacing like a real human JARVIS assistant';
    }

    if (isExpressive) {
      switch (emotion) {
        case 'funny':
          return 'Real, natural, expressive young Indian woman speaking fluent Hindi with genuine amusement, warmth, and a light natural laugh in her voice—smiling like a close human friend, never robotic';
        case 'empathetic':
          return 'Gentle, deeply caring, empathetic real Indian woman speaking soft, comforting Hindi with genuine emotional warmth and tenderness, slightly slower soothing cadence';
        case 'excited':
          return 'Bright, joyful, genuinely enthusiastic real Indian woman speaking lively Hindi with a smiling expressive voice and natural Indian inflection';
        default:
          return 'Real, lifelike, emotionally expressive Indian woman speaking fluent everyday Hindi and English with natural human warmth, subtle smile, and genuine empathy—sounds completely human';
      }
    }

    if (emotion === 'funny') {
      return 'Warm, expressive Indian female voice speaking natural Hindi with a light smile and genuine amusement';
    }
    if (emotion === 'empathetic') {
      return 'Soft, caring, empathetic Indian female voice speaking gentle reassuring Hindi with warmth';
    }
    return (
      clientStyle?.trim() ||
      'Clear, warm, natural Indian female voice with fluent native Hindi and English pronunciation and polite conversational tone'
    );
  }

  function prepareTextForTtsModel(
    rawText: string,
    model: string,
    isExpressive: boolean,
    emotion: SpeechEmotion
  ): string {
    // Strip emojis so TTS never speaks emoji names
    const withoutEmojis = rawText
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (model === 'gemini-3.8-flash-tts' && isExpressive) {
      let expressive = withoutEmojis
        .replace(/(?:हाहा+|हहा+|हीही+|\bhaha+\b|\bhehe+\b|\bhihi+\b)[!,.।]*/gi, '<laugh>')
        .replace(/(<laugh>\s*){2,}/g, '<laugh> ')
        .trim();

      if (emotion === 'funny' && !expressive.includes('<laugh>')) {
        expressive = `<laugh> ${expressive}`;
      } else if (emotion === 'empathetic' && !expressive.includes('<breath>')) {
        expressive = `<breath> ${expressive}`;
      }
      return expressive;
    }

    // Fallback models must never receive literal <laugh>/<breath> tags
    return withoutEmojis
      .replace(/<(laugh|breath|gasp)>/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getAvailableTtsModels(preferExpressive: boolean): string[] {
    const order = preferExpressive ? EXPRESSIVE_TTS_MODELS : TTS_MODELS;
    return order.filter((m) => !isTtsModelCoolingDown(m));
  }

  // Low-latency Streaming Native Human Audio (Gemini 4 Live Native Audio -> Gemini 3.8 TTS fallback -> raw 24kHz 16-bit LE PCM chunks)
  app.post('/api/voice/tts/stream', async (req, res) => {
    const {
      text,
      voiceName = 'KoreExpressive',
      style,
    } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: 'text is required.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY not configured for server TTS.' });
      return;
    }

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    const requestedVoice = ALLOWED_TTS_VOICES.has(voiceName) ? voiceName : 'KoreExpressive';
    const isExpressive = requestedVoice === 'KoreExpressive';
    const prebuiltVoice = resolvePrebuiltVoice(requestedVoice);
    const trimmedText = text.trim().slice(0, 1200);
    const emotion = detectSpeechEmotion(trimmedText);
    const effectiveStyle = buildServerTtsStyle(requestedVoice, emotion, style);

    let lastStatus = 500;
    let lastMsg = 'Streaming TTS failed';
    let attempted = 0;

    // 1. Primary: Gemini 4 Live Native Human Audio (real human laughter, feelings, 24kHz PCM, high availability)
    if (!isTtsModelCoolingDown('gemini-4-live')) {
      attempted++;
      try {
        let wroteAny = false;
        const liveBytes = await streamNativeLiveAudio({
          text: trimmedText,
          prebuiltVoiceName: prebuiltVoice,
          emotion,
          isExpressive,
          signal: abortController.signal,
          onPcmChunk: (pcmChunk) => {
            if (abortController.signal.aborted || res.writableEnded) return;
            if (!res.headersSent) {
              res.setHeader('Content-Type', 'audio/l16;rate=24000;channels=1');
              res.setHeader('Cache-Control', 'no-cache, no-transform');
              res.setHeader('X-TTS-Model', 'gemini-4-live');
              res.setHeader('X-TTS-Voice', requestedVoice);
              res.setHeader('X-TTS-Emotion', emotion);
              res.flushHeaders?.();
            }
            res.write(pcmChunk);
            wroteAny = true;
          },
        });

        if (wroteAny || liveBytes > 0 || abortController.signal.aborted) {
          if (!res.writableEnded) res.end();
          return;
        }
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastMsg = err instanceof Error ? err.message : 'Gemini 4 Live audio failed';
        if (status === 429) {
          ttsModelCooldownUntil.set('gemini-4-live', Date.now() + 2 * 60_000);
        } else if (status === 503) {
          ttsModelCooldownUntil.set('gemini-4-live', Date.now() + 45_000);
        }
        if (res.headersSent) {
          if (!res.writableEnded) res.end();
          return;
        }
      }
    }

    // 2. Fallback: Gemini 3.8 TTS models
    const ttsAi = getGeminiTtsClient();
    const candidateModels = getAvailableTtsModels(isExpressive);

    for (const model of candidateModels) {
      if (abortController.signal.aborted) break;
      attempted++;
      try {
        const spokenText = prepareTextForTtsModel(trimmedText, model, isExpressive, emotion);
        const responseStream = await ttsAi.models.generateContentStream({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: spokenText,
                  speechMetadata: { style: effectiveStyle },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: prebuiltVoice },
              },
            },
          },
        });

        let wroteAny = false;
        for await (const chunk of responseStream) {
          if (abortController.signal.aborted) break;
          const data = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (data) {
            if (!res.headersSent) {
              res.setHeader('Content-Type', 'audio/l16;rate=24000;channels=1');
              res.setHeader('Cache-Control', 'no-cache, no-transform');
              res.setHeader('X-TTS-Model', model);
              res.setHeader('X-TTS-Voice', requestedVoice);
              res.setHeader('X-TTS-Emotion', emotion);
              res.flushHeaders?.();
            }
            res.write(Buffer.from(data, 'base64'));
            wroteAny = true;
          }
        }

        if (wroteAny || abortController.signal.aborted) {
          if (!res.writableEnded) res.end();
          return;
        }
        lastMsg = `TTS model ${model} returned empty audio stream.`;
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastMsg = err instanceof Error ? err.message : 'Streaming TTS failed';
        if (status === 429) {
          ttsModelCooldownUntil.set(model, Date.now() + 10 * 60_000);
        } else if (status === 503) {
          ttsModelCooldownUntil.set(model, Date.now() + 90_000);
        }
        if (res.headersSent) {
          if (!res.writableEnded) res.end();
          return;
        }
      }
    }

    if (!res.headersSent) {
      if (attempted === 0) {
        lastStatus = 429;
        lastMsg = 'TTS models are temporarily cooling down after rate limit.';
      }
      res.status(lastStatus).json({ error: lastMsg });
    } else if (!res.writableEnded) {
      res.end();
    }
  });

  // Natural TTS WAV (Gemini 4 Live Native Audio -> Gemini 3.8 TTS fallback -> WAV with LRU cache)
  app.post('/api/voice/tts', async (req, res) => {
    const {
      text,
      voiceName = 'KoreExpressive',
      style,
    } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: 'text is required.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY not configured for server TTS.' });
      return;
    }

    const requestedVoice = ALLOWED_TTS_VOICES.has(voiceName) ? voiceName : 'KoreExpressive';
    const isExpressive = requestedVoice === 'KoreExpressive';
    const prebuiltVoice = resolvePrebuiltVoice(requestedVoice);
    const trimmedText = text.trim().slice(0, 1200);
    const emotion = detectSpeechEmotion(trimmedText);
    const effectiveStyle = buildServerTtsStyle(requestedVoice, emotion, style);
    const cacheKey = `${requestedVoice}::${emotion}::${effectiveStyle.slice(0, 40)}::${trimmedText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json({ audioBase64: cached, mimeType: 'audio/wav', cached: true, voiceName: requestedVoice, emotion });
      return;
    }

    let lastStatus = 500;
    let lastMsg = 'TTS generation failed';
    let attempted = 0;

    // 1. Primary: Gemini 4 Live Native Human Audio -> RIFF WAV
    if (!isTtsModelCoolingDown('gemini-4-live')) {
      attempted++;
      try {
        const pcmChunks: Buffer[] = [];
        const totalBytes = await streamNativeLiveAudio({
          text: trimmedText,
          prebuiltVoiceName: prebuiltVoice,
          emotion,
          isExpressive,
          onPcmChunk: (chunk) => pcmChunks.push(chunk),
        });
        if (totalBytes > 0 && pcmChunks.length > 0) {
          const base64Audio = pcm24kMonoToWavBase64(pcmChunks);
          if (ttsCache.size >= 40) {
            const oldestKey = ttsCache.keys().next().value;
            if (oldestKey) ttsCache.delete(oldestKey);
          }
          ttsCache.set(cacheKey, base64Audio);
          res.json({
            audioBase64: base64Audio,
            mimeType: 'audio/wav',
            model: 'gemini-4-live',
            voiceName: requestedVoice,
            emotion,
          });
          return;
        }
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastMsg = err instanceof Error ? err.message : 'Gemini 4 Live audio failed';
        if (status === 429) {
          ttsModelCooldownUntil.set('gemini-4-live', Date.now() + 2 * 60_000);
        } else if (status === 503) {
          ttsModelCooldownUntil.set('gemini-4-live', Date.now() + 45_000);
        }
      }
    }

    // 2. Fallback: Gemini 3.8 TTS models
    const ttsAi = getGeminiTtsClient();
    const candidateModels = getAvailableTtsModels(isExpressive);

    for (const model of candidateModels) {
      attempted++;
      try {
        const spokenText = prepareTextForTtsModel(trimmedText, model, isExpressive, emotion);
        const response = await ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: spokenText,
                  speechMetadata: { style: effectiveStyle },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: prebuiltVoice },
              },
            },
          },
        });

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          lastMsg = `No audio returned by ${model}.`;
          continue;
        }

        if (ttsCache.size >= 40) {
          const oldestKey = ttsCache.keys().next().value;
          if (oldestKey) ttsCache.delete(oldestKey);
        }
        ttsCache.set(cacheKey, base64Audio);

        res.json({ audioBase64: base64Audio, mimeType: 'audio/wav', model, voiceName: requestedVoice, emotion });
        return;
      } catch (err) {
        const status = getTtsErrorStatus(err);
        lastStatus = status;
        lastMsg = err instanceof Error ? err.message : 'TTS generation failed';
        if (status === 429) {
          ttsModelCooldownUntil.set(model, Date.now() + 10 * 60_000);
        } else if (status === 503) {
          ttsModelCooldownUntil.set(model, Date.now() + 90_000);
        }
      }
    }

    if (attempted === 0) {
      lastStatus = 429;
      lastMsg = 'TTS models are temporarily cooling down after rate limit.';
    }

    res.status(lastStatus).json({ error: lastMsg });
  });

  // Visual Screen Understanding + OCR
  app.post('/api/vision/analyze', async (req, res) => {
    const { imageBase64, question = 'Describe what is on screen and extract any key text or errors.' } = req.body as {
      imageBase64?: string;
      question?: string;
    };

    if (!imageBase64) {
      res.status(400).json({ error: 'imageBase64 is required.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY is required for visual screen understanding.' });
      return;
    }

    if (isTtsModelCoolingDown('gemini-4-hydrogen')) {
      res.status(429).json({ error: 'Vision model is temporarily cooling down after rate limit.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const cleaned = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType: 'image/png', data: cleaned } },
            {
              text: `Analyze this screen capture carefully. Perform OCR on visible errors, UI labels, buttons, or documents, and answer: ${question}`,
            },
          ],
        },
      });
      res.json({ analysis: response.text ?? '' });
    } catch (err) {
      const status = getTtsErrorStatus(err);
      if (status === 429) {
        ttsModelCooldownUntil.set('gemini-4-hydrogen', Date.now() + 90_000);
      } else if (status === 503) {
        ttsModelCooldownUntil.set('gemini-4-hydrogen', Date.now() + 45_000);
      }
      const msg = err instanceof Error ? err.message : 'Screen analysis failed';
      res.status(status).json({ error: msg });
    }
  });

  // Persistent Memory CRUD
  app.get('/api/memories', (_req, res) => {
    res.json(listMemories());
  });

  app.post('/api/memories', (req, res) => {
    const { category = 'instruction', key, value } = req.body as {
      category?: 'profile' | 'preference' | 'project' | 'instruction' | 'app';
      key?: string;
      value?: string;
    };
    if (!key?.trim() || !value?.trim()) {
      res.status(400).json({ error: 'Both key and value are required.' });
      return;
    }
    const result = saveMemory({ category, key, value, approved: true });
    res.json(result);
  });

  app.patch('/api/memories/:id', (req, res) => {
    const updated = updateMemory(req.params.id, req.body);
    if (!updated) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/memories/:id', (req, res) => {
    const deleted = deleteMemory(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Productivity: Reminders, Notes, Tasks
  app.get('/api/productivity', (_req, res) => {
    const store = readStore();
    res.json({
      reminders: store.reminders,
      notes: store.notes,
      tasks: store.tasks,
    });
  });

  app.post('/api/reminders', (req, res) => {
    const { title, dueAt } = req.body as { title?: string; dueAt?: string };
    if (!title?.trim()) {
      res.status(400).json({ error: 'Reminder title is required.' });
      return;
    }
    const store = readStore();
    const item = {
      id: `rem_${randomUUID().slice(0, 8)}`,
      title: title.trim(),
      dueAt: dueAt || new Date(Date.now() + 86400000).toISOString(),
      completed: false,
      createdAt: new Date().toISOString(),
    };
    store.reminders.unshift(item);
    writeStore(store);
    res.json(item);
  });

  app.patch('/api/reminders/:id', (req, res) => {
    const store = readStore();
    const found = store.reminders.find((r) => r.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    if (typeof req.body.completed === 'boolean') found.completed = req.body.completed;
    if (typeof req.body.title === 'string') found.title = req.body.title;
    writeStore(store);
    res.json(found);
  });

  app.delete('/api/reminders/:id', (req, res) => {
    const store = readStore();
    store.reminders = store.reminders.filter((r) => r.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  app.patch('/api/tasks/:id', (req, res) => {
    const store = readStore();
    const found = store.tasks.find((t) => t.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    if (req.body.status) found.status = req.body.status;
    writeStore(store);
    res.json(found);
  });

  // Live JARVIS System Briefing & Telemetry
  app.get('/api/system/briefing', (_req, res) => {
    res.json(buildSystemBriefing());
  });

  // Real Installed System Apps Discovery & Server-Validated Launcher
  const launchSystemAppSchema = z.object({
    appId: z.string().trim().min(2).max(120),
  });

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
    const target = typeof req.body?.target === 'string' || typeof req.body?.target === 'number'
      ? req.body.target
      : '';
    if (!String(target).trim()) {
      res.status(400).json({ ok: false, message: 'Server project name or port is required.' });
      return;
    }
    const result = await stopLocalProjectServer(target);
    res.status(result.ok ? 200 : 404).json(result);
  });

  // Persist user's chosen app/software for a category (editor, browser, media, etc.)
  const appPrefSchema = z.object({
    sessionId: z.string().max(120).optional(),
    category: z.string().min(2).max(40),
    appId: z.string().min(1).max(80),
    appName: z.string().min(1).max(80),
    projectName: z.string().max(64).optional(),
  });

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

  // Screenshot Capture (Native OS Fallback) & Sandboxed Save
  const saveScreenshotSchema = z.object({
    dataUrl: z.string().min(32).max(15_000_000),
  });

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

  // Document & PDF Upload + Text Extraction for Chat/Voice Q&A
  const extractDocumentSchema = z.object({
    filename: z.string().trim().min(1).max(160),
    contentBase64: z.string().min(4).max(12_000_000),
  });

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

  // JARVIS Routines / Multi-Action Macros CRUD + Execution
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

  // Persistent Chat Sessions CRUD (Multi-session JARVIS continuity)
  const saveSessionSchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    messages: z.array(z.record(z.string(), z.unknown())).max(100),
  });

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

  const openProjectEditorSchema = z.object({
    editorId: z.string().trim().min(2).max(64),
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

  const PREVIEW_ERROR_BRIDGE_SCRIPT = `<script>(function(){function send(level,msg,source,line){try{window.parent&&window.parent!==window&&window.parent.postMessage({type:'vsmart_preview_error',level:String(level||'error'),message:String(msg||'').slice(0,500),source:String(source||'').slice(0,160),line:Number(line||0)},'*');}catch(_){}}window.addEventListener('error',function(e){send('error',e.message||'Runtime error',e.filename||'',e.lineno||0);});window.addEventListener('unhandledrejection',function(e){var r=e.reason;send('error',r&&r.message?r.message:String(r||'Unhandled promise rejection'),'',0);});var origErr=console.error;console.error=function(){try{var txt=Array.prototype.slice.call(arguments).map(function(a){return typeof a==='string'?a:(a&&a.message?a.message:JSON.stringify(a));}).join(' ');send('console_error',txt,'console',0);}catch(_){}return origErr.apply(console,arguments);};})();</script>`;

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

    // Inject lightweight runtime error catcher into HTML previews so Code Studio captures live JS errors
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

  // =========================================================================
  // COMMERCIAL LICENSING & 1-LAPTOP HARDWARE LOCK API
  // =========================================================================
  const activateLicenseSchema = z.object({
    licenseKey: z.string().trim().min(10).max(40),
    email: z.string().trim().email().max(160).optional(),
    machineId: z.string().trim().min(6).max(80).optional(),
    deviceName: z.string().trim().max(120).optional(),
  });

  const issueLicenseSchema = z.object({
    customerEmail: z.string().trim().email().max(160),
    customerName: z.string().trim().max(120).optional(),
    plan: z.enum(['standard', 'pro', 'lifetime']).default('pro'),
    validDays: z.number().int().min(1).max(3650).nullable().optional(),
  });

  function isLicenseAdminAuthorized(req: express.Request): boolean {
    const configuredKey = process.env.VSMART_LICENSE_ADMIN_KEY?.trim();
    if (configuredKey) {
      const provided = String(req.headers['x-vsmart-admin-key'] ?? '');
      const a = Buffer.from(provided, 'utf8');
      const b = Buffer.from(configuredKey, 'utf8');
      return a.length === b.length && timingSafeEqual(a, b);
    }
    // Fail closed in production; allow local testing in dev mode when no remote server is attached
    return process.env.NODE_ENV !== 'production';
  }

  app.get('/api/license/status', async (req, res) => {
    const forceVerify = req.query.verify === '1' || req.query.verify === 'true';
    const status = await getCurrentDeviceLicenseStatus({ forceVerify });
    res.json(status);
  });

  app.post('/api/license/activate', async (req, res) => {
    const parsed = activateLicenseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: 'कृपया सही Email और License Key दर्ज करें (जैसे D94D-E66D-99D8-C74C)।',
      });
      return;
    }

    // If a remote client (another laptop) sends its own machineId directly to this server acting as a live license backend
    if (parsed.data.machineId && parsed.data.deviceName && process.env.VSMART_LICENSE_SERVER_MODE === 'authority') {
      const result = activateLicenseLocally({
        licenseKey: parsed.data.licenseKey,
        machineId: parsed.data.machineId,
        deviceName: parsed.data.deviceName,
      });
      if (!result.ok) {
        const httpStatus =
          result.code === 'DEVICE_LIMIT_REACHED' ? 409 : result.code === 'NOT_FOUND' ? 404 : 400;
        res.status(httpStatus).json(result);
        return;
      }
      res.json({
        ok: true,
        token: result.token,
        customerEmail: result.record.customerEmail,
        customerName: result.record.customerName,
        plan: result.record.plan,
        activatedAt: result.record.activatedAt,
        expiresAt: result.record.expiresAt,
      });
      return;
    }

    const activated = await activateCurrentDevice(parsed.data.licenseKey, {
      email: parsed.data.email,
    });
    if (!activated.ok) {
      res.status(activated.httpStatus).json({
        ok: false,
        code: activated.code,
        error: activated.error,
      });
      return;
    }
    res.json({ ok: true, status: activated.status });
  });

  app.post('/api/license/verify', async (_req, res) => {
    const status = await getCurrentDeviceLicenseStatus({ forceVerify: true });
    res.json({ ok: status.activated, status });
  });

  app.post('/api/license/deactivate', async (_req, res) => {
    const result = await deactivateCurrentDevice();
    const status = await getCurrentDeviceLicenseStatus();
    res.json({ ...result, status });
  });

  // Payment Webhook / Admin License Key Issuance (generates unique VSMART-XXXX-XXXX-XXXX key)
  app.post('/api/license/issue', (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: 'Unauthorized license issuance request.' });
      return;
    }
    const parsed = issueLicenseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid customerEmail is required.' });
      return;
    }
    const record = issueLicenseRecord({
      customerEmail: parsed.data.customerEmail,
      customerName: parsed.data.customerName,
      plan: parsed.data.plan,
      validDays: parsed.data.validDays ?? (parsed.data.plan === 'lifetime' ? null : 365),
    });
    res.status(201).json({ ok: true, license: record });
  });

  app.get('/api/license/admin/list', (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const list = listIssuedLicenses().map((r) => ({
      ...r,
      maskedKey: maskLicenseKey(r.licenseKey),
    }));
    res.json({ licenses: list });
  });

  app.post('/api/license/admin/reset-device', (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const licenseKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey : '';
    const result = deactivateLicenseLocally({
      licenseKey,
      machineId: '',
      forceAdminReset: true,
    });
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/license/admin/revoke', (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const licenseKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey : '';
    const ok = revokeLicenseRecord(licenseKey);
    res.status(ok ? 200 : 404).json({ ok });
  });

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

  const preferredPort = options.port ?? (Number(process.env.PORT) || DEFAULT_PORT);
  // Always bind to 127.0.0.1 in packaged mode for security — never expose to network
  const host = options.host ?? (process.env.VSMART_EMBEDDED_SERVER === '1' ? '127.0.0.1' : '0.0.0.0');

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
      // Port busy — try next ports sequentially instead of random port 0
      let fallbackServer: import('node:http').Server | null = null;
      for (const tryPort of [3001, 3002, 3003, 3004, 3005]) {
        try {
          fallbackServer = await listenOnPort(tryPort);
          break;
        } catch {
          // Try next
        }
      }
      if (!fallbackServer) {
        fallbackServer = await listenOnPort(0); // last resort: OS assigns free port
      }
      server = fallbackServer;
    } else {
      throw err;
    }
  }

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : preferredPort;
  const displayHost = (host === '0.0.0.0' || host === '127.0.0.1') ? '127.0.0.1' : host;
  const url = `http://${displayHost}:${actualPort}`;
  console.log(`VSmart AI server running on ${url}`);
  return { server, port: actualPort, url };
}

if (process.env.VSMART_EMBEDDED_SERVER !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start VSmart AI server:', err);
    process.exit(1);
  });
}
