/**
 * Zero-dependency, bounded HTML/XML text extraction helpers.
 * Replaces `cheerio` to eliminate all transitive parse5/domutils/htmlparser2 DoS advisories.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
}

/**
 * Strips script/style/noscript/svg/comment blocks and HTML tags into normalized plain text.
 * Bounded to maxInputChars for linear, DoS-safe execution on untrusted web pages.
 */
export function stripHtmlToText(html: string, maxInputChars = 2_000_000): string {
  const safe = html.length > maxInputChars ? html.slice(0, maxInputChars) : html;
  const withoutBlocks = safe
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body\s*>/i.exec(withoutBlocks);
  const target = bodyMatch ? bodyMatch[1] : withoutBlocks;
  const noTags = target.replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(noTags).replace(/\s+/g, ' ').trim();
}

export function extractHtmlTitle(html: string): string {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
  if (!m) return '';
  const unwrapped = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeHtmlEntities(unwrapped.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function extractXmlTagText(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}\\s*>`, 'i');
  const m = re.exec(block);
  if (!m) return '';
  const unwrapped = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeHtmlEntities(unwrapped.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export interface ParsedRssItem {
  title: string;
  link: string;
  source: string;
  pubDate: string;
}

export function parseRssItems(xml: string, limit = 8): ParsedRssItem[] {
  const items: ParsedRssItem[] = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRe.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    items.push({
      title: extractXmlTagText(block, 'title'),
      link: extractXmlTagText(block, 'link'),
      source: extractXmlTagText(block, 'source'),
      pubDate: extractXmlTagText(block, 'pubDate'),
    });
  }
  return items;
}

export interface ParsedDuckDuckGoResult {
  title: string;
  href: string;
  snippet: string;
}

/**
 * Lightweight parser for DuckDuckGo HTML Lite search results.
 */
export function parseDuckDuckGoResults(html: string, limit = 6): ParsedDuckDuckGoResult[] {
  const results: ParsedDuckDuckGoResult[] = [];
  const anchorRe =
    /<a\b[^>]*class="[^"]*\bresult__a\b[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a\s*>/gi;
  const snippetRe =
    /<(?:a|div|span)\b[^>]*class="[^"]*\bresult__snippet\b[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)\s*>/i;

  let match: RegExpExecArray | null;
  while ((match = anchorRe.exec(html)) !== null && results.length < limit) {
    const href = decodeHtmlEntities(match[1]);
    const title = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    // Look ahead inside a bounded window after the anchor for its matching snippet
    const lookahead = html.slice(anchorRe.lastIndex, anchorRe.lastIndex + 2500);
    const snippetMatch = snippetRe.exec(lookahead);
    const snippet = snippetMatch
      ? decodeHtmlEntities(snippetMatch[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
      : '';
    if (title && href) {
      results.push({ title, href, snippet });
    }
  }
  return results;
}
