import type { AssistantToneId, LanguageMode, TTSSettings, ToolCallRecord } from '../../shared/types.ts';

export type VoiceGender = 'male' | 'female';

export interface StudioVoiceOption {
  id: string;
  label: string;
  shortLabel: string;
  gender: VoiceGender;
}

export const STUDIO_VOICE_OPTIONS: StudioVoiceOption[] = [
  {
    id: 'KoreExpressive',
    label: 'Kore Real — Female (Expressive · Laughs & Emotions)',
    shortLabel: 'Kore Real (Female · Emotional)',
    gender: 'female',
  },
  { id: 'Kore', label: 'Kore — Female (Clear Studio)', shortLabel: 'Kore (Female)', gender: 'female' },
  { id: 'Charon', label: 'Charon — Male (Deep JARVIS)', shortLabel: 'Charon (Male)', gender: 'male' },
  { id: 'Puck', label: 'Puck — Male (Warm Friendly)', shortLabel: 'Puck (Male)', gender: 'male' },
  { id: 'Fenrir', label: 'Fenrir — Male (Bold Executive)', shortLabel: 'Fenrir (Male)', gender: 'male' },
  { id: 'Zephyr', label: 'Zephyr — Female (Soft Natural)', shortLabel: 'Zephyr (Female)', gender: 'female' },
];

const MALE_VOICE_NAMES = new Set(['charon', 'puck', 'fenrir']);

export function getVoiceGender(voiceName?: string): VoiceGender {
  if (!voiceName) return 'female';
  return MALE_VOICE_NAMES.has(voiceName.trim().toLowerCase()) ? 'male' : 'female';
}

function buildToneVoiceStyle(tone: AssistantToneId, voiceName?: string): string | undefined {
  // Let server dynamically detect funny/empathetic/excited/warm emotions for KoreExpressive
  if (voiceName === 'KoreExpressive') return undefined;
  const genderWord = getVoiceGender(voiceName) === 'male' ? 'Indian male' : 'Indian female';
  switch (tone) {
    case 'professional':
      return `Clear, crisp, confident ${genderWord} executive voice with fluent native Hindi and English pronunciation, steady pacing like a real personal assistant`;
    case 'formal':
      return `Poised, refined, respectful ${genderWord} voice with dignified native Hindi and English pronunciation and calm formal cadence`;
    case 'friendly':
    default:
      return `Clear, natural, warm ${genderWord} voice with fluent native Hindi and English pronunciation and friendly conversational tone, speaking to Boss like a real human assistant`;
  }
}

/**
 * Strips markdown, fenced code blocks, raw JSON blobs, bare URLs, and noisy symbols
 * so VSmart speaks naturally like a human assistant.
 */
