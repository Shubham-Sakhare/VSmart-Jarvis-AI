export interface WakeWordMatch {
  detected: boolean;
  commandRemainder: string;
}

const PHONETIC_VARIANTS = [
  'hey vsmart',
  'hey v smart',
  'hey we smart',
  'hey b smart',
  'hi vsmart',
  'ok vsmart',
  'okay vsmart',
  'vsmart',
  'v smart',
];

export class WakeWordService {
  private lastTriggeredAt = 0;
  private cooldownMs = 1400;

  detect(transcript: string, customPhrase = 'hey vsmart'): WakeWordMatch {
    const clean = transcript
      .toLowerCase()
      .replace(/[.,!?।]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!clean) return { detected: false, commandRemainder: '' };

    const candidates = Array.from(
      new Set([customPhrase.toLowerCase().trim(), ...PHONETIC_VARIANTS].filter(Boolean))
    ).sort((a, b) => b.length - a.length);

    for (const phrase of candidates) {
      const idx = clean.indexOf(phrase);
      if (idx >= 0) {
        const now = Date.now();
        const after = clean.slice(idx + phrase.length).trim();
        if (now - this.lastTriggeredAt < this.cooldownMs && !after) {
          return { detected: false, commandRemainder: '' };
        }
        this.lastTriggeredAt = now;
        return {
          detected: true,
          commandRemainder: after,
        };
      }
    }

    return { detected: false, commandRemainder: '' };
  }

  resetCooldown(): void {
    this.lastTriggeredAt = 0;
  }
}
