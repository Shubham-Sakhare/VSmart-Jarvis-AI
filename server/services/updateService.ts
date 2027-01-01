import fs from 'node:fs';
import path from 'node:path';

export interface SoftwareUpdateStatus {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  feedConfigured: boolean;
  releaseNotes?: string;
  downloadUrl?: string;
  publishedAt?: string;
  checkedAt: string;
  message: string;
}

export function getCurrentAppVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const raw = fs.readFileSync(pkgPath, 'utf8');
    const parsed = JSON.parse(raw) as { version?: string };
    return (parsed.version || '1.0.0').replace(/^v/i, '').trim();
  } catch {
    return '1.0.0';
  }
}

export function compareSemver(a: string, b: string): number {
  const clean = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '0.0.0.0') {
    return true;
  }
  if (lower.startsWith('10.') || lower.startsWith('192.168.') || lower.startsWith('169.254.')) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(lower);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function validateSafeHttpsUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return undefined;
    if (isPrivateOrLocalHost(parsed.hostname)) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export const DEFAULT_VTECH_UPDATE_API_URL =
  'https://api.github.com/repos/vtecheasy/Products-Download/releases/tags/vsmart-ai-latest';

/**
 * Checks for a newer VSmart Desktop release from VSMART_UPDATE_FEED_URL
 * (defaults to vtecheasy/Products-Download `vsmart-ai-latest` GitHub release).
 * Supports either GitHub Releases API JSON (`tag_name`, `body`, `html_url`, `assets`)
 * or a custom JSON manifest (`version`, `notes`, `downloadUrl`, `publishedAt`).
 */
export async function checkForSoftwareUpdates(): Promise<SoftwareUpdateStatus> {
  const currentVersion = getCurrentAppVersion();
  const checkedAt = new Date().toISOString();
  const rawFeed = process.env.VSMART_UPDATE_FEED_URL?.trim() || DEFAULT_VTECH_UPDATE_API_URL;
  const usingDefaultFeed = !process.env.VSMART_UPDATE_FEED_URL?.trim();

  const safeFeedUrl = validateSafeHttpsUrl(rawFeed);
  if (!safeFeedUrl) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      feedConfigured: true,
      checkedAt,
      message: 'Update feed URL must be a valid public HTTPS URL.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(safeFeedUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json, application/json',
        'User-Agent': `VSmart-AI/${currentVersion}`,
      },
    });
    if (res.status === 404 && usingDefaultFeed) {
      return {
        currentVersion,
        latestVersion: currentVersion,
        updateAvailable: false,
        feedConfigured: true,
        checkedAt,
        message: `Running VSmart AI v${currentVersion}. Publish latest.yml + .exe under the "vsmart-ai-latest" release on vtecheasy/Products-Download to enable updates.`,
      };
    }
    if (!res.ok) {
      return {
        currentVersion,
        latestVersion: currentVersion,
        updateAvailable: false,
        feedConfigured: true,
        checkedAt,
        message: `Update server returned HTTP ${res.status}. Please try again later.`,
      };
    }

    const payload = (await res.json()) as {
      version?: string;
      tag_name?: string;
      notes?: string;
      body?: string;
      downloadUrl?: string;
      html_url?: string;
      publishedAt?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const latestVersion = (payload.version || payload.tag_name || currentVersion)
      .replace(/^v/i, '')
      .trim();

    const exeAssetUrl = payload.assets?.find((a) =>
      (a.name || '').toLowerCase().endsWith('.exe')
    )?.browser_download_url;

    const safeDownloadUrl = validateSafeHttpsUrl(
      payload.downloadUrl || exeAssetUrl || payload.html_url
    );

    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;
    return {
      currentVersion,
      latestVersion,
      updateAvailable,
      feedConfigured: true,
      releaseNotes: (payload.notes || payload.body || '').slice(0, 1200) || undefined,
      downloadUrl: safeDownloadUrl,
      publishedAt: payload.publishedAt || payload.published_at,
      checkedAt,
      message: updateAvailable
        ? `नया अपडेट v${latestVersion} उपलब्ध है! नीचे से नया .exe डाउनलोड करके इंस्टॉल करें।`
        : `आपका VSmart AI (v${currentVersion}) पूरी तरह अप-टू-डेट है।`,
    };
  } catch {
    return {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      feedConfigured: true,
      checkedAt,
      message: 'अपडेट सर्वर से कनेक्शन नहीं हो सका (ऑफ़लाइन या टाइमआउट)।',
    };
  } finally {
    clearTimeout(timeout);
  }
}
