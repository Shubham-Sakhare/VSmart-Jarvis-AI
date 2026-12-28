import * as cheerio from 'cheerio';
import { performQuotaSafeWebSearch } from '../webSearchService.ts';
import { isPrivateOrLocalHostname } from './networkGuard.ts';
import { failResult, okResult, type ToolHandler } from './types.ts';

const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

export const webToolHandlers: Record<string, ToolHandler> = {
  web_search: async ({ toolName, args, startedAt }) => {
    const queryStr = String(args.query ?? '').trim();
    if (!queryStr) {
      return failResult(toolName, 'Search query is required.', startedAt);
    }
    const result = await performQuotaSafeWebSearch(queryStr);
    if (!result.ok || !result.answer) {
      return failResult(
        toolName,
        'लाइव इंटरनेट सर्च से अभी परिणाम नहीं मिल पाए। कृपया थोड़ी देर बाद दोबारा कोशिश करें।',
        startedAt
      );
    }
    return okResult(
      toolName,
      `Completed live web search for "${queryStr}" via ${result.provider}.`,
      { answer: result.answer, links: result.links, provider: result.provider },
      startedAt
    );
  },

  read_webpage: async ({ toolName, args, startedAt }) => {
    let currentUrl = new URL(String(args.url));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      let res: Response | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        if (!['http:', 'https:'].includes(currentUrl.protocol)) {
          return failResult(toolName, 'Only HTTP/HTTPS URLs are permitted.', startedAt);
        }
        if (isPrivateOrLocalHostname(currentUrl.hostname)) {
          return failResult(
            toolName,
            'Blocked: private or local network URLs cannot be fetched.',
            startedAt
          );
        }
        res = await fetch(currentUrl.toString(), {
          signal: controller.signal,
          redirect: 'manual',
          headers: { 'User-Agent': 'VSmartAI-Reader/1.0' },
        });
        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (!location) {
            return failResult(
              toolName,
              `Redirect response (HTTP ${res.status}) missing Location header.`,
              startedAt
            );
          }
          currentUrl = new URL(location, currentUrl);
          continue;
        }
        break;
      }
      if (!res || (res.status >= 300 && res.status < 400)) {
        return failResult(toolName, 'Blocked: too many redirects while fetching webpage.', startedAt);
      }
      if (!res.ok) {
        return failResult(toolName, `Failed to fetch webpage (HTTP ${res.status}).`, startedAt);
      }
      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentLength > MAX_BODY_BYTES) {
        return failResult(toolName, 'Webpage exceeds the 2 MB safety limit.', startedAt);
      }
      const html = (await res.text()).slice(0, MAX_BODY_BYTES);
      const $ = cheerio.load(html);
      $('script, style, noscript, svg').remove();
      const title = $('title').text().trim();
      const bodyText = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 9000);
      return okResult(
        toolName,
        `Extracted readable text from "${title || currentUrl.hostname}".`,
        { url: currentUrl.toString(), title, content: bodyText },
        startedAt
      );
    } finally {
      clearTimeout(timeout);
    }
  },
};
