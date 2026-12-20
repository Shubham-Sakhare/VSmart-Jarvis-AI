import * as cheerio from 'cheerio';
import { getGeminiClient, isGeminiConfigured } from './geminiClient.ts';

export interface WebSearchLink {
  title: string;
  uri: string;
}

export interface LiveWebSearchResult {
  ok: boolean;
  provider: string;
  answer: string;
  links: WebSearchLink[];
}

interface CachedSearchEntry {
  result: LiveWebSearchResult;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_CACHE_ENTRIES = 80;
const FETCH_TIMEOUT_MS = 8_000;

const searchCache = new Map<string, CachedSearchEntry>();
let geminiGroundingCooldownUntil = 0;

function isHindiText(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

function isNewsQuery(query: string): boolean {
  return /\b(news|headlines|breaking|latest|today|updates?|cricket|match|score|india|world|business|tech|khabar|khabre|khabrein|samachar|taza|taaza)\b|खबर|खबरें|खबरे|समाचार|ताज़ा|ताजा|न्यूज़|न्यूज|आज\s*की/i.test(
    query
  );
}

function isTopHeadlinesOnlyQuery(query: string): boolean {
  const cleaned = query
    .replace(
      /आज\s*की|मुख्य|ताज़ा|ताजा|खबरें|खबर|समाचार|न्यूज़|न्यूज|गूगल\s*पर|सर्च\s*करके|हिंदी\s*में|बताओ|दिखाओ|सुनाओ|\b(aaj\s*ki|mukhya|taza|taaza|khabar|khabre|khabrein|samachar|google\s*par|search\s*karke|hindi\s*me|hindi\s*mein|batao|dikhao|sunao|latest|today'?s?|top|breaking|india|indian|news|headlines|in\s+hindi)\b/gi,
      ''
    )
    .replace(/[?.!।,]+/g, '')
    .trim();
  return cleaned.length < 3;
}

export function extractSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    // Handle DuckDuckGo redirect links like //duckduckgo.com/l/?uddg=https%3A%2F%2F...
    if (trimmed.includes('uddg=')) {
      const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
      const parsed = new URL(normalized);
      const target = parsed.searchParams.get('uddg');
      if (target) {
        const inner = new URL(target);
        if (inner.protocol === 'https:' || inner.protocol === 'http:') {
          return inner.toString();
        }
      }
    }
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed link
  }
  return null;
}

async function fetchTextWithTimeout(url: string, accept = '*/*'): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: accept,
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches live headlines or topic news from Google News RSS (zero API quota, fast, Hindi & English).
 */
export async function searchGoogleNewsRss(query: string): Promise<LiveWebSearchResult | null> {
  const hindi = isHindiText(query);
  const hl = hindi ? 'hi' : 'en-IN';
  const ceid = hindi ? 'IN:hi' : 'IN:en';

  const url = isTopHeadlinesOnlyQuery(query)
    ? `https://news.google.com/rss?hl=${hl}&gl=IN&ceid=${encodeURIComponent(ceid)}`
    : `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=IN&ceid=${encodeURIComponent(ceid)}`;

  const xml = await fetchTextWithTimeout(url, 'application/rss+xml, application/xml, text/xml');
  if (!xml) return null;

  const $ = cheerio.load(xml, { xmlMode: true });
  const items: Array<{ title: string; source: string; pubDate: string; uri: string }> = [];

  $('item').each((_idx, el) => {
    if (items.length >= 8) return false;
    const title = $(el).find('title').first().text().trim();
    const rawLink = $(el).find('link').first().text().trim();
    const source = $(el).find('source').first().text().trim();
    const pubDate = $(el).find('pubDate').first().text().trim();
    const safeUrl = extractSafeHttpUrl(rawLink);
    if (title && safeUrl) {
      items.push({ title, source, pubDate, uri: safeUrl });
    }
    return undefined;
  });

  if (items.length === 0) return null;

  const lines = items.map((item, idx) => {
    const meta = [item.source, item.pubDate ? item.pubDate.slice(0, 22) : ''].filter(Boolean).join(' · ');
    return `${idx + 1}. ${item.title}${meta ? ` (${meta})` : ''}`;
  });

  return {
    ok: true,
    provider: 'google_news_rss',
    answer: `Live Google News Results (${new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}):\n${lines.join('\n')}`,
    links: items.slice(0, 5).map((i) => ({ title: i.title, uri: i.uri })),
  };
}

/**
 * Fetches live organic web search snippets from DuckDuckGo HTML Lite (zero API quota).
 */
export async function searchDuckDuckGoHtml(query: string): Promise<LiveWebSearchResult | null> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const html = await fetchTextWithTimeout(url, 'text/html');
  if (!html) return null;

