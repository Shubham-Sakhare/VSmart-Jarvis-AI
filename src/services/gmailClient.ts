export interface GmailMessageSummary {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  unread: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
}

export interface ComposeEmailPayload {
  to: string;
  subject: string;
  body: string;
}

interface GmailApiHeader {
  name?: string;
  value?: string;
}

interface GmailApiPayloadPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  headers?: GmailApiHeader[];
  parts?: GmailApiPayloadPart[];
}

interface GmailApiMessage {
  id?: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: GmailApiPayloadPart;
}

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const SIMPLE_EMAIL_RE = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeRfc2047Subject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  if (!clean) return '(No Subject)';
  // ASCII-only subjects can be sent directly; UTF-8 (e.g. Hindi) uses RFC 2047 Base64 encoding
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return `=?UTF-8?B?${b64}?=`;
}

export function decodeBase64UrlUtf8(encoded: string): string {
  if (!encoded) return '';
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function stripHtmlToSafeText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractPlainTextBody(payload?: GmailApiPayloadPart): string {
  if (!payload) return '';

  const findPart = (
    part: GmailApiPayloadPart,
    targetMime: string
  ): string | null => {
    if (part.mimeType === targetMime && part.body?.data) {
      return decodeBase64UrlUtf8(part.body.data);
    }
    if (part.parts) {
      for (const child of part.parts) {
        const found = findPart(child, targetMime);
        if (found) return found;
      }
    }
    return null;
  };

  const plain = findPart(payload, 'text/plain');
  if (plain) return plain.trim();

  const html = findPart(payload, 'text/html');
  if (html) return stripHtmlToSafeText(html);

  if (payload.body?.data) {
    const decoded = decodeBase64UrlUtf8(payload.body.data);
    return payload.mimeType === 'text/html' ? stripHtmlToSafeText(decoded) : decoded.trim();
  }

  return '';
}

function getHeader(headers: GmailApiHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const match = headers.find((h) => (h.name ?? '').toLowerCase() === name.toLowerCase());
  return match?.value ?? '';
}

export function isValidRecipientEmail(email: string): boolean {
  const clean = sanitizeHeaderValue(email);
  return SIMPLE_EMAIL_RE.test(clean);
}

/**
 * Builds a safe, header-injection-proof RFC 2822 base64url payload for Gmail Drafts / Send.
 */
export function buildSafeRfc2822Raw(payload: ComposeEmailPayload): {
  ok: true;
  raw: string;
} | {
  ok: false;
  error: string;
} {
  const cleanTo = sanitizeHeaderValue(payload.to);
  if (!isValidRecipientEmail(cleanTo)) {
    return { ok: false, error: 'Please enter a valid recipient email address (e.g. name@example.com).' };
  }
  const encodedSubject = encodeRfc2047Subject(payload.subject);
  const cleanBody = (payload.body ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!cleanBody) {
    return { ok: false, error: 'Email message body cannot be empty.' };
  }

  const rfc2822 = [
    `To: ${cleanTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    cleanBody,
  ].join('\r\n');

  return { ok: true, raw: encodeBase64UrlUtf8(rfc2822) };
}

export class GmailAuthExpiredError extends Error {
  constructor() {
    super('Gmail session expired. Please sign in with Google again.');
    this.name = 'GmailAuthExpiredError';
  }
}

async function gmailFetchJson<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new GmailAuthExpiredError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gmail API error (${res.status}): ${errText.slice(0, 180) || res.statusText}`);
  }
  return (await res.json()) as T;
}

function mapMessageSummary(msg: GmailApiMessage): GmailMessageSummary {
  const headers = msg.payload?.headers;
  return {
    id: msg.id ?? '',
    threadId: msg.threadId ?? '',
    from: getHeader(headers, 'From') || 'Unknown sender',
    to: getHeader(headers, 'To') || '',
    subject: getHeader(headers, 'Subject') || '(No Subject)',
    date: getHeader(headers, 'Date') || '',
    snippet: (msg.snippet ?? '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
    unread: Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD'),
  };
}

export async function listGmailMessages(
  accessToken: string,
  options?: { query?: string; maxResults?: number }
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams();
  params.set('maxResults', String(Math.min(25, Math.max(1, options?.maxResults ?? 15))));
  if (options?.query?.trim()) {
    params.set('q', options.query.trim());
  }

  const listData = await gmailFetchJson<{ messages?: Array<{ id: string; threadId: string }> }>(
    `${GMAIL_API_BASE}/messages?${params.toString()}`,
    accessToken
  );

  const refs = listData.messages ?? [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.map((ref) =>
      gmailFetchJson<GmailApiMessage>(
        `${GMAIL_API_BASE}/messages/${encodeURIComponent(ref.id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
        accessToken
      )
    )
  );

  return details.map(mapMessageSummary);
}

export async function getGmailMessageDetail(
  accessToken: string,
  messageId: string
): Promise<GmailMessageDetail> {
  const full = await gmailFetchJson<GmailApiMessage>(
    `${GMAIL_API_BASE}/messages/${encodeURIComponent(messageId)}?format=full`,
    accessToken
  );
  const summary = mapMessageSummary(full);
  const bodyText = extractPlainTextBody(full.payload) || summary.snippet;
  return { ...summary, bodyText };
}

export async function createGmailDraft(
  accessToken: string,
  payload: ComposeEmailPayload
): Promise<{ id: string }> {
  const built = buildSafeRfc2822Raw(payload);
  if (!built.ok) {
    throw new Error(built.error);
  }
  const data = await gmailFetchJson<{ id?: string }>(
    `${GMAIL_API_BASE}/drafts`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ message: { raw: built.raw } }),
    }
  );
  return { id: data.id ?? '' };
}

export async function sendGmailMessage(
  accessToken: string,
  payload: ComposeEmailPayload
): Promise<{ id: string }> {
  const built = buildSafeRfc2822Raw(payload);
  if (!built.ok) {
    throw new Error(built.error);
  }
  const data = await gmailFetchJson<{ id?: string }>(
    `${GMAIL_API_BASE}/messages/send`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ raw: built.raw }),
    }
  );
  return { id: data.id ?? '' };
}
