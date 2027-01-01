import type { LanguageMode, VoiceSettings } from '../../shared/types.ts';
import { VADService } from './vadService.ts';
import { WakeWordService } from './wakeWordService.ts';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export interface VoiceEngineCallbacks {
  onAudioLevel: (rms: number, spectrum: number[]) => void;
  onInterimTranscript: (text: string) => void;
  onFinalCommand: (text: string) => void;
  onWakeWordDetected: () => void;
  onBargeIn: () => void;
  onStateChange: (state: 'standby' | 'wake_armed' | 'listening' | 'transcribing') => void;
  onError: (msg: string) => void;
  onIdlePause?: (msg: string) => void;
}

function mapRecognitionLang(mode: LanguageMode): string {
  switch (mode) {
    case 'hi-IN':
    case 'hinglish':
      return 'hi-IN';
    case 'mr-IN':
      return 'mr-IN';
    case 'en-IN':
      return 'en-IN';
    case 'auto':
    default:
      return 'hi-IN';
  }
}

function hasBrowserSpeechRecognition(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

function normalizeForEchoCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detects whether a mic transcript is actually an acoustic echo of the assistant's own
 * recent spoken reply (common on laptop speakers without hardware AEC).
 */
export function isLikelyAssistantEcho(candidate: string, lastAssistantReply: string): boolean {
  const candNorm = normalizeForEchoCheck(candidate);
  const replyNorm = normalizeForEchoCheck(lastAssistantReply);
  if (!candNorm || !replyNorm || candNorm.length < 3) return false;
  if (candNorm.length >= 4 && replyNorm.includes(candNorm)) return true;

  const candWords = candNorm.split(' ').filter((w) => w.length >= 2);
  if (candWords.length === 0) return false;
  const replyWords = replyNorm.split(' ').filter((w) => w.length >= 2);
  const replyWordSet = new Set(replyWords);

  let matched = 0;
  for (const w of candWords) {
    if (replyWordSet.has(w)) matched++;
  }
  const overlapRatio = matched / candWords.length;
  if (candWords.length >= 2 && overlapRatio >= 0.58) return true;
  if (candWords.length === 1 && matched === 1 && candWords[0].length >= 5) return true;

  // Bigram overlap catches slightly mis-transcribed speaker echoes of longer sentences
  if (candWords.length >= 3 && replyWords.length >= 3) {
    const replyBigrams = new Set<string>();
    for (let i = 0; i < replyWords.length - 1; i++) {
      replyBigrams.add(`${replyWords[i]} ${replyWords[i + 1]}`);
    }
    let bigramHits = 0;
    for (let i = 0; i < candWords.length - 1; i++) {
      if (replyBigrams.has(`${candWords[i]} ${candWords[i + 1]}`)) bigramHits++;
    }
    if (bigramHits / (candWords.length - 1) >= 0.45) return true;
  }

  return false;
}

const VALID_SHORT_COMMANDS = new Set([
  'ok',
  'okay',
  'hi',
  'hey',
  'hello',
  'yes',
  'no',
  'stop',
  'start',
  'play',
  'pause',
  'next',
  'back',
  'haan',
  'han',
  'ha',
  'nahi',
  'na',
  'ruko',
  'bas',
  'chup',
  'suno',
  'bhai',
  'boss',
  'ji',
  'हाँ',
  'हां',
  'नहीं',
  'रोको',
  'रुक',
  'सुनो',
  'ठीक',
  'बंद',
  'चालू',
  'खोलो',
  'जी',
]);

const KNOWN_HALLUCINATION_RE =
  /^(?:thank you(?: so much| very much)?(?: for watching)?|thanks(?: a lot| so much)?(?: for watching)?|please subscribe|like and subscribe|subscribe to.*|subtitles? by.*|amara\.org.*|captioning by.*|transcribed by.*|mbc|www\.\S+|https?:\/\/\S+|bye(?: bye)?|goodbye|see you(?: next time| soon)?|foreign|applause|laughter|music|\[(?:music|applause|typing|keyboard|clicking|silence|noise|blank_audio|laughter|inaudible)\]|\((?:music|applause|typing|keyboard|clicking|silence|noise|laughter|inaudible)\)|you|uh+|um+|ah+|er+|eh+|oh+|hmm+|hm+|mhm|tick|tak|tik|tap|click|tok|kat|tuck|clack|clap|pop|bump|thud|धन्यवाद|बहुत बहुत धन्यवाद|वीडियो देखने के लिए धन्यवाद|सब्सक्राइब(?: करें)?|सदस्यता लें|चैनल को सब्सक्राइब(?: करें)?|लाइक और सब्सक्राइब(?: करें)?|लाइक और शेयर(?: करें)?|बेल आइकन दबाएं|आपका स्वागत है|आभार|अलविदा|बाय(?: बाय)?|टिक|टक|क्लिक|खट|टप|हम्म+|उम्म+|आह+|\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?)$/i;

/**
 * Rejects silence/keyboard hallucinations, filler vocal ticks, and punctuation-only junk
 * returned by STT engines while preserving genuine short voice commands.
 */
export function isLikelyNoiseOrHallucination(text: string): boolean {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return true;

  const stripped = cleaned.replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').trim().toLowerCase();
  if (!stripped) return true;

  if (VALID_SHORT_COMMANDS.has(stripped)) return false;

  if (KNOWN_HALLUCINATION_RE.test(cleaned) || KNOWN_HALLUCINATION_RE.test(stripped)) {
    return true;
  }

  // Reject single stray character (e.g. "a", "k", "क") from clicks/pops
  if (stripped.length < 2) return true;

  // Reject repeated single-character artifacts (e.g. "aaa", "....", "mmm")
  if (/^(.)\1{2,}$/.test(stripped)) return true;

  // Reject pure short digit noise (e.g. "1" or "00") without words
  if (/^\d{1,2}$/.test(stripped)) return true;

  return false;
}

const POST_SPEECH_ECHO_GUARD_MS = 1150;
const ECHO_MEMORY_WINDOW_MS = 6500;
const MAX_RECENT_ASSISTANT_PHRASES = 6;
const MIN_SERVER_STT_BLOB_BYTES = 4200;
const MIN_SPEECH_DURATION_MS = 380;
const MIN_SPEECH_AVG_RMS = 0.015;
const MIN_SPEECH_PEAK_RMS = 0.025;
const IDLE_SILENCE_STANDBY_MS = 10 * 60 * 1000; // Auto-standby after 10 min silence in non-wake-word mode
const MAX_CONSECUTIVE_SPEECH_NETWORK_ERRORS = 2;
const SERVER_STT_TIMEOUT_MS = 11000;
const GATE_SAFETY_WATCHDOG_MS = 30000;

export class VoiceEngine {
  private vad = new VADService();
  private wakeWord = new WakeWordService();
  private recognition: SpeechRecognitionLike | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private activeStream: MediaStream | null = null;

  private active = false;
  private muted = false;
  private armedForCommand = false;
  private isAssistantSpeaking = false;
  private isAssistantReplying = false;
  private browserSpeechFailed = false;
  private browserSpeechNetworkErrors = 0;
  private browserSpeechRetryAt = 0;
  private serverSttCooldownUntil = 0;
  private echoCooldownUntil = 0;
  private resumeRecognitionTimer: number | null = null;
  private restartRecognitionTimer: number | null = null;
  private gateWatchdogTimer: number | null = null;
  private lastAssistantReply = '';
  private recentAssistantReplies: Array<{ text: string; at: number }> = [];
  private lastAssistantReplyEndedAt = 0;
  private pendingTranscript = '';
  private latestInterim = '';
  private lastSubmittedNorm = '';
  private lastSubmittedAt = 0;
  private lastSpeechDurationMs = 0;
  private lastSpeechHadKeyboardOverlap = false;
  private keyboardBlockUntil = 0;
  private silenceCommitTimer: number | null = null;
  private idleStandbyTimer: number | null = null;

  private settings: VoiceSettings;
  private callbacks: VoiceEngineCallbacks;

  constructor(settings: VoiceSettings, callbacks: VoiceEngineCallbacks) {
    this.settings = settings;
    this.muted = Boolean(settings.privacyMuted);
    this.callbacks = callbacks;
  }

  private isKeyboardBlocked(): boolean {
    return Date.now() < this.keyboardBlockUntil || this.vad.isKeyboardSuppressed();
  }

  private isCaptureGated(): boolean {
    return (
      this.muted ||
      this.isAssistantSpeaking ||
      this.isAssistantReplying ||
      Date.now() < this.echoCooldownUntil
    );
  }

  private getEffectiveVadSensitivity(): number {
    // Respect user noise-rejection sensitivity (minimum 0.014 so faint clicks/desk hum don't trigger)
    const configured = Number.isFinite(this.settings.vadSensitivity) ? this.settings.vadSensitivity : 0.022;
    return Math.min(0.08, Math.max(0.014, configured));
  }

  updateSettings(settings: VoiceSettings): void {
    this.settings = settings;
    this.vad.configure({
      sensitivity: this.getEffectiveVadSensitivity(),
      silenceTimeoutMs: settings.silenceTimeoutMs,
      highPassCutoffHz: settings.highPassCutoffHz,
    });
    if (this.recognition) {
      const nextLang = mapRecognitionLang(settings.language);
      if (this.recognition.lang !== nextLang) {
        this.recognition.lang = nextLang;
        // Restart recognition cleanly so new language takes effect immediately
        if (this.active && !this.isCaptureGated()) {
          this.pauseSpeechRecognition();
          this.startSpeechRecognition();
        }
      }
    }
    if (typeof settings.privacyMuted === 'boolean' && settings.privacyMuted !== this.muted) {
      this.setMuted(settings.privacyMuted);
    }
  }

  /**
   * Mutes or unmutes the microphone cleanly at the MediaStreamTrack + capture layer.
   */
  setMuted(muted: boolean): void {
    this.muted = muted;
    this.vad.setTrackMuted(muted);
    if (this.activeStream) {
      this.activeStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    if (muted) {
      this.cancelPendingTimers();
      this.discardAudioBuffer();
      this.pauseSpeechRecognition();
      this.pendingTranscript = '';
      this.latestInterim = '';
      this.callbacks.onInterimTranscript('');
      this.callbacks.onAudioLevel(0, Array.from({ length: 24 }, () => 0));
      if (this.active) {
        this.callbacks.onStateChange('standby');
      }
    } else if (this.active && !this.isCaptureGated()) {
      this.callbacks.onStateChange(
        this.settings.wakeWordEnabled && !this.armedForCommand ? 'wake_armed' : 'listening'
      );
      this.startSpeechRecognition();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Informs VAD + speech filters that the user is actively typing so keyboard clicks NEVER trigger commands.
   * Immediately flushes any buffered interim speech/audio overlapping with keystrokes.
   */
  notifyKeyboardActivity(durationMs = 1500): void {
    const ms = Math.max(400, durationMs);
    this.keyboardBlockUntil = Math.max(this.keyboardBlockUntil, Date.now() + ms);
    this.lastSpeechHadKeyboardOverlap = true;
    this.vad.notifyKeyboardActivity(ms);
    if (this.silenceCommitTimer !== null) {
      window.clearTimeout(this.silenceCommitTimer);
      this.silenceCommitTimer = null;
    }
    this.pendingTranscript = '';
    this.latestInterim = '';
    this.discardAudioBuffer();
    if (this.active && !this.isCaptureGated()) {
      this.callbacks.onInterimTranscript('');
    }
  }

  setLastAssistantReply(text: string): void {
    const cleaned = text?.trim();
    if (!cleaned) return;
    this.lastAssistantReply = cleaned;
    const now = Date.now();
    this.recentAssistantReplies = this.recentAssistantReplies
      .filter((entry) => now - entry.at < ECHO_MEMORY_WINDOW_MS * 2 && entry.text !== cleaned);
    this.recentAssistantReplies.push({ text: cleaned, at: now });
    if (this.recentAssistantReplies.length > MAX_RECENT_ASSISTANT_PHRASES) {
      this.recentAssistantReplies = this.recentAssistantReplies.slice(-MAX_RECENT_ASSISTANT_PHRASES);
    }
  }

  /**
   * Immediately clears any active assistant reply/speech gate (e.g. on user interrupt or manual mic tap)
   * so voice capture can NEVER stay permanently muted (unless explicitly muted by user).
   */
  forceClearGate(): void {
    this.isAssistantSpeaking = false;
    this.isAssistantReplying = false;
    this.echoCooldownUntil = 0;
    this.clearGateWatchdog();
    if (this.active && !this.muted) {
      this.pendingTranscript = '';
      this.latestInterim = '';
      this.callbacks.onStateChange(this.settings.wakeWordEnabled && !this.armedForCommand ? 'wake_armed' : 'listening');
      if (!this.recognition && !this.browserSpeechFailed) {
        this.startSpeechRecognition();
      }
    }
  }

  setAssistantReplying(replying: boolean): void {
    const wasBusy = this.isAssistantSpeaking || this.isAssistantReplying;
    this.isAssistantReplying = replying;
    this.syncCaptureGate(wasBusy);
  }

  setAssistantSpeaking(speaking: boolean): void {
    const wasBusy = this.isAssistantSpeaking || this.isAssistantReplying;
    this.isAssistantSpeaking = speaking;
    if (!speaking) {
      this.lastAssistantReplyEndedAt = Date.now();
    }
    this.syncCaptureGate(wasBusy);
  }

  private clearGateWatchdog(): void {
    if (this.gateWatchdogTimer !== null) {
      window.clearTimeout(this.gateWatchdogTimer);
      this.gateWatchdogTimer = null;
    }
  }

  private syncCaptureGate(wasBusy: boolean): void {
    const isBusyNow = this.isAssistantSpeaking || this.isAssistantReplying;

    if (isBusyNow) {
      // Immediately pause/abort mic capture & discard any buffered audio so AI never hears itself
      this.cancelPendingTimers();
      this.discardAudioBuffer();
      this.pauseSpeechRecognition();
      this.pendingTranscript = '';
      this.latestInterim = '';
      this.callbacks.onInterimTranscript('');

      // Safety watchdog: if TTS or stream ever hangs without resetting state, auto-unblock mic
      if (typeof window !== 'undefined' && this.gateWatchdogTimer === null) {
        this.gateWatchdogTimer = window.setTimeout(() => {
          this.gateWatchdogTimer = null;
          if (this.isAssistantSpeaking || this.isAssistantReplying) {
            this.forceClearGate();
          }
        }, GATE_SAFETY_WATCHDOG_MS);
      }
      return;
    }

    this.clearGateWatchdog();

    if (wasBusy) {
      // Short post-speech echo guard while speaker tail decays, then cleanly resume recognition
      this.echoCooldownUntil = Date.now() + POST_SPEECH_ECHO_GUARD_MS;
      this.lastAssistantReplyEndedAt = Date.now();
      this.pendingTranscript = '';
      this.latestInterim = '';
      this.callbacks.onInterimTranscript('');

      if (this.active && !this.muted && typeof window !== 'undefined') {
        if (this.resumeRecognitionTimer !== null) {
          window.clearTimeout(this.resumeRecognitionTimer);
        }
        this.resumeRecognitionTimer = window.setTimeout(() => {
          this.resumeRecognitionTimer = null;
          if (!this.active || this.muted || this.isAssistantSpeaking || this.isAssistantReplying) return;
          this.pendingTranscript = '';
          this.latestInterim = '';
          this.callbacks.onStateChange(
            this.settings.wakeWordEnabled && !this.armedForCommand ? 'wake_armed' : 'listening'
          );
          this.startSpeechRecognition();
        }, POST_SPEECH_ECHO_GUARD_MS + 40);
      }
    }
  }

  private cancelPendingTimers(): void {
    if (this.silenceCommitTimer !== null) {
      window.clearTimeout(this.silenceCommitTimer);
      this.silenceCommitTimer = null;
    }
    if (this.resumeRecognitionTimer !== null) {
      window.clearTimeout(this.resumeRecognitionTimer);
      this.resumeRecognitionTimer = null;
    }
    if (this.restartRecognitionTimer !== null) {
      window.clearTimeout(this.restartRecognitionTimer);
      this.restartRecognitionTimer = null;
    }
    if (this.idleStandbyTimer !== null) {
      window.clearTimeout(this.idleStandbyTimer);
      this.idleStandbyTimer = null;
    }
  }

  private resetIdleStandbyTimer(): void {
    if (typeof window === 'undefined') return;
    if (this.idleStandbyTimer !== null) {
      window.clearTimeout(this.idleStandbyTimer);
      this.idleStandbyTimer = null;
    }
    if (!this.active || this.muted || this.settings.wakeWordEnabled) return;
    this.idleStandbyTimer = window.setTimeout(() => {
      this.idleStandbyTimer = null;
      if (!this.active || this.muted || this.settings.wakeWordEnabled) return;
      this.stop();
      this.callbacks.onIdlePause?.(
        '10 मिनट शांत रहने के बाद माइक अपने आप Standby पर चला गया ताकि फालतू आवाज़ या शब्द fetch न हों। दोबारा बोलने के लिए Mic दबाएं।'
      );
    }, IDLE_SILENCE_STANDBY_MS);
  }

  private discardAudioBuffer(): void {
    this.audioChunks = [];
    if (this.mediaRecorder) {
      this.mediaRecorder.ondataavailable = null;
      this.mediaRecorder.onstop = null;
      if (this.mediaRecorder.state !== 'inactive') {
        try {
          this.mediaRecorder.stop();
        } catch {
          // Ignore already stopped recorder
        }
      }
      this.mediaRecorder = null;
    }
  }

  private pauseSpeechRecognition(): void {
    if (!this.recognition) return;
    const rec = this.recognition;
    rec.onend = null;
    rec.onresult = null;
    rec.onerror = null;
    this.recognition = null;
    try {
      if (typeof rec.abort === 'function') {
        rec.abort();
      } else {
        rec.stop();
      }
    } catch {
      // Ignore stop/abort race
    }
  }

  isRunning(): boolean {
    return this.active;
  }

  private shouldUseServerStt(): boolean {
    // Always keep lightweight MediaRecorder backup ready during speech:
    // if browser SpeechRecognition succeeds, the buffer is discarded with 0 API calls;
    // if browser SpeechRecognition returns nothing (Electron / iframe / accent), v1beta Gemini Transcribe catches it in ~1s!
    return true;
  }

  /**
   * If user taps Mic while actively speaking/recording, flush and transcribe their spoken audio
   * instead of throwing it away! Returns true if a flush was triggered.
   */
  flushActiveSpeech(): boolean {
    if (!this.active || this.isCaptureGated()) return false;
    const instant = `${this.pendingTranscript} ${this.latestInterim}`.replace(/\s+/g, ' ').trim();
    if (instant.length >= 2 && this.armedForCommand) {
      this.discardAudioBuffer();
      this.commitTranscript(instant);
      return true;
    }
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording' && this.audioChunks.length > 0) {
      try {
        this.mediaRecorder.stop();
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  async start(mode: 'direct' | 'wake_word' = 'direct'): Promise<void> {
    if (this.muted || this.settings.privacyMuted) {
      this.callbacks.onError('माइक म्यूट (Muted) है। बोलने से पहले Unmute या Allow Mic दबाएं।');
      return;
    }

    this.stop();
    this.active = true;
    this.muted = false;
    this.vad.setTrackMuted(false);
    this.armedForCommand = mode === 'direct';
    this.isAssistantSpeaking = false;
    this.isAssistantReplying = false;
    this.echoCooldownUntil = 0;
    this.pendingTranscript = '';
    this.latestInterim = '';
    this.lastSpeechDurationMs = 0;
    this.lastSpeechHadKeyboardOverlap = false;
    this.browserSpeechFailed = false;
    this.browserSpeechNetworkErrors = 0;
    this.browserSpeechRetryAt = 0;

    this.vad.configure({
      sensitivity: this.getEffectiveVadSensitivity(),
      silenceTimeoutMs: this.settings.silenceTimeoutMs,
      highPassCutoffHz: this.settings.highPassCutoffHz,
    });

    try {
      const stream = await this.vad.start(this.settings.noiseSuppression, {
        onAudioLevel: (rms, bars) => {
          // Suppress mic meter spike during assistant speech or mute so UI stays clean
          if (this.isCaptureGated()) {
            this.callbacks.onAudioLevel(0, bars.map(() => 0));
            return;
          }
          this.callbacks.onAudioLevel(rms, bars);
        },
        onSpeechStart: () => {
          // Strictly do NOT capture or record any voice while AI is replying/speaking, muted, or typing
          if (this.isCaptureGated() || this.isKeyboardBlocked()) return;

          if (this.silenceCommitTimer !== null) {
            window.clearTimeout(this.silenceCommitTimer);
            this.silenceCommitTimer = null;
          }
          // Periodically allow browser SpeechRecognition to recover after transient network blips
          if (this.browserSpeechFailed && Date.now() >= this.browserSpeechRetryAt && hasBrowserSpeechRecognition()) {
            this.browserSpeechFailed = false;
            this.browserSpeechNetworkErrors = 0;
            this.startSpeechRecognition();
          }
          if (this.shouldUseServerStt() && this.armedForCommand && this.activeStream) {
            this.beginAudioBuffer(this.activeStream);
            if (!this.pendingTranscript && !this.latestInterim) {
              this.callbacks.onInterimTranscript('आवाज़ पकड़ ली — सुन रहा हूँ...');
            }
          }
        },
        onSpeechEnd: (meta) => {
          if (this.isCaptureGated() || this.isKeyboardBlocked() || meta.hadKeyboardOverlap) {
            this.discardAudioBuffer();
            this.pendingTranscript = '';
            this.latestInterim = '';
            this.callbacks.onInterimTranscript('');
            return;
          }
          if (!this.armedForCommand) return;

          this.lastSpeechDurationMs = meta.durationMs;
          this.lastSpeechHadKeyboardOverlap = false;

          const instantSpeech = `${this.pendingTranscript} ${this.latestInterim}`
            .replace(/\s+/g, ' ')
            .trim();

          // Reject ultra-short clicks, faint room hum, or low-energy ambient bursts during silence
          const tooQuiet = meta.avgRms < MIN_SPEECH_AVG_RMS && meta.peakRms < MIN_SPEECH_PEAK_RMS;
          if (instantSpeech.length < 2 && (meta.durationMs < MIN_SPEECH_DURATION_MS || tooQuiet)) {
            this.discardAudioBuffer();
            this.callbacks.onInterimTranscript('');
            return;
          }

          // Hybrid instant mode: if browser SpeechRecognition already captured clean speech,
          // submit immediately (0ms server STT upload wait!) and discard the backup recording.
          if (instantSpeech.length >= 2) {
            this.discardAudioBuffer();
            this.scheduleSilenceCommit(150);
            return;
          }

          // Fallback to v1beta Gemini Transcribe when browser SpeechRecognition produced nothing
          if (this.shouldUseServerStt() && this.mediaRecorder?.state === 'recording') {
            try {
              this.mediaRecorder.stop();
            } catch {
              this.discardAudioBuffer();
            }
          } else {
            this.callbacks.onInterimTranscript('');
          }
        },
      });

      this.activeStream = stream;
      this.callbacks.onStateChange(mode === 'wake_word' ? 'wake_armed' : 'listening');
      this.resetIdleStandbyTimer();
      if (!this.isCaptureGated()) {
        this.startSpeechRecognition();
      }
    } catch (err) {
      this.active = false;
      this.activeStream = null;
      this.callbacks.onStateChange('standby');
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      this.callbacks.onError(`Microphone error: ${msg}`);
    }
  }

  private pickRecorderMimeType(): string {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return 'audio/webm';
    }
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
  }

  private beginAudioBuffer(stream: MediaStream): void {
    if (this.isCaptureGated()) return;
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') return;
    try {
      this.audioChunks = [];
      const chosenMime = this.pickRecorderMimeType();
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      const effectiveMime = (chosenMime || recorder.mimeType || 'audio/webm').split(';')[0];

      recorder.ondataavailable = (ev) => {
        if (this.isCaptureGated()) return;
        if (ev.data.size > 0) this.audioChunks.push(ev.data);
      };
      recorder.onstop = async () => {
        const chunks = this.audioChunks;
        this.audioChunks = [];
        if (this.mediaRecorder === recorder) {
          this.mediaRecorder = null;
        }
        if (this.isCaptureGated() || chunks.length === 0) {
          return;
        }
        const blob = new Blob(chunks, { type: effectiveMime });
        if (
          blob.size < MIN_SERVER_STT_BLOB_BYTES ||
          (this.lastSpeechDurationMs > 0 && this.lastSpeechDurationMs < MIN_SPEECH_DURATION_MS) ||
          this.lastSpeechHadKeyboardOverlap
        ) {
          this.callbacks.onInterimTranscript('');
          const quickFallback = `${this.pendingTranscript} ${this.latestInterim}`.replace(/\s+/g, ' ').trim();
          if (quickFallback && !this.lastSpeechHadKeyboardOverlap) {
            this.commitTranscript(quickFallback);
          } else {
            this.callbacks.onStateChange(
              this.settings.wakeWordEnabled && !this.armedForCommand ? 'wake_armed' : 'listening'
            );
          }
          return;
        }

        // If browser SpeechRecognition already produced text while stopping, prefer instant commit
        const instantText = `${this.pendingTranscript} ${this.latestInterim}`.replace(/\s+/g, ' ').trim();
        if (instantText.length >= 2) {
          this.commitTranscript(instantText);
          return;
        }

        if (Date.now() < this.serverSttCooldownUntil) {
          return;
        }

        this.callbacks.onStateChange('transcribing');
        this.callbacks.onInterimTranscript('आवाज़ समझ रहा हूँ...');
        const ctrl = new AbortController();
        const timeoutId = window.setTimeout(() => ctrl.abort(), SERVER_STT_TIMEOUT_MS);
        let committed = false;
        try {
          const base64 = await blobToBase64(blob);
          if (this.isCaptureGated() || !this.active) return;
          const res = await fetch('/api/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ctrl.signal,
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: effectiveMime,
              languageHint: this.settings.language,
              voicePreset: this.settings.voicePreset,
            }),
          });
          if (res.status === 429 || res.status === 503) {
            this.serverSttCooldownUntil = Date.now() + (res.status === 429 ? 2 * 60_000 : 45_000);
            return;
          }
          if (res.ok && !this.isCaptureGated() && this.active) {
            const data = (await res.json()) as { transcript?: string };
            if (data.transcript && data.transcript.trim()) {
              committed = true;
              this.commitTranscript(data.transcript);
              return;
            }
          }
        } catch {
          // Transient timeout or network issue; fall through gracefully without crashing mic
        } finally {
          window.clearTimeout(timeoutId);
          if (!committed && this.active && !this.isCaptureGated()) {
            this.callbacks.onInterimTranscript('');
            const fallback = `${this.pendingTranscript} ${this.latestInterim}`.replace(/\s+/g, ' ').trim();
            if (fallback) {
              this.commitTranscript(fallback);
            } else {
              this.callbacks.onStateChange(
                this.settings.wakeWordEnabled && !this.armedForCommand ? 'wake_armed' : 'listening'
              );
            }
          }
        }
      };
      recorder.start(150);
      this.mediaRecorder = recorder;
    } catch {
      // Browser does not support MediaRecorder; rely on Web Speech API
    }
  }

  private startSpeechRecognition(): void {
    if (!this.active || this.muted || this.isAssistantSpeaking || this.isAssistantReplying) return;
    if (this.browserSpeechFailed) return;
    if (this.recognition) return;

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecClass = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecClass) {
      this.browserSpeechFailed = true;
      this.vad.configure({ sensitivity: this.getEffectiveVadSensitivity() });
      return;
    }

    const rec = new RecClass();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = mapRecognitionLang(this.settings.language);

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (!this.active) return;
      if (this.isCaptureGated() || this.isKeyboardBlocked()) {
        this.pendingTranscript = '';
        this.latestInterim = '';
        this.callbacks.onInterimTranscript('');
        return;
      }

      // Reset consecutive network error counter as soon as browser speech yields any valid result
      this.browserSpeechNetworkErrors = 0;

      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += ` ${text}`;
        } else {
          interim += ` ${text}`;
        }
      }

      const combined = `${this.pendingTranscript} ${finalChunk} ${interim}`.replace(/\s+/g, ' ').trim();

      if (!this.armedForCommand) {
        const wake = this.wakeWord.detect(combined, this.settings.wakeWordPhrase);
        if (wake.detected) {
          this.armedForCommand = true;
          this.callbacks.onWakeWordDetected();
          this.callbacks.onStateChange('listening');
          this.pendingTranscript = wake.commandRemainder;
          this.latestInterim = '';
          this.callbacks.onInterimTranscript(wake.commandRemainder);
          if (wake.commandRemainder && finalChunk.trim()) {
            this.scheduleSilenceCommit(320);
          }
        }
        return;
      }

      if (finalChunk.trim()) {
        this.pendingTranscript = `${this.pendingTranscript} ${finalChunk}`.replace(/\s+/g, ' ').trim();
      }
      this.latestInterim = interim.trim();

      const display = `${this.pendingTranscript} ${this.latestInterim}`.replace(/\s+/g, ' ').trim();
      this.callbacks.onInterimTranscript(display);

      // Schedule smooth auto-commit when SpeechRecognition produces a final phrase
      // or pauses after interim speech, so voice fetching feels instantaneous!
      if (finalChunk.trim()) {
        this.discardAudioBuffer();
        this.scheduleSilenceCommit(Math.min(480, Math.max(240, this.settings.silenceTimeoutMs - 260)));
      } else if (interim.trim().length >= 2) {
        this.scheduleSilenceCommit(Math.max(850, this.settings.silenceTimeoutMs + 120));
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.callbacks.onError('माइक की अनुमति (Microphone permission) नहीं मिली। कृपया ब्राउज़र/सिस्टम में Mic Allow करें।');
        this.stop();
        return;
      }
      if (ev.error === 'audio-capture') {
        this.callbacks.onError('कोई माइक्रोफ़ोन नहीं मिला। कृपया अपना Mic चेक करें।');
        this.stop();
        return;
      }
      // Transient 'no-speech' and 'aborted' are completely normal during pauses — never show error banners!
      if (ev.error === 'no-speech' || ev.error === 'aborted') {
        return;
      }
      // Electron desktop builds without Google Chrome Speech keys emit 'network'.
      // Allow brief retries on real browsers before seamlessly handing off to sensitive VAD + Server STT.
      if (ev.error === 'network' || ev.error === 'language-not-supported') {
        this.browserSpeechNetworkErrors += 1;
        if (
          ev.error === 'language-not-supported' ||
          this.browserSpeechNetworkErrors >= MAX_CONSECUTIVE_SPEECH_NETWORK_ERRORS
        ) {
          this.browserSpeechFailed = true;
          this.browserSpeechRetryAt = Date.now() + 45000;
          this.pauseSpeechRecognition();
          this.vad.configure({ sensitivity: this.getEffectiveVadSensitivity() });
        }
      }
    };

    rec.onend = () => {
      if (this.recognition === rec) {
        this.recognition = null;
      }
      // Never drop captured speech if Chrome ends an utterance before silenceCommitTimer fires
      const captured = `${this.pendingTranscript} ${this.latestInterim}`.replace(/\s+/g, ' ').trim();
      if (captured.length >= 2 && this.armedForCommand && !this.isCaptureGated() && this.silenceCommitTimer === null) {
        this.scheduleSilenceCommit(180);
      }

      if (this.active && !this.browserSpeechFailed && !this.isAssistantSpeaking && !this.isAssistantReplying) {
        if (this.restartRecognitionTimer !== null) {
          window.clearTimeout(this.restartRecognitionTimer);
        }
        const retryDelay = this.browserSpeechNetworkErrors > 0 ? 550 : 110;
        this.restartRecognitionTimer = window.setTimeout(() => {
          this.restartRecognitionTimer = null;
          if (this.active && !this.browserSpeechFailed && !this.isAssistantSpeaking && !this.isAssistantReplying) {
            try {
              this.startSpeechRecognition();
            } catch {
              // Ignore rapid restart race
            }
          }
        }, retryDelay);
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      // Ignore duplicate start
    }
  }

  private scheduleSilenceCommit(overrideDelayMs?: number): void {
    if (this.isCaptureGated()) return;
    if (this.silenceCommitTimer !== null) {
      window.clearTimeout(this.silenceCommitTimer);
    }
    const delay = overrideDelayMs ?? Math.max(360, this.settings.silenceTimeoutMs - 220);
    this.silenceCommitTimer = window.setTimeout(() => {
      this.silenceCommitTimer = null;
      if (this.isCaptureGated()) return;
      const text = `${this.pendingTranscript} ${this.latestInterim}`.replace(/\s+/g, ' ').trim();
      if (text && this.armedForCommand) {
        this.discardAudioBuffer();
        this.commitTranscript(text);
      }
    }, delay);
  }

  private commitTranscript(rawText: string): void {
    const cleaned = rawText.replace(/\s+/g, ' ').trim();
    this.pendingTranscript = '';
    this.latestInterim = '';
    this.callbacks.onInterimTranscript('');

    if (this.isCaptureGated() || this.isKeyboardBlocked()) return;
    if (!cleaned || cleaned.length < 2) return;

    // Filter keyboard/silence hallucinations, filler ticks, and stray symbol junk
    if (isLikelyNoiseOrHallucination(cleaned)) {
      return;
    }

    // Acoustic echo guard: compare against the rolling buffer of recent spoken assistant phrases
    // so speaker playback tail / streaming echoes can never trigger a self-reply loop.
    const now = Date.now();
    const recentWindowActive =
      now - this.lastAssistantReplyEndedAt < ECHO_MEMORY_WINDOW_MS ||
      this.recentAssistantReplies.some((e) => now - e.at < ECHO_MEMORY_WINDOW_MS);
    if (recentWindowActive) {
      if (this.lastAssistantReply && isLikelyAssistantEcho(cleaned, this.lastAssistantReply)) {
        return;
      }
      for (const entry of this.recentAssistantReplies) {
        if (now - entry.at < ECHO_MEMORY_WINDOW_MS && isLikelyAssistantEcho(cleaned, entry.text)) {
          return;
        }
      }
    }

    // Duplicate suppression within 2.5 seconds
    const norm = cleaned.toLowerCase();
    if (norm === this.lastSubmittedNorm && now - this.lastSubmittedAt < 2500) {
      return;
    }

    this.lastSubmittedNorm = norm;
    this.lastSubmittedAt = now;
    this.resetIdleStandbyTimer();

    if (this.settings.wakeWordEnabled) {
      this.armedForCommand = false;
      this.callbacks.onStateChange('wake_armed');
    } else {
      this.callbacks.onStateChange('listening');
    }

    this.callbacks.onFinalCommand(cleaned);
  }

  stop(): void {
    this.active = false;
    this.armedForCommand = false;
    this.activeStream = null;
    this.pendingTranscript = '';
    this.latestInterim = '';
    this.cancelPendingTimers();
    this.clearGateWatchdog();
    this.pauseSpeechRecognition();
    this.discardAudioBuffer();
    this.vad.stop();
    this.callbacks.onInterimTranscript('');
    this.callbacks.onStateChange('standby');
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