export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\{[\s\S]{20,}\}/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_~]/g, '')
    .replace(/[#>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALREADY_CONFIRMED_RE =
  /(पूरा हो गया|हो गया|कर दिया|बन गया|तैयार है|पूर्ण झाले|complete(?:d)?|finished|all done|your task is done|(?:kaam (?:poora |pura )?)?ho gaya|ban gaya)/i;

const INTERNAL_READONLY_TOOLS = new Set([
  'get_task_context',
  'inspect_environment',
  'list_project_files',
  'check_local_server',
  'list_running_services',
]);

/**
 * Generates a concise spoken + displayed completion (or honest failure) confirmation line
 * whenever real action tools executed, without falsely announcing completion for failed or
 * confirmation-gated operations.
 */
export function buildTaskCompletionLine(params: {
  language: LanguageMode;
  assistantReply: string;
  toolCalls: ToolCallRecord[];
  hasPendingConfirmation?: boolean;
  hadError?: boolean;
}): string | null {
  const { language, assistantReply, toolCalls, hasPendingConfirmation = false, hadError = false } = params;
  if (hasPendingConfirmation) return null;

  const actionTools = toolCalls.filter((tc) => !INTERNAL_READONLY_TOOLS.has(tc.toolName));
  if (actionTools.length === 0) return null;

  const completedCount = actionTools.filter((tc) => tc.status === 'completed').length;
  const failedCount = actionTools.filter((tc) => tc.status === 'failed').length;

  if (hadError || (failedCount > 0 && completedCount === 0)) {
    switch (language) {
      case 'en-IN':
        return 'Boss, this task ran into an issue and could not be completed.';
      case 'hinglish':
        return 'Boss, is kaam mein ek dikkat aa gayi hai, poora nahi ho saka.';
      case 'mr-IN':
        return 'बॉस, हे काम पूर्ण करताना अडचण आली आहे.';
      case 'hi-IN':
      case 'auto':
      default:
        return 'बॉस, इस काम में एक समस्या आ गई है, इसलिए यह पूरा नहीं हो पाया।';
    }
  }

  if (completedCount === 0) return null;

  // If the assistant reply already explicitly confirmed completion, don't duplicate it
  if (ALREADY_CONFIRMED_RE.test(assistantReply)) {
    return null;
  }

  switch (language) {
    case 'en-IN':
      return 'Boss, your task is complete.';
    case 'hinglish':
      return 'Ji boss, aapka kaam poora ho gaya hai.';
    case 'mr-IN':
      return 'जी बॉस, तुमचे काम पूर्ण झाले आहे.';
    case 'hi-IN':
    case 'auto':
    default:
      return 'जी बॉस, आपका काम पूरा हो गया है।';
  }
}

const HINGLISH_HINT_RE =
  /\b(kya|hai|hain|karo|karna|banao|kholo|boss|ji|haan|nahi|theek|samjhao|batao|chalu|mera|meri|mere|aaj|kal|abhi|karein|karde|dijiye|bhai|yaar)\b/i;

const MALE_BROWSER_VOICE_RE = /madhur|prabhat|rishi|hemant|ravi|male|david|mark|daniel|arjun/i;
const FEMALE_BROWSER_VOICE_RE = /swara|neerja|veena|lekha|kalpana|heera|female|zira|samantha|google हिन्दी|google hindi/i;
const NATURAL_BROWSER_VOICE_RE = /natural|online|google|neural|wavenet/i;
const LEGACY_BROKEN_SAPI_RE = /hemant|kalpana/i;

function scoreBrowserVoice(
  voice: SpeechSynthesisVoice,
  preferHindi: boolean,
  preferredGender?: VoiceGender
): number {
  const lang = voice.lang.toLowerCase();
  const name = voice.name;
  let score = 0;

  if (preferHindi) {
    if (lang.startsWith('hi-in') || lang === 'hi') score += 60;
    else if (lang.startsWith('mr-in')) score += 35;
    else if (lang === 'en-in') score += 20;
    else return -100;
  } else {
    if (lang === 'en-in') score += 60;
    else if (/india|rishi|neerja|prabhat|heera|ravi|veena|lekha/i.test(name)) score += 45;
    else if (lang.startsWith('en')) score += 15;
    else return -100;
  }

  if (NATURAL_BROWSER_VOICE_RE.test(name)) score += 30;
  if (LEGACY_BROKEN_SAPI_RE.test(name)) score -= 18;

  if (preferredGender === 'male') {
    if (MALE_BROWSER_VOICE_RE.test(name)) score += 40;
    else if (FEMALE_BROWSER_VOICE_RE.test(name)) score -= 10;
  } else if (preferredGender === 'female') {
    if (FEMALE_BROWSER_VOICE_RE.test(name)) score += 40;
    else if (MALE_BROWSER_VOICE_RE.test(name)) score -= 10;
  }

  return score;
}

export function selectIndianBrowserVoice(
  voices: SpeechSynthesisVoice[],
  text: string,
  preferredVoiceName?: string
): { voice?: SpeechSynthesisVoice; lang: string } {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const looksHinglish = HINGLISH_HINT_RE.test(text);
  const preferredGender = preferredVoiceName ? getVoiceGender(preferredVoiceName) : undefined;

  if (hasDevanagari) {
    const scored = voices
      .map((v) => ({ v, s: scoreBrowserVoice(v, true, preferredGender) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);

    if (scored.length > 0) {
      return { voice: scored[0].v, lang: scored[0].v.lang };
    }
    const hiVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('hi-in')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('mr-in')) ||
      voices.find((v) => /hindi|madhur|swara|kalpana|hemant/i.test(v.name));
    return { voice: hiVoice, lang: hiVoice?.lang ?? 'hi-IN' };
  }

  const scoredEn = voices
    .map((v) => ({ v, s: scoreBrowserVoice(v, false, preferredGender) }))
    .filter((x) => x.s >= 40)
    .sort((a, b) => b.s - a.s);

  if (scoredEn.length > 0) {
    return { voice: scoredEn[0].v, lang: scoredEn[0].v.lang };
  }

  if (looksHinglish) {
    const scoredHi = voices
      .map((v) => ({ v, s: scoreBrowserVoice(v, true, preferredGender) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    if (scoredHi.length > 0) {
      return { voice: scoredHi[0].v, lang: scoredHi[0].v.lang };
    }
  }

  const fallbackEn = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  return { voice: fallbackEn, lang: 'en-IN' };
}

interface TtsAudioPayload {
  audioBase64: string;
  mimeType: string;
}

interface QueueItem {
  text: string;
  overrideSettings?: TTSSettings;
}

export class TTSEngine {
  private settings: TTSSettings;
  private tone: AssistantToneId = 'friendly';
  private sentenceBuffer = '';
  private queue: QueueItem[] = [];
  private isPlaying = false;
  private aborted = false;
  private currentAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private activeControllers = new Set<AbortController>();
  private geminiQuotaCooldownUntil = 0;
  private onSpeakingChange: (speaking: boolean) => void;

  constructor(settings: TTSSettings, onSpeakingChange: (speaking: boolean) => void) {
    this.settings = settings;
    this.onSpeakingChange = onSpeakingChange;
  }

  updateSettings(settings: TTSSettings, tone?: AssistantToneId): void {
    this.settings = settings;
    if (tone) this.tone = tone;
    if (!settings.enabled) {
      this.interrupt();
    }
  }

  beginStream(): void {
    this.interrupt();
    this.aborted = false;
  }

  private enqueueSentence(cleanText: string, overrideSettings?: TTSSettings): void {
    this.queue.push({ text: cleanText, overrideSettings });
    void this.pumpQueue();
  }

  enqueueDelta(delta: string): void {
    if (!this.settings.enabled || !this.settings.autoSpeak || this.aborted) return;
    this.sentenceBuffer += delta;

    // Wait for a meaningful complete sentence (>= 32 chars) before starting a stream
    // so short replies use 1 smooth TTS call without mid-sentence chopping or quota waste.
    const boundaryMatch = /([.!?]\s+|।\s*|\n{2,})/.exec(this.sentenceBuffer);
    if (boundaryMatch && boundaryMatch.index >= 32) {
      const cut = boundaryMatch.index + boundaryMatch[0].length;
      const chunk = this.sentenceBuffer.slice(0, cut);
      this.sentenceBuffer = this.sentenceBuffer.slice(cut);
      const clean = cleanTextForSpeech(chunk);
      if (clean) {
        this.enqueueSentence(clean);
      }
    }
  }

  flush(): void {
    if (!this.settings.enabled || !this.settings.autoSpeak || this.aborted) {
      this.sentenceBuffer = '';
      return;
    }
    const clean = cleanTextForSpeech(this.sentenceBuffer);
    this.sentenceBuffer = '';
    if (clean) {
      this.enqueueSentence(clean);
    }
  }

  speakImmediate(text: string): void {
    if (!this.settings.enabled) return;
    this.interrupt();
    this.aborted = false;
    const clean = cleanTextForSpeech(text);
    if (!clean) return;
    this.enqueueSentence(clean);
  }

  speakWithOverride(text: string, overrideSettings: TTSSettings): void {
    this.interrupt();
    this.aborted = false;
    this.geminiQuotaCooldownUntil = 0; // Allow fresh check when explicitly testing a voice
    const clean = cleanTextForSpeech(text);
    if (!clean) return;
    this.enqueueSentence(clean, overrideSettings);
  }

  interrupt(): void {
    this.aborted = true;
    this.sentenceBuffer = '';
    this.queue = [];
    for (const ctrl of this.activeControllers) {
      ctrl.abort();
    }
    this.activeControllers.clear();
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    this.activeSources.clear();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    if (this.isPlaying) {
      this.isPlaying = false;
      this.onSpeakingChange(false);
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new Ctx({ sampleRate: 24000 });
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private async pumpQueue(): Promise<void> {
    if (this.isPlaying || this.queue.length === 0 || this.aborted) return;
    this.isPlaying = true;
    this.onSpeakingChange(true);

    while (this.queue.length > 0 && !this.aborted) {
      const item = this.queue.shift();
      if (!item) continue;

      const activeCfg = item.overrideSettings ?? this.settings;

      if (activeCfg.engine === 'gemini' && Date.now() >= this.geminiQuotaCooldownUntil) {
        // 1. Progressive 24kHz PCM streaming (auto-fails over flash-lite -> flash-tts on server)
        const streamResult = await this.playGeminiPcmStream(item.text, activeCfg);
        if (streamResult === 'played') continue;

        // 2. If server returned 429 (all Gemini TTS models quota-exhausted), skip duplicate WAV call
        if (streamResult === 'quota_exceeded') {
          this.geminiQuotaCooldownUntil = Date.now() + 2 * 60_000;
        } else if (!this.aborted) {
          const payload = await this.fetchGeminiAudio(item.text, activeCfg);
          if (payload && !this.aborted) {
            const wavPlayed = await this.playAudioPayload(payload, activeCfg);
            if (wavPlayed) continue;
          }
        }

        // 3. Clean gender-matched Indian Browser Voice fallback
        if (!this.aborted) {
          await this.playBrowserTTS(item.text, activeCfg);
        }
      } else {
        await this.playBrowserTTS(item.text, activeCfg);
      }
    }

    this.isPlaying = false;
    this.onSpeakingChange(false);
  }

  private async playGeminiPcmStream(
    text: string,
    cfg: TTSSettings
  ): Promise<'played' | 'failed' | 'quota_exceeded'> {
    if (this.aborted) return 'failed';
    const ctx = this.getAudioContext();
    if (!ctx) return 'failed';

    const controller = new AbortController();
    this.activeControllers.add(controller);
    // Only guard initial time-to-first-byte; clear once audio starts streaming so replies never cut off mid-sentence
    let firstByteTimer: number | null = window.setTimeout(() => controller.abort(), 14000);
    const clearFirstByteTimer = () => {
      if (firstByteTimer !== null) {
        window.clearTimeout(firstByteTimer);
        firstByteTimer = null;
      }
    };

    try {
      const voiceName = cfg.voiceName || 'Kore';
      const res = await fetch('/api/voice/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text,
          voiceName,
          style: buildToneVoiceStyle(this.tone, voiceName),
        }),
      });

      if (res.status === 429 || res.status === 503) {
        clearFirstByteTimer();
        return 'quota_exceeded';
      }
      if (!res.ok || !res.body || this.aborted) {
        clearFirstByteTimer();
        return 'failed';
      }

      const reader = res.body.getReader();
      let leftover: Uint8Array | null = null;
      let nextPlayTime = ctx.currentTime + 0.02;
      let playedAny = false;
      let lastSource: AudioBufferSourceNode | null = null;
      const rate = cfg.speechRate || 1.0;

      while (!this.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        clearFirstByteTimer();

        let combined: Uint8Array;
        if (leftover && leftover.byteLength > 0) {
          combined = new Uint8Array(leftover.byteLength + value.byteLength);
          combined.set(leftover, 0);
          combined.set(value, leftover.byteLength);
          leftover = null;
        } else {
          combined = value;
        }

        // Ensure 16-bit sample alignment (2 bytes per sample)
        const usableBytes = combined.byteLength - (combined.byteLength % 2);
        if (combined.byteLength % 2 === 1) {
          leftover = combined.slice(usableBytes);
        }
        if (usableBytes < 2) continue;

        const sampleCount = usableBytes / 2;
        const view = new DataView(combined.buffer, combined.byteOffset, usableBytes);
        const audioBuf = ctx.createBuffer(1, sampleCount, 24000);
        const channel = audioBuf.getChannelData(0);
        for (let i = 0; i < sampleCount; i++) {
          channel[i] = view.getInt16(i * 2, true) / 32768;
        }

        const src = ctx.createBufferSource();
        src.buffer = audioBuf;
        src.playbackRate.value = rate;
        src.connect(ctx.destination);

        const startAt = Math.max(ctx.currentTime + 0.01, nextPlayTime);
        src.start(startAt);
        nextPlayTime = startAt + audioBuf.duration / rate;

        this.activeSources.add(src);
        src.onended = () => {
          this.activeSources.delete(src);
        };
        lastSource = src;
        playedAny = true;
      }

      if (!playedAny || this.aborted) return 'failed';

      const remainingMs = Math.max(0, (nextPlayTime - ctx.currentTime) * 1000);
      if (remainingMs > 15 && lastSource) {
        await new Promise<void>((resolve) => {
          const waitTimer = window.setTimeout(resolve, remainingMs + 60);
          const prevOnEnded = lastSource!.onended;
          lastSource!.onended = (ev) => {
            if (typeof prevOnEnded === 'function') prevOnEnded.call(lastSource!, ev);
            window.clearTimeout(waitTimer);
            resolve();
          };
        });
      }
      return 'played';
    } catch {
      return 'failed';
    } finally {
      clearFirstByteTimer();
      this.activeControllers.delete(controller);
    }
  }

  private async fetchGeminiAudio(text: string, cfg: TTSSettings): Promise<TtsAudioPayload | null> {
    if (this.aborted) return null;
    const controller = new AbortController();
    this.activeControllers.add(controller);
    const timeout = window.setTimeout(() => controller.abort(), 14000);
    try {
      const voiceName = cfg.voiceName || 'Kore';
      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text,
          voiceName,
          style: buildToneVoiceStyle(this.tone, voiceName),
        }),
      });
      if (res.status === 429 || res.status === 503) {
        this.geminiQuotaCooldownUntil = Date.now() + 2 * 60_000;
        return null;
      }
      if (!res.ok || this.aborted) return null;
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64 || this.aborted) return null;
      return {
        audioBase64: data.audioBase64,
        mimeType: data.mimeType ?? 'audio/wav',
      };
    } catch {
      return null;
    } finally {
      window.clearTimeout(timeout);
      this.activeControllers.delete(controller);
    }
  }

  private playAudioPayload(payload: TtsAudioPayload, cfg: TTSSettings): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (this.aborted) {
        resolve(false);
        return;
      }
      const audio = new Audio(`data:${payload.mimeType};base64,${payload.audioBase64}`);
      audio.playbackRate = cfg.speechRate || 1.0;
      this.currentAudio = audio;
      audio.onended = () => {
        this.currentAudio = null;
        resolve(true);
      };
      audio.onerror = () => {
        this.currentAudio = null;
        resolve(false);
      };
      audio.play().catch(() => {
        this.currentAudio = null;
        resolve(false);
      });
    });
  }

  private async loadBrowserVoices(): Promise<SpeechSynthesisVoice[]> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const immediate = window.speechSynthesis.getVoices();
    if (immediate.length > 0) return immediate;

    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
        resolve(window.speechSynthesis.getVoices());
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', finish);
      window.setTimeout(finish, 450);
    });
  }

  private async playBrowserTTS(text: string, cfg: TTSSettings): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || this.aborted) {
      return;
    }

    const voices = await this.loadBrowserVoices();
    if (this.aborted) return;

    const chosen = selectIndianBrowserVoice(voices, text, cfg.voiceName);
    const isLegacySapi = Boolean(chosen.voice && LEGACY_BROKEN_SAPI_RE.test(chosen.voice.name));

    // Legacy Windows SAPI Hindi voices drop text on certain quotes/ellipses; keep speech text extra clean
    const safeText = isLegacySapi ? text.replace(/[“”"'()[\]{}…—–]/g, ' ').replace(/\s+/g, ' ').trim() : text;
    if (!safeText) return;

    await new Promise<void>((resolve) => {
      let finished = false;
      let keepAliveTimer: number | null = null;
      let watchdogTimer: number | null = null;

      const done = () => {
        if (finished) return;
        finished = true;
        if (keepAliveTimer !== null) window.clearInterval(keepAliveTimer);
        if (watchdogTimer !== null) window.clearTimeout(watchdogTimer);
        resolve();
      };

      const utter = new SpeechSynthesisUtterance(safeText);
      const baseRate = cfg.speechRate || 1.0;
      utter.rate = isLegacySapi ? Math.min(1.12, Math.max(0.88, baseRate)) : baseRate;
      if (chosen.voice) {
        utter.voice = chosen.voice;
      }
      utter.lang = chosen.lang;

      utter.onend = done;
      utter.onerror = done;

      // Chrome speechSynthesis pauses silently after ~14s unless kept alive
      keepAliveTimer = window.setInterval(() => {
        if (this.aborted) {
          done();
          return;
        }
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      }, 10000);

      // Watchdog prevents silent deadlock if browser fails to fire onend
      const maxDurationMs = Math.max(8000, safeText.length * 140 + 4000);
      watchdogTimer = window.setTimeout(done, maxDurationMs);

      window.speechSynthesis.speak(utter);
    });
  }
}
