import type { AppSettings } from '../../shared/types.ts';

export const INITIAL_SETTINGS: AppSettings = {
  ai: {
    provider: 'gemini',
    geminiModel: 'gemini-4-hydrogen',
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.1:8b',
    whisperUrl: 'http://127.0.0.1:9000/asr',
    thinkingDepth: 'low',
  },
  voice: {
    voicePreset: 'standard',
    language: 'hi-IN',
    vadSensitivity: 0.03,
    silenceTimeoutMs: 750,
    highPassCutoffHz: 95,
    noiseSuppression: true,
    bargeInEnabled: true,
    highAccuracyStt: true,
    wakeWordEnabled: false,
    wakeWordPhrase: 'hey vsmart',
    privacyMuted: false,
  },
  tts: {
    enabled: true,
    engine: 'gemini',
    voiceName: 'Kore',
    speechRate: 1.0,
    autoSpeak: true,
  },
  desktop: {
    minimizeToTray: false,
  },
  assistant: {
    name: 'JARVIS',
    persona: 'executive_assistant',
    tone: 'friendly',
  },
};

export function analyzeCodingBuildIntent(rawText: string): { isNewCodeBuild: boolean; wantsBrowser: boolean } {
  const trimmed = rawText.trim();
  const wantsBrowser =
    /(?:browser|ब्राउज़र|bruser|brouser|chrome|edge).*(?:open|khol|chala|run|dikha|launch|खोल|ओपन|चला|दिखा)|(?:open|launch|run|show)\s*(?:it\s*|this\s*|the\s*|my\s*|project\s*)?(?:in|on)\s*(?:the\s*)?(?:browser|chrome|edge)/i.test(
      trimmed
    );

  const isSimpleNonCodeCommand =
    /^(?:create folder|make folder|folder banao|create reminder|add task|note down|take a note|prepare email|इस डॉक्यूमेंट|इस स्क्रीनशॉट|मेरे Gmail Inbox)/i.test(
      trimmed
    );
  const mentionsCodingArtifact =
    /\b(website|web\s*app|landing\s*page|portfolio|calculator|todo|to-do|dashboard|game|project|app|application|html|css|javascript|typescript|react|node|script|software|code|coding|frontend|backend|login\s*page|form)\b|वेबसाइट|प्रोजेक्ट|कैलकुलेटर|गेम|कोड|सॉफ्टवेयर|ऐप/i.test(
      trimmed
    );
  const mentionsBuildVerb =
    /\b(banao|banado|bana\s*do|banani|build|create|develop|make|generate|likho|likh\s*do|write|code\s*karo|taiyar\s*karo)\b|बनाओ|बना\s*दो|बनानी|लिखो|तैयार\s*करो/i.test(
      trimmed
    );
  const isIdeaOnlyPrompt =
    /(?:idea|आइडिया|explain|samjhao|समझाओ|what is|difference between)/i.test(trimmed) &&
    !/\b(code|html|project|build|scaffold|browser|bruser)\b|कोड|प्रोजेक्ट|ब्राउज़र/i.test(trimmed);

  return {
    isNewCodeBuild: mentionsCodingArtifact && mentionsBuildVerb && !isIdeaOnlyPrompt && !isSimpleNonCodeCommand,
    wantsBrowser,
  };
}
