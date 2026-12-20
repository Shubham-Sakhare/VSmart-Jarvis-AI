import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { getGeminiClient, isGeminiConfigured } from './geminiClient.ts';
import { resolveSandboxPath } from './store.ts';

const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_EXTRACTED_CHARS = 18_000;

export const ALLOWED_DOCUMENT_EXTENSIONS = new Set([
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.html',
  '.htm',
  '.xml',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.py',
  '.css',
  '.log',
]);

export interface ExtractedDocumentResult {
  filename: string;
  relPath: string;
  extension: string;
  sizeBytes: number;
  charCount: number;
  truncated: boolean;
  text: string;
}

function unescapePdfString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function collectPdfTextOperators(source: string): string[] {
  const chunks: string[] = [];

  // Match literal strings followed by Tj
  const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = tjRegex.exec(source)) !== null) {
    const cleaned = unescapePdfString(m[1]).replace(/[^\x20-\x7E\n\r\t]/g, ' ').trim();
    if (cleaned.length > 0) chunks.push(cleaned);
  }

  // Match TJ arrays [(Hello) -12 (World)] TJ
  const tjArrRegex = /\[([^\]]{1,2000})\]\s*TJ/g;
  while ((m = tjArrRegex.exec(source)) !== null) {
    const inner = m[1];
    const parts: string[] = [];
    const strRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let sm: RegExpExecArray | null;
    while ((sm = strRegex.exec(inner)) !== null) {
      parts.push(unescapePdfString(sm[1]).replace(/[^\x20-\x7E]/g, ''));
    }
    const joined = parts.join('').trim();
    if (joined.length > 0) chunks.push(joined);
  }

  return chunks;
}

/**
 * Pure-Node PDF text extractor handling both uncompressed and FlateDecode compressed streams.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): string {
  const latin = buffer.toString('latin1');
  const pieces = collectPdfTextOperators(latin);

  // Also attempt inflating FlateDecode streams safely (bounded to 40 streams)
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let streamCount = 0;

  while ((match = streamRegex.exec(latin)) !== null && streamCount < 40) {
    streamCount += 1;
    const rawStream = Buffer.from(match[1], 'latin1');
    if (rawStream.length === 0 || rawStream.length > 2 * 1024 * 1024) continue;
    try {
      const inflated = zlib.inflateSync(rawStream, { maxOutputLength: 2 * 1024 * 1024 });
      const textChunk = collectPdfTextOperators(inflated.toString('latin1'));
      if (textChunk.length > 0) {
        pieces.push(...textChunk);
      }
    } catch {
      // Not a zlib stream or unsupported filter — safely skip
    }
  }

  return pieces
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function saveAndExtractUploadedDocument(params: {
  filename: string;
  contentBase64: string;
}): Promise<{ ok: true; document: ExtractedDocumentResult } | { ok: false; error: string }> {
  const baseName = path.basename(params.filename || '').trim();
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(safeName).toLowerCase();

  if (!safeName || !ALLOWED_DOCUMENT_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Unsupported file type "${ext || 'unknown'}". Allowed: PDF, TXT, MD, CSV, JSON, HTML, and code files.`,
    };
  }

  const cleanedBase64 = params.contentBase64.includes(',')
    ? params.contentBase64.split(',')[1]
    : params.contentBase64;

  const buffer = Buffer.from(cleanedBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_DOCUMENT_BYTES) {
    return {
      ok: false,
      error: 'File size must be between 1 byte and 8 MB.',
    };
  }

  const stampedName = `${Date.now().toString(36)}_${safeName}`;
  const resolved = resolveSandboxPath(`Documents/Uploads/${stampedName}`);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }

  fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
  fs.writeFileSync(resolved.absPath, buffer);

  let rawText = '';
  if (ext === '.pdf') {
    rawText = extractTextFromPdfBuffer(buffer);
    // Scanned/Unicode PDF fallback via Gemini multimodal when configured
    if (rawText.length < 40 && isGeminiConfigured()) {
      try {
        const ai = getGeminiClient();
        const res = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { inlineData: { mimeType: 'application/pdf', data: buffer.toString('base64') } },
              {
                text: 'Extract the clean, readable text and key data tables from this PDF document verbatim without adding commentary.',
              },
            ],
          },
        });
        rawText = (res.text ?? '').trim();
      } catch {
        // Keep whatever local extraction found
      }
    }
    if (!rawText) {
      return {
        ok: false,
        error: 'इस PDF से टेक्स्ट नहीं निकाला जा सका (शायद यह पासवर्ड-प्रोटेक्टेड या खाली है)।',
      };
    }
  } else {
    rawText = buffer.toString('utf8').replace(/\0/g, '').trim();
    if (!rawText) {
      return { ok: false, error: 'अपलोड की गई फ़ाइल खाली है।' };
    }
  }

  const truncated = rawText.length > MAX_EXTRACTED_CHARS;
  const finalText = truncated ? `${rawText.slice(0, MAX_EXTRACTED_CHARS)}\n...[truncated]` : rawText;

  return {
    ok: true,
    document: {
      filename: safeName,
      relPath: resolved.relPath,
      extension: ext,
      sizeBytes: buffer.length,
      charCount: rawText.length,
      truncated,
      text: finalText,
    },
  };
}
