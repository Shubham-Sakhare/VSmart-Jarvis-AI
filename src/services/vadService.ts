export interface SpeechEndMeta {
  durationMs: number;
  avgRms: number;
  peakRms: number;
  hadKeyboardOverlap: boolean;
}

export interface VADCallbacks {
  onSpeechStart?: () => void;
  onSpeechEnd?: (meta: SpeechEndMeta) => void;
  onAudioLevel?: (rms: number, spectrum: number[]) => void;
}

const MAX_CONTINUOUS_SPEECH_MS = 9500;
const MIN_SUSTAINED_VOICED_FRAMES = 6; // ~200ms sustained voice (rejects bumps, clicks & fan spikes)
const MIN_ADAPTIVE_THRESHOLD_FLOOR = 0.015;
const MIN_NOISE_FLOOR = 0.003;
const PERCUSSIVE_CREST_LIMIT = 0.14; // Sudden isolated click spike check

export class VADService {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private pollTimer: number | null = null;
  private timeDomainBuf: Float32Array<ArrayBuffer> | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;

  private isSpeaking = false;
  private speechStartedAt = 0;
  private lastVoiceTs = 0;
  private speechFrameCount = 0;
  private speechRmsSum = 0;
  private speechRmsSamples = 0;
  private speechPeakRms = 0;
  private speechHadKeyboardOverlap = false;
  private noiseFloor = 0.004;
  private sensitivity = 0.022;
  private silenceTimeoutMs = 850;
  private highPassCutoffHz = 95;
  private highPassFilter: BiquadFilterNode | null = null;
  private clarityFilter: BiquadFilterNode | null = null;
  private trackMuted = false;
  private keyboardSuppressUntil = 0;
  private callbacks: VADCallbacks = {};

  configure(opts: { sensitivity?: number; silenceTimeoutMs?: number; highPassCutoffHz?: number }) {
    if (typeof opts.sensitivity === 'number') this.sensitivity = opts.sensitivity;
    if (typeof opts.silenceTimeoutMs === 'number') this.silenceTimeoutMs = opts.silenceTimeoutMs;
    if (typeof opts.highPassCutoffHz === 'number') {
      this.highPassCutoffHz = opts.highPassCutoffHz;
      if (this.highPassFilter) {
        this.highPassFilter.frequency.value = opts.highPassCutoffHz;
      }
      if (this.clarityFilter) {
        // Gentle +2.5 dB consonant presence boost around 3.2 kHz for Indian English clarity
        this.clarityFilter.gain.value = opts.highPassCutoffHz >= 100 ? 2.5 : 0;
      }
    }
  }

