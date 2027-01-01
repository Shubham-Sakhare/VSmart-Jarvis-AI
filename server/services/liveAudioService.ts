import { Modality, ThinkingLevel, type LiveServerMessage } from '@google/genai';
import { getGeminiLiveClient } from './geminiClient.ts';

export type NativeAudioEmotion = 'funny' | 'empathetic' | 'excited' | 'warm';

const MALE_VOICES = new Set(['Charon', 'Puck', 'Fenrir']);

function buildLiveNarratorInstruction(
  voiceName: string,
  emotion: NativeAudioEmotion,
  isExpressive: boolean
): string {
  const isMale = MALE_VOICES.has(voiceName);

  const persona = isMale
    ? 'a real Indian male voice actor with a confident, warm, natural Hindi and Indian-English voice'
    : isExpressive
      ? 'a real young Indian woman with an ultra-natural, lifelike, warm, emotionally expressive Hindi and Indian-English voice'
      : 'a real Indian female voice actor with a clear, warm, natural Hindi and Indian-English voice';

  let emotionDirection =
    'Speak with natural human warmth, subtle smiling inflection, real breathing cadence, and fluent Indian pronunciation—never robotic or monotonous.';
  if (emotion === 'funny') {
    emotionDirection =
      'Deliver this with genuine playful amusement and a soft, real, natural human laugh/chuckle when laughing (such as on हाहा or funny lines)—sound genuinely delighted like a real person laughing with a friend.';
  } else if (emotion === 'empathetic') {
    emotionDirection =
      'Deliver this with deep genuine empathy, soft gentle warmth, and comforting human care—slightly slower, reassuring tone like a caring companion.';
  } else if (emotion === 'excited') {
    emotionDirection =
      'Deliver this with bright, joyful, lively human enthusiasm and genuine smiling energy.';
  }

  return `You are ${persona} recording studio voiceover lines.
CRITICAL RULES:
1. When the user sends a line prefixed with "SCRIPT:", read ONLY those exact Hindi/English words aloud verbatim.
2. NEVER reply to the script, NEVER add extra words, NEVER change the meaning, NEVER say "SCRIPT", and NEVER speak stage directions.
3. ${emotionDirection}`;
}

export interface StreamLiveAudioOptions {
  text: string;
  prebuiltVoiceName: string;
  emotion: NativeAudioEmotion;
  isExpressive: boolean;
  signal?: AbortSignal;
  onPcmChunk: (chunk: Buffer) => void;
}

/**
 * Streams 24kHz 16-bit LE mono PCM audio directly from Gemini 4 Live native audio.
 * Resolves with total PCM bytes written once the turn finishes.
 */
export async function streamNativeLiveAudio(options: StreamLiveAudioOptions): Promise<number> {
  const { text, prebuiltVoiceName, emotion, isExpressive, signal, onPcmChunk } = options;

  const cleanedText = text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/<(laugh|breath|gasp)>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanedText || signal?.aborted) return 0;

  const liveAi = getGeminiLiveClient();
  let totalBytes = 0;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let sessionRef: { close: () => void } | null = null;
    let firstByteTimer: ReturnType<typeof setTimeout> | null = null;
    let maxTurnTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (firstByteTimer) {
        clearTimeout(firstByteTimer);
        firstByteTimer = null;
      }
      if (maxTurnTimer) {
        clearTimeout(maxTurnTimer);
        maxTurnTimer = null;
      }
      signal?.removeEventListener('abort', onAbort);
      if (sessionRef) {
        try {
          sessionRef.close();
        } catch {
          // Ignore already closed session
        }
        sessionRef = null;
      }
    };

    const finishOk = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const finishErr = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const onAbort = () => finishOk();
    signal?.addEventListener('abort', onAbort, { once: true });

    firstByteTimer = setTimeout(() => {
      if (totalBytes === 0) {
        finishErr(new Error('Gemini 4 Live native audio timed out before first chunk'));
      }
    }, 10_000);

    maxTurnTimer = setTimeout(() => {
      finishOk();
    }, 30_000);

    liveAi.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: prebuiltVoiceName },
            },
          },
          systemInstruction: buildLiveNarratorInstruction(prebuiltVoiceName, emotion, isExpressive),
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (settled || signal?.aborted) return;
            const parts = message.serverContent?.modelTurn?.parts ?? [];
            for (const part of parts) {
              if (part.inlineData?.data) {
                if (firstByteTimer) {
                  clearTimeout(firstByteTimer);
                  firstByteTimer = null;
                }
                const pcm = Buffer.from(part.inlineData.data, 'base64');
                if (pcm.length > 0) {
                  totalBytes += pcm.length;
                  onPcmChunk(pcm);
                }
              }
            }
            if (message.serverContent?.turnComplete) {
              finishOk();
            }
          },
          onerror: (err: unknown) => {
            if (totalBytes > 0) {
              finishOk();
            } else {
              finishErr(err);
            }
          },
          onclose: () => {
            finishOk();
          },
        },
      })
      .then((session) => {
        if (settled || signal?.aborted) {
          try {
            session.close();
          } catch {
            // ignore
          }
          return;
        }
        sessionRef = session;
        session.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: `SCRIPT: ${cleanedText}` }] }],
          turnComplete: true,
        });
      })
      .catch(finishErr);
  });

  return totalBytes;
}

/**
 * Wraps raw 24kHz 16-bit LE mono PCM into a standard RIFF WAV buffer (base64).
 */
export function pcm24kMonoToWavBase64(pcmChunks: Buffer[]): string {
  const pcmData = Buffer.concat(pcmChunks);
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmData.length, 40);

  return Buffer.concat([header, pcmData]).toString('base64');
}