  const $ = cheerio.load(html);
  const results: Array<{ title: string; snippet: string; uri: string }> = [];

  $('.result').each((_idx, el) => {
    if (results.length >= 6) return false;
    const anchor = $(el).find('a.result__a').first();
    const title = anchor.text().trim();
    const href = anchor.attr('href') || '';
    const snippet = $(el).find('.result__snippet').first().text().replace(/\s+/g, ' ').trim();
    const safeUrl = extractSafeHttpUrl(href);
    if (title && safeUrl) {
      results.push({ title, snippet, uri: safeUrl });
    }
    return undefined;
  });

  if (results.length === 0) return null;

  const lines = results.map(
    (r, idx) => `${idx + 1}. ${r.title}${r.snippet ? ` — ${r.snippet}` : ''}`
  );

  return {
    ok: true,
    provider: 'duckduckgo_web',
    answer: `Live Web Search Results:\n${lines.join('\n')}`,
    links: results.slice(0, 5).map((r) => ({ title: r.title, uri: r.uri })),
  };
}

/**
 * Fetches factual summaries from Wikipedia API (Hindi or English, zero API quota).
 */
export async function searchWikipediaApi(query: string): Promise<LiveWebSearchResult | null> {
  const lang = isHindiText(query) ? 'hi' : 'en';
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=4&format=json&utf8=1`;
  const raw = await fetchTextWithTimeout(url, 'application/json');
  if (!raw) return null;

  try {
    const data = JSON.parse(raw) as {
      query?: { search?: Array<{ title: string; snippet: string }> };
    };
    const hits = data.query?.search ?? [];
    if (hits.length === 0) return null;

    const lines = hits.map((h, idx) => {
      const cleanSnippet = cheerio.load(`<span>${h.snippet}</span>`).text().replace(/\s+/g, ' ').trim();
      return `${idx + 1}. ${h.title}: ${cleanSnippet}`;
    });

    const links = hits.slice(0, 4).map((h) => ({
      title: `${h.title} — Wikipedia`,
      uri: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}`,
    }));

    return {
      ok: true,
      provider: 'wikipedia_api',
      answer: `Wikipedia Knowledge Results:\n${lines.join('\n')}`,
      links,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches live weather directly from wttr.in when user asks for weather/temperature.
 */
async function tryWeatherLookup(query: string): Promise<LiveWebSearchResult | null> {
  if (!/\b(weather|temperature|forecast|rain)\b|मौसम|तापमान|बारिश/i.test(query)) {
    return null;
  }
  const cityMatch = query.match(
    /(?:weather|temperature|forecast|मौसम|तापमान)\s*(?:in|of|at|for|का|की|में)?\s*([a-zA-Z\u0900-\u097F\s]{2,28})/i
  );
  const rawCity = cityMatch?.[1]
    ?.replace(/\b(today|now|tomorrow|please|tell|me|kaisa|hai|batao)\b|आज|अभी|कैसा|है|बताओ|दिखाओ/gi, '')
    .trim();
  const city = rawCity && rawCity.length >= 2 ? rawCity : 'India';

  const raw = await fetchTextWithTimeout(
    `https://wttr.in/${encodeURIComponent(city)}?format=j1`,
    'application/json'
  );
  if (!raw) return null;

  try {
    const data = JSON.parse(raw) as {
      current_condition?: Array<{
        temp_C?: string;
        FeelsLikeC?: string;
        humidity?: string;
        windspeedKmph?: string;
        weatherDesc?: Array<{ value?: string }>;
      }>;
      nearest_area?: Array<{ areaName?: Array<{ value?: string }>; country?: Array<{ value?: string }> }>;
    };
    const curr = data.current_condition?.[0];
    if (!curr?.temp_C) return null;
    const area = data.nearest_area?.[0]?.areaName?.[0]?.value || city;
    const desc = curr.weatherDesc?.[0]?.value || 'Clear';
    return {
      ok: true,
      provider: 'wttr_live',
      answer: `Live Weather for ${area}: ${curr.temp_C}°C (Feels like ${curr.FeelsLikeC ?? curr.temp_C}°C), ${desc}, Humidity ${curr.humidity ?? 'N/A'}%, Wind ${curr.windspeedKmph ?? 'N/A'} km/h.`,
      links: [{ title: `Live Weather — ${area}`, uri: `https://wttr.in/${encodeURIComponent(area)}` }],
    };
  } catch {
    return null;
  }
}

/**
 * Quota-Proof Live Internet Search Engine:
 * 1. Returns 5-min cached result if available.
 * 2. Uses zero-quota live feeds first (Google News RSS, DuckDuckGo Web, Weather, Wikipedia).
 * 3. Only falls back to Gemini Google Search Grounding if free live sources fail AND not cooling down from 429.
 */
export async function performQuotaSafeWebSearch(query: string): Promise<LiveWebSearchResult> {
  const cleanQuery = query.trim();
  const cacheKey = cleanQuery.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  const saveCache = (result: LiveWebSearchResult): LiveWebSearchResult => {
    if (searchCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = searchCache.keys().next().value;
      if (oldest) searchCache.delete(oldest);
    }
    searchCache.set(cacheKey, { result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  };

  // 1. Live Weather direct lookup
  const weather = await tryWeatherLookup(cleanQuery);
  if (weather) return saveCache(weather);

  // 2. News queries -> Google News RSS first (fast, fresh, Hindi/English, zero quota!)
  if (isNewsQuery(cleanQuery)) {
    const newsRes = await searchGoogleNewsRss(cleanQuery);
    if (newsRes) return saveCache(newsRes);
  }

  // 3. General web queries -> DuckDuckGo + Google News RSS + Wikipedia in parallel
  const [ddgRes, rssRes, wikiRes] = await Promise.all([
    searchDuckDuckGoHtml(cleanQuery),
    isNewsQuery(cleanQuery) ? Promise.resolve(null) : searchGoogleNewsRss(cleanQuery),
    searchWikipediaApi(cleanQuery),
  ]);

  if (ddgRes && rssRes) {
    return saveCache({
      ok: true,
      provider: 'duckduckgo+google_news',
      answer: `${ddgRes.answer}\n\nRelated Latest News:\n${rssRes.answer}`,
      links: [...ddgRes.links.slice(0, 3), ...rssRes.links.slice(0, 2)],
    });
  }
  if (ddgRes) return saveCache(ddgRes);
  if (rssRes) return saveCache(rssRes);
  if (wikiRes) return saveCache(wikiRes);

  // 4. Optional Gemini Google Search Grounding fallback (respecting 15-min 429 cooldown)
  if (isGeminiConfigured() && Date.now() >= geminiGroundingCooldownUntil) {
    try {
      const ai = getGeminiClient();
      const searchRes = await ai.models.generateContent({
        model: 'gemini-helium',
        contents: cleanQuery,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      const chunks = searchRes.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const links = chunks
        .map((c) => c.web)
        .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri))
        .slice(0, 5)
        .map((w) => ({ title: w.title ?? w.uri, uri: w.uri }));
      return saveCache({
        ok: true,
        provider: 'gemini_grounding',
        answer: searchRes.text ?? '',
        links,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/(429|RESOURCE_EXHAUSTED|rate[\s_-]*(?:limit|exceed)|quota|too many requests)/i.test(msg)) {
        geminiGroundingCooldownUntil = Date.now() + 15 * 60 * 1000;
      }
    }
  }

  return {
    ok: false,
    provider: 'none',
    answer: '',
    links: [],
  };
}