  /**
   * Mutes or unmutes the underlying MediaStream audio tracks cleanly without tearing down permission.
   */
  setTrackMuted(muted: boolean): void {
    this.trackMuted = muted;
    if (this.stream) {
      this.stream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    if (muted) {
      this.speechFrameCount = 0;
      this.isSpeaking = false;
      this.speechStartedAt = 0;
      this.speechRmsSum = 0;
      this.speechRmsSamples = 0;
      this.speechPeakRms = 0;
      this.speechHadKeyboardOverlap = false;
      this.callbacks.onAudioLevel?.(0, Array.from({ length: 24 }, () => 0));
    }
  }

  isTrackMuted(): boolean {
    return this.trackMuted;
  }

  /**
   * Suppresses false VAD triggers caused by mechanical/laptop keyboard typing sounds.
   */
  notifyKeyboardActivity(durationMs = 1500): void {
    const until = Date.now() + Math.max(400, durationMs);
    if (until > this.keyboardSuppressUntil) {
      this.keyboardSuppressUntil = until;
    }
    this.speechFrameCount = 0;
    if (this.isSpeaking) {
      this.speechHadKeyboardOverlap = true;
    }
  }

  isKeyboardSuppressed(): boolean {
    return Date.now() < this.keyboardSuppressUntil;
  }

  async start(noiseSuppression: boolean, callbacks: VADCallbacks): Promise<MediaStream> {
    this.callbacks = callbacks;
    this.stop();
    this.speechFrameCount = 0;
    this.speechStartedAt = 0;
    this.speechRmsSum = 0;
    this.speechRmsSamples = 0;
    this.speechPeakRms = 0;
    this.speechHadKeyboardOverlap = false;
    this.noiseFloor = 0.004;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression,
        autoGainControl: true,
      },
    });
    this.stream = stream;
    if (this.trackMuted) {
      stream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }

    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioContextClass();
    this.audioCtx = ctx;

    // Crucial for Electron / Chromium: ensure AudioContext is actively running, never stuck suspended
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore resume rejection if triggered outside gesture; we retry in poll loop
      }
    }

    const source = ctx.createMediaStreamSource(stream);
    // High-pass filter suppresses room hum, desk thumps & ceiling-fan/AC rumble
    const highPass = ctx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = Math.max(80, this.highPassCutoffHz);
    this.highPassFilter = highPass;

    // Optional consonant clarity presence filter (3.2 kHz) for regional accent articulation
    const clarity = ctx.createBiquadFilter();
    clarity.type = 'peaking';
    clarity.frequency.value = 3200;
    clarity.Q.value = 1.1;
    clarity.gain.value = this.highPassCutoffHz >= 100 ? 2.5 : 0;
    this.clarityFilter = clarity;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;

    source.connect(highPass);
    highPass.connect(clarity);
    clarity.connect(analyser);

    this.analyser = analyser;
    this.timeDomainBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
    this.freqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    const finishSpeech = (now: number) => {
      const durationMs = Math.max(0, now - this.speechStartedAt);
      const avgRms = this.speechRmsSamples > 0 ? this.speechRmsSum / this.speechRmsSamples : 0;
      const peakRms = this.speechPeakRms;
      const hadKeyboardOverlap = this.speechHadKeyboardOverlap;
      this.isSpeaking = false;
      this.speechFrameCount = 0;
      this.speechStartedAt = 0;
      this.speechRmsSum = 0;
      this.speechRmsSamples = 0;
      this.speechPeakRms = 0;
      this.speechHadKeyboardOverlap = false;
      this.callbacks.onSpeechEnd?.({ durationMs, avgRms, peakRms, hadKeyboardOverlap });
    };

    const poll = () => {
      if (!this.analyser || !this.timeDomainBuf || !this.freqBuf) return;

      if (this.trackMuted) {
        this.callbacks.onAudioLevel?.(0, Array.from({ length: 24 }, () => 0));
        return;
      }

      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }

      this.analyser.getFloatTimeDomainData(this.timeDomainBuf);
      this.analyser.getByteFrequencyData(this.freqBuf);

      let sumSq = 0;
      let framePeak = 0;
      for (let i = 0; i < this.timeDomainBuf.length; i++) {
        const s = this.timeDomainBuf[i];
        const abs = Math.abs(s);
        if (abs > framePeak) framePeak = abs;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / this.timeDomainBuf.length);

      // Downsample 24 spectrum bars for waveform rendering
      const bars: number[] = [];
      const step = Math.max(1, Math.floor(this.freqBuf.length / 24));
      for (let i = 0; i < 24; i++) {
        bars.push((this.freqBuf[i * step] ?? 0) / 255);
      }

      this.callbacks.onAudioLevel?.(rms, bars);

      const now = performance.now();
      const keySuppressed = this.isKeyboardSuppressed();

      // Continuously adapt ambient noise floor when idle so quiet rooms stay clean and noisy fans self-calibrate
      if (!this.isSpeaking && rms < 0.035) {
        this.noiseFloor = Math.max(MIN_NOISE_FLOOR, this.noiseFloor * 0.94 + rms * 0.06);
      }

      // Respect configured sensitivity while staying clearly above ambient room noise during long silence
      const adaptiveThreshold = Math.max(MIN_ADAPTIVE_THRESHOLD_FLOOR, this.noiseFloor * 2.8 + 0.007);
      const baseThreshold = Math.max(this.sensitivity, adaptiveThreshold);
      // Raise threshold temporarily while user is typing on the keyboard
      const dynamicThreshold = keySuppressed ? Math.max(baseThreshold * 2.1, 0.042) : baseThreshold;

      // Ignore sharp isolated percussive clicks (very high peak vs tiny RMS, low speech energy)
      const isPercussiveClick = framePeak > PERCUSSIVE_CREST_LIMIT && rms < baseThreshold * 1.45;

      if (rms >= dynamicThreshold && !isPercussiveClick) {
        this.lastVoiceTs = now;
        this.speechFrameCount += 1;

        if (!this.isSpeaking && this.speechFrameCount >= MIN_SUSTAINED_VOICED_FRAMES) {
          this.isSpeaking = true;
          this.speechStartedAt = now;
          this.speechRmsSum = rms;
          this.speechRmsSamples = 1;
          this.speechPeakRms = rms;
          this.speechHadKeyboardOverlap = keySuppressed;
          this.callbacks.onSpeechStart?.();
        } else if (this.isSpeaking) {
          this.speechRmsSum += rms;
          this.speechRmsSamples += 1;
          if (rms > this.speechPeakRms) this.speechPeakRms = rms;
          if (keySuppressed) this.speechHadKeyboardOverlap = true;

          if (now - this.speechStartedAt >= MAX_CONTINUOUS_SPEECH_MS) {
            // Safety cap: never let steady background noise keep MediaRecorder stuck open forever
            this.noiseFloor = Math.min(0.03, this.noiseFloor * 0.7 + rms * 0.3);
            finishSpeech(now);
          }
        }
      } else {
        this.speechFrameCount = 0;
        if (this.isSpeaking && now - this.lastVoiceTs >= this.silenceTimeoutMs) {
          finishSpeech(now);
        }
      }
    };

    // Use setInterval (~30Hz) instead of requestAnimationFrame so voice capture NEVER stalls
    // when the user switches windows or Electron is running in the background.
    this.pollTimer = window.setInterval(poll, 33);
    return stream;
  }

  stop(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.isSpeaking = false;
    this.speechFrameCount = 0;
    this.speechStartedAt = 0;
    this.speechRmsSum = 0;
    this.speechRmsSamples = 0;
    this.speechPeakRms = 0;
    this.speechHadKeyboardOverlap = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.highPassFilter = null;
    this.clarityFilter = null;
    this.analyser = null;
  }
}
