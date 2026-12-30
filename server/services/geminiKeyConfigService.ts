import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { resolveActiveGeminiCredential } from './geminiClient.ts';

export interface GeminiKeyStatus {
  configured: boolean;
  source: 'user_env' | 'admin_fallback' | 'none';
  maskedKey: string | null;
  storageTarget: 'user_data' | 'workspace_env';
}

export function resolveGeminiEnvFilePath(): {
  filePath: string;
  storageTarget: 'user_data' | 'workspace_env';
} {
  const userDataDir = process.env.VSMART_USER_DATA_DIR?.trim();
  if (userDataDir) {
    return {
      filePath: path.resolve(userDataDir, '.env'),
      storageTarget: 'user_data',
    };
  }
  return {
    filePath: path.resolve(process.cwd(), '.env'),
    storageTarget: 'workspace_env',
  };
}

export function maskGeminiApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••';
  return `${trimmed.slice(0, 4)}••••••${trimmed.slice(-4)}`;
}

export function validateGeminiApiKey(rawKey: string): { ok: true; key: string } | { ok: false; error: string } {
  const key = rawKey.trim();
  if (key.length < 16 || key.length > 256) {
    return { ok: false, error: 'Please enter a valid Gemini API key (16–256 characters).' };
  }
  if (/[\s\r\n"'`\\]/.test(key)) {
    return { ok: false, error: 'API key must not contain spaces, quotes, or line breaks.' };
  }
  return { ok: true, key };
}

function writeEnvAtomic(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function upsertEnvVariable(existingContent: string, varName: string, value: string | null): string {
  const lines = existingContent ? existingContent.split(/\r?\n/) : [];
  const lineRe = new RegExp(`^\\s*(?:export\\s+)?${varName}\\s*=`);
  const filtered = lines.filter((line) => !lineRe.test(line));
  while (filtered.length > 0 && filtered[filtered.length - 1] === '') {
    filtered.pop();
  }
  if (value !== null) {
    filtered.push(`${varName}=${value}`);
  }
  return filtered.length > 0 ? `${filtered.join('\n')}\n` : '';
}

export function getGeminiKeyStatus(): GeminiKeyStatus {
  const { apiKey, source } = resolveActiveGeminiCredential();
  const { storageTarget } = resolveGeminiEnvFilePath();
  return {
    configured: Boolean(apiKey),
    source,
    maskedKey: apiKey ? maskGeminiApiKey(apiKey) : null,
    storageTarget,
  };
}

export function saveGeminiApiKey(rawKey: string): { ok: true; status: GeminiKeyStatus } | { ok: false; error: string } {
  const validated = validateGeminiApiKey(rawKey);
  if (!validated.ok) return validated;

  const { filePath } = resolveGeminiEnvFilePath();
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const nextContent = upsertEnvVariable(existing, 'GEMINI_API_KEY', validated.key);
  writeEnvAtomic(filePath, nextContent);
  process.env.GEMINI_API_KEY = validated.key;

  return { ok: true, status: getGeminiKeyStatus() };
}

export function clearGeminiApiKey(): GeminiKeyStatus {
  const { filePath } = resolveGeminiEnvFilePath();
  if (fs.existsSync(filePath)) {
    const existing = fs.readFileSync(filePath, 'utf8');
    const nextContent = upsertEnvVariable(existing, 'GEMINI_API_KEY', null);
    writeEnvAtomic(filePath, nextContent);
  }
  delete process.env.GEMINI_API_KEY;
  return getGeminiKeyStatus();
}
