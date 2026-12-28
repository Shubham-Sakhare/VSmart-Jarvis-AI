import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { ThinkingLevel } from '@google/genai';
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
import { getGeminiClient, getGeminiTtsClient, isGeminiConfigured } from './server/services/geminiClient.ts';
import { getCurrentDeviceLicenseStatus } from './server/services/licenseService.ts';
import { pcm24kMonoToWavBase64, streamNativeLiveAudio } from './server/services/liveAudioService.ts';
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

  // Modular API Route Groups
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
