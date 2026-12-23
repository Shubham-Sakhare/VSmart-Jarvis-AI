import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getMachineIdentity } from './machineIdService.ts';

function resolveLicenseDataDir(): string {
  const userDataDir = process.env.VSMART_USER_DATA_DIR?.trim();
  if (userDataDir) {
    return path.resolve(userDataDir, 'license_data');
  }
  return path.resolve(process.cwd(), 'server', 'data');
}

function getLicensePaths() {
  const dataDir = resolveLicenseDataDir();
  return {
    dataDir,
    licensesDbPath: path.join(dataDir, 'licenses.json'),
    deviceLicensePath: path.join(dataDir, 'device_license.json'),
    signingKeyPath: path.join(dataDir, '.license_signing_key'),
  };
}

export const DEFAULT_VTECH_BUY_URL = 'https://vtecheasy.great-site.net/products/39';
export const DEFAULT_VTECH_LICENSE_SERVER_URL = 'https://vtecheasy.great-site.net/backend';

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Supports both VTechEasy WordPress keys (e.g. D94D-E66D-99D8-C74C) and VSMART-XXXX-XXXX-XXXX keys
const VSMART_KEY_RE = /^VSMART-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const VTECH_HEX_KEY_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days offline grace period

let hasVerifiedRemoteThisBoot = false;

export interface LicenseRecord {
  licenseKey: string;
  customerEmail: string;
  customerName: string;
  plan: 'standard' | 'pro' | 'lifetime';
  status: 'active' | 'revoked';
  boundMachineId: string | null;
  boundDeviceName: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  resetCount: number;
}

export interface SignedLicenseTokenPayload {
  key: string;
  machineId: string;
  email: string;
  plan: string;
  iat: number;
  exp: number | null;
  verifiedAt: number;
}

export interface StoredDeviceLicense {
  licenseKey: string;
  maskedKey: string;
  customerEmail: string;
  customerName: string;
  plan: string;
  machineId: string;
  deviceName: string;
  activatedAt: string;
  expiresAt: string | null;
  lastVerifiedAt: string;
  token: string;
}

export interface LicenseStatusResponse {
  activated: boolean;
  licenseRequired: boolean;
  mode: 'remote' | 'local';
  provider: 'vtech_wp' | 'vsmart_api' | 'local';
  remoteServerUrlConfigured: boolean;
  machineId: string;
  deviceName: string;
  buyUrl?: string;
  license: Omit<StoredDeviceLicense, 'licenseKey' | 'token'> | null;
  reason?: string;
}

export interface LicenseTransportResponse {
  ok: boolean;
  status: number;
  data: Record<string, unknown> | null;
  blockedByHtmlChallenge?: boolean;
  rawError?: string;
}

export type LicenseJsonPostTransport = (
  url: string,
  body: Record<string, unknown>
) => Promise<LicenseTransportResponse>;

function ensureDataDir(): string {
  const { dataDir } = getLicensePaths();
  fs.mkdirSync(dataDir, { recursive: true });
  return dataDir;
}

