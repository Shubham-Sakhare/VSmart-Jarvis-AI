import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;
let cachedTtsClient: GoogleGenAI | null = null;
let cachedLiveClient: GoogleGenAI | null = null;
let cachedKeyFingerprint = '';

/**
 * Resolves the active server-side Gemini credential:
 * 1) User/environment GEMINI_API_KEY (priority)
 * 2) Optional server-side ADMIN_FALLBACK_GEMINI_API_KEY (when configured in hosted server secrets)
 */
export function resolveActiveGeminiCredential(): {
  apiKey: string | undefined;
  source: 'user_env' | 'admin_fallback' | 'none';
} {
  const primary = process.env.GEMINI_API_KEY?.trim();
  if (primary) {
    return { apiKey: primary, source: 'user_env' };
  }
  const adminFallback = process.env.ADMIN_FALLBACK_GEMINI_API_KEY?.trim();
  if (adminFallback) {
    return { apiKey: adminFallback, source: 'admin_fallback' };
  }
  return { apiKey: undefined, source: 'none' };
}

function ensureCacheMatchesActiveKey(): string | undefined {
  const { apiKey } = resolveActiveGeminiCredential();
  const fp = apiKey ?? '';
  if (fp !== cachedKeyFingerprint) {
    cachedKeyFingerprint = fp;
    cachedClient = null;
    cachedTtsClient = null;
    cachedLiveClient = null;
  }
  return apiKey;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = ensureCacheMatchesActiveKey();
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

/**
 * Dedicated v1beta client for Gemini 3.8 TTS & Gemini 3.5 Transcribe models.
 * @google/genai >= 3.0 defaults to v1, which rejects speechMetadata/speechConfig and v1beta transcribe.
 */
export function getGeminiTtsClient(): GoogleGenAI {
  const apiKey = ensureCacheMatchesActiveKey();
  if (!cachedTtsClient) {
    cachedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsClient;
}

/**
 * Dedicated v1beta client for Gemini 4 Live API (BidiGenerateContent).
 * @google/genai >= 3.0 defaults to v1, which returns 404 for Live API.
 */
export function getGeminiLiveClient(): GoogleGenAI {
  const apiKey = ensureCacheMatchesActiveKey();
  if (!cachedLiveClient) {
    cachedLiveClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedLiveClient;
}

export function isGeminiConfigured(): boolean {
  return resolveActiveGeminiCredential().source !== 'none';
}
