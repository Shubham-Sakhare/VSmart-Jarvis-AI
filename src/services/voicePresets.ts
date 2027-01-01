import type { VoicePresetId, VoiceSettings } from '../../shared/types.ts';

export interface VoicePresetConfig {
  id: Exclude<VoicePresetId, 'custom'>;
  label: string;
  description: string;
  patch: Pick<
    VoiceSettings,
    | 'voicePreset'
    | 'language'
    | 'vadSensitivity'
    | 'silenceTimeoutMs'
    | 'highPassCutoffHz'
    | 'noiseSuppression'
    | 'highAccuracyStt'
    | 'bargeInEnabled'
  >;
}

export const VOICE_PRESETS: VoicePresetConfig[] = [
  {
    id: 'standard',
    label: 'Standard',
    description: 'Balanced defaults for quiet rooms and automatic multilingual detection.',
    patch: {
      voicePreset: 'standard',
      language: 'auto',
      vadSensitivity: 0.035,
      silenceTimeoutMs: 1100,
      highPassCutoffHz: 85,
      noiseSuppression: true,
      highAccuracyStt: false,
      bargeInEnabled: true,
    },
  },
  {
    id: 'indian_contextual_english',
    label: 'Indian Contextual English',
    description:
      'Fine-tuned for regional Indian English accents: lower 0.028 VAD threshold catches soft consonant onsets, 1350ms silence hangover preserves syllable-timed cadence, 110Hz fan-hum filter + 3.2kHz clarity boost, and contextual en-IN accent transcription.',
    patch: {
      voicePreset: 'indian_contextual_english',
      language: 'en-IN',
      vadSensitivity: 0.028,
      silenceTimeoutMs: 1350,
      highPassCutoffHz: 110,
      noiseSuppression: true,
      highAccuracyStt: true,
      bargeInEnabled: true,
    },
  },
  {
    id: 'noisy_room',
    label: 'Noisy Room / Fan',
    description:
      'Higher 0.055 VAD threshold and steeper 135Hz low-cut filter for ceiling fans, traffic, or open offices.',
    patch: {
      voicePreset: 'noisy_room',
      language: 'auto',
      vadSensitivity: 0.055,
      silenceTimeoutMs: 1200,
      highPassCutoffHz: 135,
      noiseSuppression: true,
      highAccuracyStt: true,
      bargeInEnabled: true,
    },
  },
];

export function applyVoicePreset(
  current: VoiceSettings,
  presetId: Exclude<VoicePresetId, 'custom'>
): VoiceSettings {
  const found = VOICE_PRESETS.find((p) => p.id === presetId);
  if (!found) return current;
  return {
    ...current,
    ...found.patch,
  };
}

export function detectMatchingPreset(voice: VoiceSettings): VoicePresetId {
  for (const preset of VOICE_PRESETS) {
    const p = preset.patch;
    if (
      voice.language === p.language &&
      Math.abs(voice.vadSensitivity - p.vadSensitivity) < 0.001 &&
      voice.silenceTimeoutMs === p.silenceTimeoutMs &&
      voice.highPassCutoffHz === p.highPassCutoffHz &&
      voice.noiseSuppression === p.noiseSuppression &&
      voice.highAccuracyStt === p.highAccuracyStt
    ) {
      return preset.id;
    }
  }
  return 'custom';
}