function getSigningSecret(): string {
  const fromEnv = process.env.VSMART_LICENSE_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;

  ensureDataDir();
  const { signingKeyPath } = getLicensePaths();
  if (fs.existsSync(signingKeyPath)) {
    const existing = fs.readFileSync(signingKeyPath, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(signingKeyPath, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

function readLicenseRegistry(): LicenseRecord[] {
  ensureDataDir();
  const { licensesDbPath } = getLicensePaths();
  if (!fs.existsSync(licensesDbPath)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(licensesDbPath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LicenseRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLicenseRegistry(records: LicenseRecord[]): void {
  ensureDataDir();
  const { licensesDbPath } = getLicensePaths();
  fs.writeFileSync(licensesDbPath, JSON.stringify(records, null, 2), 'utf8');
}

export function readStoredDeviceLicense(): StoredDeviceLicense | null {
  ensureDataDir();
  const { deviceLicensePath } = getLicensePaths();
  if (!fs.existsSync(deviceLicensePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(deviceLicensePath, 'utf8')) as StoredDeviceLicense;
  } catch {
    return null;
  }
}

function writeStoredDeviceLicense(license: StoredDeviceLicense | null): void {
  ensureDataDir();
  const { deviceLicensePath } = getLicensePaths();
  if (!license) {
    if (fs.existsSync(deviceLicensePath)) fs.unlinkSync(deviceLicensePath);
    return;
  }
  fs.writeFileSync(deviceLicensePath, JSON.stringify(license, null, 2), 'utf8');
}

export function normalizeLicenseKey(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidLicenseKeyFormat(key: string): boolean {
  const clean = normalizeLicenseKey(key);
  return VTECH_HEX_KEY_RE.test(clean) || VSMART_KEY_RE.test(clean);
}

export function maskLicenseKey(key: string): string {
  const clean = normalizeLicenseKey(key);
  const parts = clean.split('-');
  if (parts.length !== 4) return '****-****-****-****';
  return `${parts[0]}-****-****-${parts[3]}`;
}

/**
 * Generates a cryptographically secure license key: VSMART-XXXX-XXXX-XXXX
 */
export function generateLicenseKey(): string {
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < 12; i++) {
    chars += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return `VSMART-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/**
 * Signs a license token with HMAC-SHA256.
 */
export function signLicenseToken(payload: SignedLicenseTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Cryptographically verifies an HMAC-SHA256 signed license token with timing-safe comparison.
 */
export function verifySignedLicenseToken(
  token: string,
  expectedMachineId: string
): { ok: true; payload: SignedLicenseTokenPayload } | { ok: false; error: string } {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'Malformed license token.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'License signature verification failed.' };
  }

  let payload: SignedLicenseTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedLicenseTokenPayload;
  } catch {
    return { ok: false, error: 'Corrupted license token payload.' };
  }

  if (payload.machineId !== expectedMachineId) {
    return {
      ok: false,
      error: 'License token does not match this laptop hardware ID.',
    };
  }

  if (payload.exp && Date.now() > payload.exp) {
    return { ok: false, error: 'License has expired. Please renew on the website.' };
  }

  return { ok: true, payload };
}

/**
 * Issues a new unique license key (called by live site payment webhook or local admin test panel).
 */
export function issueLicenseRecord(params: {
  customerEmail: string;
  customerName?: string;
  plan?: 'standard' | 'pro' | 'lifetime';
  validDays?: number | null;
}): LicenseRecord {
  const records = readLicenseRegistry();
  let key = generateLicenseKey();
  while (records.some((r) => r.licenseKey === key)) {
    key = generateLicenseKey();
  }

  const now = new Date();
  const expiresAt =
    typeof params.validDays === 'number' && params.validDays > 0
      ? new Date(now.getTime() + params.validDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  const record: LicenseRecord = {
    licenseKey: key,
    customerEmail: params.customerEmail.trim().toLowerCase(),
    customerName: (params.customerName ?? '').trim() || params.customerEmail.split('@')[0],
    plan: params.plan ?? 'pro',
    status: 'active',
    boundMachineId: null,
    boundDeviceName: null,
    activatedAt: null,
    expiresAt,
    createdAt: now.toISOString(),
    resetCount: 0,
  };

  records.unshift(record);
  writeLicenseRegistry(records);
  return record;
}

export function listIssuedLicenses(): LicenseRecord[] {
  return readLicenseRegistry();
}

export function revokeLicenseRecord(licenseKey: string): boolean {
  const clean = normalizeLicenseKey(licenseKey);
  const records = readLicenseRegistry();
  const found = records.find((r) => r.licenseKey === clean);
  if (!found) return false;
  found.status = 'revoked';
  writeLicenseRegistry(records);
  return true;
}

export function deleteLicenseRecordForTests(licenseKey: string): void {
  const clean = normalizeLicenseKey(licenseKey);
  const records = readLicenseRegistry().filter((r) => r.licenseKey !== clean);
  writeLicenseRegistry(records);
}

/**
 * Core 1-Laptop Activation Engine (local authority mode):
 * - Binds an unbound key to the requesting laptop's machineId.
 * - Allows re-activation on the SAME laptop.
 * - Strictly blocks activation on a DIFFERENT laptop (409 DEVICE_LIMIT_REACHED).
 */
export function activateLicenseLocally(params: {
  licenseKey: string;
  machineId: string;
  deviceName: string;
}):
  | {
      ok: true;
      token: string;
      record: LicenseRecord;
    }
  | {
      ok: false;
      code: 'INVALID_FORMAT' | 'NOT_FOUND' | 'REVOKED' | 'EXPIRED' | 'DEVICE_LIMIT_REACHED';
      error: string;
    } {
  const cleanKey = normalizeLicenseKey(params.licenseKey);
  if (!isValidLicenseKeyFormat(cleanKey)) {
    return {
      ok: false,
      code: 'INVALID_FORMAT',
      error: 'गलत License Key फॉर्मेट। सही फॉर्मेट: XXXX-XXXX-XXXX-XXXX (जैसे D94D-E66D-99D8-C74C)',
    };
  }

  const records = readLicenseRegistry();
  const record = records.find((r) => r.licenseKey === cleanKey);
  if (!record) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      error: 'यह License Key हमारे सिस्टम में नहीं मिली। कृपया सही की दर्ज करें।',
    };
  }

  if (record.status !== 'active') {
    return {
      ok: false,
      code: 'REVOKED',
      error: 'यह License Key बंद (revoked) कर दी गई है। कृपया सपोर्ट से संपर्क करें।',
    };
  }

  if (record.expiresAt && Date.now() > new Date(record.expiresAt).getTime()) {
    return {
      ok: false,
      code: 'EXPIRED',
      error: 'इस License Key की वैधता समाप्त हो गई है। कृपया वेबसाइट से रिन्यू करें।',
    };
  }

  // STRICT 1-LAPTOP RESTRICTION
  if (record.boundMachineId && record.boundMachineId !== params.machineId) {
    return {
      ok: false,
      code: 'DEVICE_LIMIT_REACHED',
      error: `यह License Key पहले से दूसरे लैपटॉप (${record.boundDeviceName || 'Another Device'}) पर एक्टिव है। एक की एक समय पर सिर्फ 1 लैपटॉप पर चल सकती है — पहले पुराने लैपटॉप से Deactivate करें।`,
    };
  }

  const nowIso = new Date().toISOString();
  if (!record.boundMachineId) {
    record.boundMachineId = params.machineId;
    record.boundDeviceName = params.deviceName;
    record.activatedAt = nowIso;
    writeLicenseRegistry(records);
  }

  const token = signLicenseToken({
    key: record.licenseKey,
    machineId: params.machineId,
    email: record.customerEmail,
    plan: record.plan,
    iat: Date.now(),
    exp: record.expiresAt ? new Date(record.expiresAt).getTime() : null,
    verifiedAt: Date.now(),
  });

  return { ok: true, token, record };
}

/**
 * Unbinds a license key from its bound laptop so the customer can transfer to a new laptop.
 */
export function deactivateLicenseLocally(params: {
  licenseKey: string;
  machineId: string;
  forceAdminReset?: boolean;
}): { ok: true; message: string } | { ok: false; error: string } {
  const cleanKey = normalizeLicenseKey(params.licenseKey);
  const records = readLicenseRegistry();
  const record = records.find((r) => r.licenseKey === cleanKey);
  if (!record) {
    return { ok: false, error: 'License key not found.' };
  }
  if (!params.forceAdminReset && record.boundMachineId && record.boundMachineId !== params.machineId) {
    return { ok: false, error: 'This key is bound to a different laptop and cannot be deactivated from here.' };
  }

  record.boundMachineId = null;
  record.boundDeviceName = null;
  record.activatedAt = null;
  record.resetCount += 1;
  writeLicenseRegistry(records);
  return { ok: true, message: 'Device unbound successfully. You can now activate this key on another laptop.' };
}

export function getRemoteLicenseServerUrl(): string | null {
  const raw = process.env.VSMART_LICENSE_SERVER_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getConfiguredBuyUrl(): string {
  return process.env.VSMART_BUY_URL?.trim() || DEFAULT_VTECH_BUY_URL;
}

export function isVTechWordPressBackend(remoteBase: string | null): boolean {
  if (!remoteBase) return false;
  if (process.env.VSMART_LICENSE_PROVIDER === 'vtech_wp') return true;
  if (process.env.VSMART_LICENSE_PROVIDER === 'vsmart_api') return false;
  return /vtecheasy|\/backend$/i.test(remoteBase);
}

export function buildVTechEndpointUrl(remoteBase: string, action: 'activate' | 'verify' | 'deactivate'): string {
  const cleanBase = remoteBase.replace(/\/+$/, '');
  return `${cleanBase}/?rest_route=/vtech/v1/products/license/${action}`;
}

export function isLicenseEnforcementEnabled(): boolean {
  return process.env.VSMART_REQUIRE_LICENSE === 'true';
}

export async function defaultJsonPostTransport(
  url: string,
  body: Record<string, unknown>
): Promise<LicenseTransportResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      return { ok: res.ok, status: res.status, data: parsed };
    } catch {
      const looksLikeChallenge = /<html|<script|aes\.js|__test|slowAES/i.test(text);
      return {
        ok: false,
        status: res.status || 502,
        data: null,
        blockedByHtmlChallenge: looksLikeChallenge,
        rawError: looksLikeChallenge
          ? 'Hosting anti-bot challenge blocked direct non-browser request.'
          : 'License server returned non-JSON response.',
      };
    }
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: null,
      blockedByHtmlChallenge: true,
      rawError: err instanceof Error ? err.message : 'Network error reaching license server.',
    };
  } finally {
    clearTimeout(timer);
  }
}

function mapVerifyReasonToFriendlyError(reason?: string): string {
  switch ((reason || '').toLowerCase()) {
    case 'device_mismatch':
      return 'यह License Key किसी दूसरे लैपटॉप से जुड़ी है (Device Mismatch)। एक की एक समय पर सिर्फ 1 लैपटॉप पर चलती है।';
    case 'revoked':
    case 'disabled':
    case 'inactive':
      return 'यह License Key बंद (revoked) कर दी गई है। कृपया VTechEasy सपोर्ट से संपर्क करें।';
    case 'expired':
      return 'इस License Key की वैधता समाप्त हो गई है। कृपया VTechEasy से रिन्यू करें।';
    case 'not_found':
    case 'invalid_key':
      return 'यह License Key VTechEasy रिकॉर्ड में नहीं मिली। कृपया अपनी सही की दर्ज करें।';
    default:
      return reason
        ? `License verification failed (${reason}).`
        : 'License verification failed on VTechEasy server.';
  }
}

export interface ActivateDeviceOptions {
  email?: string;
  customTransport?: LicenseJsonPostTransport;
  remoteBaseOverride?: string;
}

/**
 * Activates the current laptop against:
 * 1) VTechEasy WordPress REST API (`POST /backend/?rest_route=/vtech/v1/products/license/activate`)
 * 2) Generic VSmart Remote License Server (`POST /api/license/activate`)
 * 3) Built-in local License Authority (for local dev & testing)
 */
export async function activateCurrentDevice(
  licenseKey: string,
  options: ActivateDeviceOptions = {}
): Promise<
  | { ok: true; status: LicenseStatusResponse }
  | { ok: false; httpStatus: number; code: string; error: string }
> {
  const cleanKey = normalizeLicenseKey(licenseKey);
  if (!isValidLicenseKeyFormat(cleanKey)) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'INVALID_FORMAT',
      error: 'गलत License Key फॉर्मेट। सही फॉर्मेट: XXXX-XXXX-XXXX-XXXX (जैसे D94D-E66D-99D8-C74C)',
    };
  }

  const identity = await getMachineIdentity();
  const remoteBase = options.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const transport = options.customTransport ?? defaultJsonPostTransport;

  if (remoteBase && isVTechWordPressBackend(remoteBase)) {
    const cleanEmail = (options.email ?? '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return {
        ok: false,
        httpStatus: 400,
        code: 'EMAIL_REQUIRED',
        error: 'कृपया वही Email ID दर्ज करें जिससे आपने VTechEasy पर यह सॉफ्टवेयर खरीदा था।',
      };
    }

    const endpoint = buildVTechEndpointUrl(remoteBase, 'activate');
    const resp = await transport(endpoint, {
      license_key: cleanKey,
      device_id: identity.machineId,
      email: cleanEmail,
    });

    if (!resp.data) {
      return {
        ok: false,
        httpStatus: resp.status || 503,
        code: 'REMOTE_UNREACHABLE',
        error: resp.blockedByHtmlChallenge
          ? 'VTechEasy सर्वर से कनेक्शन verify नहीं हो पाया। कृपया VSmart Desktop (.exe) के अंदर से इंटरनेट ऑन करके दोबारा कोशिश करें।'
          : `VTechEasy license server से कनेक्ट नहीं हो पाया: ${resp.rawError || 'Network error'}`,
      };
    }

    const isSuccess = resp.data.success === true;
    if (!isSuccess) {
      const serverMsg =
        typeof resp.data.message === 'string' && resp.data.message.trim()
          ? resp.data.message.trim()
          : 'License activation rejected by VTechEasy server.';
      const isAnotherDevice = /another device|already active|device_mismatch/i.test(serverMsg);
      return {
        ok: false,
        httpStatus: isAnotherDevice ? 409 : resp.status >= 400 ? resp.status : 400,
        code: isAnotherDevice ? 'DEVICE_LIMIT_REACHED' : 'ACTIVATION_FAILED',
        error: isAnotherDevice
          ? `यह License Key पहले से किसी दूसरे लैपटॉप पर एक्टिव है (${serverMsg})। एक की एक समय पर सिर्फ 1 लैपटॉप पर चलती है।`
          : serverMsg,
      };
    }

    const nowIso = new Date().toISOString();
    const signedToken = signLicenseToken({
      key: cleanKey,
      machineId: identity.machineId,
      email: cleanEmail,
      plan: typeof resp.data.plan === 'string' ? resp.data.plan : 'lifetime',
      iat: Date.now(),
      exp: null,
      verifiedAt: Date.now(),
    });

    const stored: StoredDeviceLicense = {
      licenseKey: cleanKey,
      maskedKey: maskLicenseKey(cleanKey),
      customerEmail: cleanEmail,
      customerName:
        typeof resp.data.customer_name === 'string' && resp.data.customer_name.trim()
          ? resp.data.customer_name.trim()
          : cleanEmail.split('@')[0],
      plan: typeof resp.data.plan === 'string' ? resp.data.plan : 'lifetime',
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      activatedAt: nowIso,
      expiresAt: typeof resp.data.expires_at === 'string' ? resp.data.expires_at : null,
      lastVerifiedAt: nowIso,
      token: signedToken,
    };
    writeStoredDeviceLicense(stored);
    hasVerifiedRemoteThisBoot = true;

    return {
      ok: true,
      status: await getCurrentDeviceLicenseStatus({
        forceVerify: false,
        customTransport: options.customTransport,
        remoteBaseOverride: options.remoteBaseOverride,
      }),
    };
  }

  if (remoteBase) {
    const resp = await transport(`${remoteBase}/api/license/activate`, {
      licenseKey: cleanKey,
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      ...(options.email?.trim() ? { email: options.email.trim().toLowerCase() } : {}),
    });

    const data = resp.data as
      | {
          ok?: boolean;
          token?: string;
          customerEmail?: string;
          customerName?: string;
          plan?: string;
          activatedAt?: string;
          expiresAt?: string | null;
          code?: string;
          error?: string;
        }
      | null;

    if (!resp.ok || !data?.ok || !data.token) {
      return {
        ok: false,
        httpStatus: resp.status || 400,
        code: data?.code || 'ACTIVATION_FAILED',
        error: data?.error || resp.rawError || 'Remote license server rejected activation.',
      };
    }

    const nowIso = new Date().toISOString();
    const stored: StoredDeviceLicense = {
      licenseKey: cleanKey,
      maskedKey: maskLicenseKey(cleanKey),
      customerEmail: data.customerEmail || options.email?.trim().toLowerCase() || 'licensed-user',
      customerName: data.customerName || 'Licensed User',
      plan: data.plan || 'pro',
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      activatedAt: data.activatedAt || nowIso,
      expiresAt: data.expiresAt ?? null,
      lastVerifiedAt: nowIso,
      token: data.token,
    };
    writeStoredDeviceLicense(stored);
    hasVerifiedRemoteThisBoot = true;

    return {
      ok: true,
      status: await getCurrentDeviceLicenseStatus({
        forceVerify: false,
        customTransport: options.customTransport,
        remoteBaseOverride: options.remoteBaseOverride,
      }),
    };
  }

  const localResult = activateLicenseLocally({
    licenseKey: cleanKey,
    machineId: identity.machineId,
    deviceName: identity.deviceName,
  });

  if (!localResult.ok) {
    const httpStatus =
      localResult.code === 'DEVICE_LIMIT_REACHED'
        ? 409
        : localResult.code === 'NOT_FOUND'
          ? 404
          : localResult.code === 'REVOKED' || localResult.code === 'EXPIRED'
            ? 403
            : 400;
    return {
      ok: false,
      httpStatus,
      code: localResult.code,
      error: localResult.error,
    };
  }

  const nowIso = new Date().toISOString();
  const stored: StoredDeviceLicense = {
    licenseKey: localResult.record.licenseKey,
    maskedKey: maskLicenseKey(localResult.record.licenseKey),
    customerEmail: localResult.record.customerEmail,
    customerName: localResult.record.customerName,
    plan: localResult.record.plan,
    machineId: identity.machineId,
    deviceName: identity.deviceName,
    activatedAt: localResult.record.activatedAt || nowIso,
    expiresAt: localResult.record.expiresAt,
    lastVerifiedAt: nowIso,
    token: localResult.token,
  };
  writeStoredDeviceLicense(stored);

  return { ok: true, status: await getCurrentDeviceLicenseStatus() };
}

/**
 * Deactivates the current laptop and removes local activation token.
 */
export async function deactivateCurrentDevice(options?: {
  customTransport?: LicenseJsonPostTransport;
  remoteBaseOverride?: string;
}): Promise<{
  ok: boolean;
  message: string;
}> {
  const identity = await getMachineIdentity();
  const stored = readStoredDeviceLicense();
  if (!stored) {
    return { ok: true, message: 'No active license on this device.' };
  }

  const remoteBase = options?.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const transport = options?.customTransport ?? defaultJsonPostTransport;

  if (remoteBase && isVTechWordPressBackend(remoteBase)) {
    try {
      await transport(buildVTechEndpointUrl(remoteBase, 'deactivate'), {
        license_key: stored.licenseKey,
        device_id: identity.machineId,
      });
    } catch {
      // Clear local license even if server has no deactivate endpoint or is offline
    }
  } else if (remoteBase) {
    try {
      await transport(`${remoteBase}/api/license/deactivate`, {
        licenseKey: stored.licenseKey,
        machineId: identity.machineId,
      });
    } catch {
      // Clear local license even if offline
    }
  } else {
    deactivateLicenseLocally({
      licenseKey: stored.licenseKey,
      machineId: identity.machineId,
    });
  }

  writeStoredDeviceLicense(null);
  hasVerifiedRemoteThisBoot = false;
  return {
    ok: true,
    message: 'इस लैपटॉप से लाइसेंस हटा दिया गया है। डिवाइस ट्रांसफर के लिए VTechEasy डैशबोर्ड/सपोर्ट चेक करें।',
  };
}

export interface LicenseStatusOptions {
  forceVerify?: boolean;
  customTransport?: LicenseJsonPostTransport;
  remoteBaseOverride?: string;
}

/**
 * Checks the current laptop's license status.
 * For VTechEasy WordPress mode, calls `/vtech/v1/products/license/verify` on EVERY app startup
 * (and whenever `forceVerify` is true), with strict HMAC-SHA256 tamper protection on local storage.
 */
export async function getCurrentDeviceLicenseStatus(
  options: LicenseStatusOptions = {}
): Promise<LicenseStatusResponse> {
  const identity = await getMachineIdentity();
  const remoteBase = options.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const isVTech = isVTechWordPressBackend(remoteBase);
  const mode: 'remote' | 'local' = remoteBase ? 'remote' : 'local';
  const provider: 'vtech_wp' | 'vsmart_api' | 'local' = !remoteBase
    ? 'local'
    : isVTech
      ? 'vtech_wp'
      : 'vsmart_api';
  const licenseRequired = isLicenseEnforcementEnabled();
  const buyUrl = getConfiguredBuyUrl();
  const transport = options.customTransport ?? defaultJsonPostTransport;

  const baseUnactivated = (reason?: string): LicenseStatusResponse => ({
    activated: false,
    licenseRequired,
    mode,
    provider,
    remoteServerUrlConfigured: Boolean(remoteBase),
    machineId: identity.machineId,
    deviceName: identity.deviceName,
    buyUrl,
    license: null,
    ...(reason ? { reason } : {}),
  });

  const stored = readStoredDeviceLicense();
  if (!stored) {
    return baseUnactivated();
  }

  // Verify machine binding strictly
  if (stored.machineId !== identity.machineId) {
    return baseUnactivated('Hardware mismatch: this license file belongs to a different laptop.');
  }

  if (stored.expiresAt && Date.now() > new Date(stored.expiresAt).getTime()) {
    return baseUnactivated('License has expired.');
  }

  // Local HMAC tamper check (always enforced for local and VTechEasy-signed tokens)
  if (provider === 'local' || provider === 'vtech_wp') {
    const tokenCheck = verifySignedLicenseToken(stored.token, identity.machineId);
    if (!tokenCheck.ok) {
      return baseUnactivated(tokenCheck.error);
    }
  }

  if (provider === 'local') {
    const record = readLicenseRegistry().find((r) => r.licenseKey === stored.licenseKey);
    if (!record || record.status !== 'active' || record.boundMachineId !== identity.machineId) {
      return baseUnactivated('License was revoked or unbound from this laptop.');
    }
  } else if (provider === 'vtech_wp' && remoteBase) {
    const lastVerifiedMs = new Date(stored.lastVerifiedAt).getTime();
    const isWithinGraceWindow =
      Number.isFinite(lastVerifiedMs) && Date.now() - lastVerifiedMs <= OFFLINE_GRACE_MS;
    const shouldVerifyNow = Boolean(options.forceVerify) || !isWithinGraceWindow;

    if (shouldVerifyNow) {
      const endpoint = buildVTechEndpointUrl(remoteBase, 'verify');
      const resp = await transport(endpoint, {
        license_key: stored.licenseKey,
        device_id: identity.machineId,
      });

      if (resp.data) {
        const isValid = resp.data.valid === true || (resp.data.valid !== false && resp.data.success === true);
        if (!isValid) {
          const reason = typeof resp.data.reason === 'string' ? resp.data.reason : undefined;
          return baseUnactivated(mapVerifyReasonToFriendlyError(reason));
        }
        stored.lastVerifiedAt = new Date().toISOString();
        writeStoredDeviceLicense(stored);
        hasVerifiedRemoteThisBoot = true;
      } else {
        // Server unreachable (offline): allow only within 7-day offline grace window
        if (Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
          return baseUnactivated(
            'ऑफलाइन ग्रेस पीरियड समाप्त हो गया है। कृपया इंटरनेट कनेक्ट करके लाइसेंस वेरीफाई करें।'
          );
        }
      }
    }
  } else if (remoteBase) {
    // Generic VSmart remote license server
    const lastVerifiedMs = new Date(stored.lastVerifiedAt).getTime();
    if (options.forceVerify || Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
      const resp = await transport(`${remoteBase}/api/license/verify`, {
        licenseKey: stored.licenseKey,
        machineId: identity.machineId,
        token: stored.token,
      });
      const data = resp.data as { ok?: boolean; error?: string } | null;
      if (data) {
        if (!resp.ok || !data.ok) {
          return baseUnactivated(data.error || 'Remote license check failed.');
        }
        stored.lastVerifiedAt = new Date().toISOString();
        writeStoredDeviceLicense(stored);
        hasVerifiedRemoteThisBoot = true;
      } else if (Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
        return baseUnactivated('Offline grace period expired. Connect to internet to re-verify license.');
      }
    }
  }

  return {
    activated: true,
    licenseRequired,
    mode,
    provider,
    remoteServerUrlConfigured: Boolean(remoteBase),
    machineId: identity.machineId,
    deviceName: identity.deviceName,
    buyUrl,
    license: {
      maskedKey: stored.maskedKey,
      customerEmail: stored.customerEmail,
      customerName: stored.customerName,
      plan: stored.plan,
      machineId: stored.machineId,
      deviceName: stored.deviceName,
      activatedAt: stored.activatedAt,
      expiresAt: stored.expiresAt,
      lastVerifiedAt: stored.lastVerifiedAt,
    },
  };
}

export function resetLicenseBootVerifyFlagForTests(): void {
  hasVerifiedRemoteThisBoot = false;
}
