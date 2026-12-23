var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// electron/main.ts
var import_electron = require("electron");
var import_node_fs8 = __toESM(require("node:fs"), 1);
var import_node_module = require("node:module");
var import_node_os7 = __toESM(require("node:os"), 1);
var import_node_path8 = __toESM(require("node:path"), 1);

// server/services/machineIdService.ts
var import_node_child_process = require("node:child_process");
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_os = __toESM(require("node:os"), 1);
var import_node_util = require("node:util");
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
var cachedIdentity = null;
async function readWindowsMachineGuid() {
  try {
    const { stdout } = await execFileAsync(
      "reg",
      ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
      { timeout: 3e3 }
    );
    const match = stdout.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
    if (match?.[1]) return match[1].trim();
  } catch {
  }
  return "";
}
async function readMacPlatformUuid() {
  try {
    const { stdout } = await execFileAsync(
      "ioreg",
      ["-rd1", "-c", "IOPlatformExpertDevice"],
      { timeout: 3e3 }
    );
    const match = stdout.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
    if (match?.[1]) return match[1].trim();
  } catch {
  }
  return "";
}
function readLinuxMachineId() {
  for (const candidate of ["/etc/machine-id", "/var/lib/dbus/machine-id"]) {
    try {
      if (import_node_fs.default.existsSync(candidate)) {
        const value = import_node_fs.default.readFileSync(candidate, "utf8").trim();
        if (value) return value;
      }
    } catch {
    }
  }
  return "";
}
function computeHashedMachineId(rawSignals) {
  const payload = [
    "vsmart-hw-v1",
    (rawSignals.osGuid ?? "").trim().toLowerCase(),
    rawSignals.hostname.trim().toLowerCase(),
    rawSignals.platform,
    rawSignals.arch,
    rawSignals.cpuModel.trim().toLowerCase(),
    String(rawSignals.totalMem)
  ].join("|");
  const digest = import_node_crypto.default.createHash("sha256").update(payload).digest("hex").slice(0, 32).toUpperCase();
  return `VSM-${digest.slice(0, 8)}-${digest.slice(8, 16)}-${digest.slice(16, 24)}`;
}
async function getMachineIdentity() {
  if (cachedIdentity) return cachedIdentity;
  const platform = import_node_os.default.platform();
  const arch = import_node_os.default.arch();
  const hostname = import_node_os.default.hostname() || "unknown-laptop";
  const cpuModel = import_node_os.default.cpus()?.[0]?.model || "generic-cpu";
  const totalMem = import_node_os.default.totalmem();
  let osGuid = "";
  if (platform === "win32") {
    osGuid = await readWindowsMachineGuid();
  } else if (platform === "darwin") {
    osGuid = await readMacPlatformUuid();
  } else {
    osGuid = readLinuxMachineId();
  }
  const machineId = computeHashedMachineId({
    osGuid,
    hostname,
    platform,
    arch,
    cpuModel,
    totalMem
  });
  cachedIdentity = {
    machineId,
    deviceName: `${hostname} (${platform}/${arch})`,
    platform,
    arch
  };
  return cachedIdentity;
}

// server/services/licenseService.ts
var import_node_crypto2 = __toESM(require("node:crypto"), 1);
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
function resolveLicenseDataDir() {
  const userDataDir = process.env.VSMART_USER_DATA_DIR?.trim();
  if (userDataDir) {
    return import_node_path.default.resolve(userDataDir, "license_data");
  }
  return import_node_path.default.resolve(process.cwd(), "server", "data");
}
function getLicensePaths() {
  const dataDir = resolveLicenseDataDir();
  return {
    dataDir,
    licensesDbPath: import_node_path.default.join(dataDir, "licenses.json"),
    deviceLicensePath: import_node_path.default.join(dataDir, "device_license.json"),
    signingKeyPath: import_node_path.default.join(dataDir, ".license_signing_key")
  };
}
var DEFAULT_VTECH_BUY_URL = "https://vtecheasy.great-site.net/products/39";
var DEFAULT_VTECH_LICENSE_SERVER_URL = "https://vtecheasy.great-site.net/backend";
var VSMART_KEY_RE = /^VSMART-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
var VTECH_HEX_KEY_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
var OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1e3;
var hasVerifiedRemoteThisBoot = false;
function ensureDataDir() {
  const { dataDir } = getLicensePaths();
  import_node_fs2.default.mkdirSync(dataDir, { recursive: true });
  return dataDir;
}
function getSigningSecret() {
  const fromEnv = process.env.VSMART_LICENSE_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  ensureDataDir();
  const { signingKeyPath } = getLicensePaths();
  if (import_node_fs2.default.existsSync(signingKeyPath)) {
    const existing = import_node_fs2.default.readFileSync(signingKeyPath, "utf8").trim();
    if (existing.length >= 32) return existing;
  }
  const generated = import_node_crypto2.default.randomBytes(32).toString("hex");
  import_node_fs2.default.writeFileSync(signingKeyPath, generated, { encoding: "utf8", mode: 384 });
  return generated;
}
function readLicenseRegistry() {
  ensureDataDir();
  const { licensesDbPath } = getLicensePaths();
  if (!import_node_fs2.default.existsSync(licensesDbPath)) {
    return [];
  }
  try {
    const raw = import_node_fs2.default.readFileSync(licensesDbPath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function writeLicenseRegistry(records) {
  ensureDataDir();
  const { licensesDbPath } = getLicensePaths();
  import_node_fs2.default.writeFileSync(licensesDbPath, JSON.stringify(records, null, 2), "utf8");
}
function readStoredDeviceLicense() {
  ensureDataDir();
  const { deviceLicensePath } = getLicensePaths();
  if (!import_node_fs2.default.existsSync(deviceLicensePath)) return null;
  try {
    return JSON.parse(import_node_fs2.default.readFileSync(deviceLicensePath, "utf8"));
  } catch {
    return null;
  }
}
function writeStoredDeviceLicense(license) {
  ensureDataDir();
  const { deviceLicensePath } = getLicensePaths();
  if (!license) {
    if (import_node_fs2.default.existsSync(deviceLicensePath)) import_node_fs2.default.unlinkSync(deviceLicensePath);
    return;
  }
  import_node_fs2.default.writeFileSync(deviceLicensePath, JSON.stringify(license, null, 2), "utf8");
}
function normalizeLicenseKey(raw) {
  return raw.trim().toUpperCase();
}
function isValidLicenseKeyFormat(key) {
  const clean = normalizeLicenseKey(key);
  return VTECH_HEX_KEY_RE.test(clean) || VSMART_KEY_RE.test(clean);
}
function maskLicenseKey(key) {
  const clean = normalizeLicenseKey(key);
  const parts = clean.split("-");
  if (parts.length !== 4) return "****-****-****-****";
  return `${parts[0]}-****-****-${parts[3]}`;
}
function signLicenseToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = import_node_crypto2.default.createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySignedLicenseToken(token, expectedMachineId) {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Malformed license token." };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = import_node_crypto2.default.createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !import_node_crypto2.default.timingSafeEqual(a, b)) {
    return { ok: false, error: "License signature verification failed." };
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { ok: false, error: "Corrupted license token payload." };
  }
  if (payload.machineId !== expectedMachineId) {
    return {
      ok: false,
      error: "License token does not match this laptop hardware ID."
    };
  }
  if (payload.exp && Date.now() > payload.exp) {
    return { ok: false, error: "License has expired. Please renew on the website." };
  }
  return { ok: true, payload };
}
function activateLicenseLocally(params) {
  const cleanKey = normalizeLicenseKey(params.licenseKey);
  if (!isValidLicenseKeyFormat(cleanKey)) {
    return {
      ok: false,
      code: "INVALID_FORMAT",
      error: "\u0917\u0932\u0924 License Key \u092B\u0949\u0930\u094D\u092E\u0947\u091F\u0964 \u0938\u0939\u0940 \u092B\u0949\u0930\u094D\u092E\u0947\u091F: XXXX-XXXX-XXXX-XXXX (\u091C\u0948\u0938\u0947 D94D-E66D-99D8-C74C)"
    };
  }
  const records = readLicenseRegistry();
  const record = records.find((r) => r.licenseKey === cleanKey);
  if (!record) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "\u092F\u0939 License Key \u0939\u092E\u093E\u0930\u0947 \u0938\u093F\u0938\u094D\u091F\u092E \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u0940\u0964 \u0915\u0943\u092A\u092F\u093E \u0938\u0939\u0940 \u0915\u0940 \u0926\u0930\u094D\u091C \u0915\u0930\u0947\u0902\u0964"
    };
  }
  if (record.status !== "active") {
    return {
      ok: false,
      code: "REVOKED",
      error: "\u092F\u0939 License Key \u092C\u0902\u0926 (revoked) \u0915\u0930 \u0926\u0940 \u0917\u0908 \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E \u0938\u092A\u094B\u0930\u094D\u091F \u0938\u0947 \u0938\u0902\u092A\u0930\u094D\u0915 \u0915\u0930\u0947\u0902\u0964"
    };
  }
  if (record.expiresAt && Date.now() > new Date(record.expiresAt).getTime()) {
    return {
      ok: false,
      code: "EXPIRED",
      error: "\u0907\u0938 License Key \u0915\u0940 \u0935\u0948\u0927\u0924\u093E \u0938\u092E\u093E\u092A\u094D\u0924 \u0939\u094B \u0917\u0908 \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E \u0935\u0947\u092C\u0938\u093E\u0907\u091F \u0938\u0947 \u0930\u093F\u0928\u094D\u092F\u0942 \u0915\u0930\u0947\u0902\u0964"
    };
  }
  if (record.boundMachineId && record.boundMachineId !== params.machineId) {
    return {
      ok: false,
      code: "DEVICE_LIMIT_REACHED",
      error: `\u092F\u0939 License Key \u092A\u0939\u0932\u0947 \u0938\u0947 \u0926\u0942\u0938\u0930\u0947 \u0932\u0948\u092A\u091F\u0949\u092A (${record.boundDeviceName || "Another Device"}) \u092A\u0930 \u090F\u0915\u094D\u091F\u093F\u0935 \u0939\u0948\u0964 \u090F\u0915 \u0915\u0940 \u090F\u0915 \u0938\u092E\u092F \u092A\u0930 \u0938\u093F\u0930\u094D\u092B 1 \u0932\u0948\u092A\u091F\u0949\u092A \u092A\u0930 \u091A\u0932 \u0938\u0915\u0924\u0940 \u0939\u0948 \u2014 \u092A\u0939\u0932\u0947 \u092A\u0941\u0930\u093E\u0928\u0947 \u0932\u0948\u092A\u091F\u0949\u092A \u0938\u0947 Deactivate \u0915\u0930\u0947\u0902\u0964`
    };
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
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
    verifiedAt: Date.now()
  });
  return { ok: true, token, record };
}
function deactivateLicenseLocally(params) {
  const cleanKey = normalizeLicenseKey(params.licenseKey);
  const records = readLicenseRegistry();
  const record = records.find((r) => r.licenseKey === cleanKey);
  if (!record) {
    return { ok: false, error: "License key not found." };
  }
  if (!params.forceAdminReset && record.boundMachineId && record.boundMachineId !== params.machineId) {
    return { ok: false, error: "This key is bound to a different laptop and cannot be deactivated from here." };
  }
  record.boundMachineId = null;
  record.boundDeviceName = null;
  record.activatedAt = null;
  record.resetCount += 1;
  writeLicenseRegistry(records);
  return { ok: true, message: "Device unbound successfully. You can now activate this key on another laptop." };
}
function getRemoteLicenseServerUrl() {
  const raw = process.env.VSMART_LICENSE_SERVER_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}
function getConfiguredBuyUrl() {
  return process.env.VSMART_BUY_URL?.trim() || DEFAULT_VTECH_BUY_URL;
}
function isVTechWordPressBackend(remoteBase) {
  if (!remoteBase) return false;
  if (process.env.VSMART_LICENSE_PROVIDER === "vtech_wp") return true;
  if (process.env.VSMART_LICENSE_PROVIDER === "vsmart_api") return false;
  return /vtecheasy|\/backend$/i.test(remoteBase);
}
function buildVTechEndpointUrl(remoteBase, action) {
  const cleanBase = remoteBase.replace(/\/+$/, "");
  return `${cleanBase}/?rest_route=/vtech/v1/products/license/${action}`;
}
function isLicenseEnforcementEnabled() {
  return process.env.VSMART_REQUIRE_LICENSE === "true";
}
async function defaultJsonPostTransport(url, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12e3);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const text = await res.text();
    try {
      const parsed = JSON.parse(text);
      return { ok: res.ok, status: res.status, data: parsed };
    } catch {
      const looksLikeChallenge = /<html|<script|aes\.js|__test|slowAES/i.test(text);
      return {
        ok: false,
        status: res.status || 502,
        data: null,
        blockedByHtmlChallenge: looksLikeChallenge,
        rawError: looksLikeChallenge ? "Hosting anti-bot challenge blocked direct non-browser request." : "License server returned non-JSON response."
      };
    }
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: null,
      blockedByHtmlChallenge: true,
      rawError: err instanceof Error ? err.message : "Network error reaching license server."
    };
  } finally {
    clearTimeout(timer);
  }
}
function mapVerifyReasonToFriendlyError(reason) {
  switch ((reason || "").toLowerCase()) {
    case "device_mismatch":
      return "\u092F\u0939 License Key \u0915\u093F\u0938\u0940 \u0926\u0942\u0938\u0930\u0947 \u0932\u0948\u092A\u091F\u0949\u092A \u0938\u0947 \u091C\u0941\u0921\u093C\u0940 \u0939\u0948 (Device Mismatch)\u0964 \u090F\u0915 \u0915\u0940 \u090F\u0915 \u0938\u092E\u092F \u092A\u0930 \u0938\u093F\u0930\u094D\u092B 1 \u0932\u0948\u092A\u091F\u0949\u092A \u092A\u0930 \u091A\u0932\u0924\u0940 \u0939\u0948\u0964";
    case "revoked":
    case "disabled":
    case "inactive":
      return "\u092F\u0939 License Key \u092C\u0902\u0926 (revoked) \u0915\u0930 \u0926\u0940 \u0917\u0908 \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E VTechEasy \u0938\u092A\u094B\u0930\u094D\u091F \u0938\u0947 \u0938\u0902\u092A\u0930\u094D\u0915 \u0915\u0930\u0947\u0902\u0964";
    case "expired":
      return "\u0907\u0938 License Key \u0915\u0940 \u0935\u0948\u0927\u0924\u093E \u0938\u092E\u093E\u092A\u094D\u0924 \u0939\u094B \u0917\u0908 \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E VTechEasy \u0938\u0947 \u0930\u093F\u0928\u094D\u092F\u0942 \u0915\u0930\u0947\u0902\u0964";
    case "not_found":
    case "invalid_key":
      return "\u092F\u0939 License Key VTechEasy \u0930\u093F\u0915\u0949\u0930\u094D\u0921 \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u0940\u0964 \u0915\u0943\u092A\u092F\u093E \u0905\u092A\u0928\u0940 \u0938\u0939\u0940 \u0915\u0940 \u0926\u0930\u094D\u091C \u0915\u0930\u0947\u0902\u0964";
    default:
      return reason ? `License verification failed (${reason}).` : "License verification failed on VTechEasy server.";
  }
}
async function activateCurrentDevice(licenseKey, options = {}) {
  const cleanKey = normalizeLicenseKey(licenseKey);
  if (!isValidLicenseKeyFormat(cleanKey)) {
    return {
      ok: false,
      httpStatus: 400,
      code: "INVALID_FORMAT",
      error: "\u0917\u0932\u0924 License Key \u092B\u0949\u0930\u094D\u092E\u0947\u091F\u0964 \u0938\u0939\u0940 \u092B\u0949\u0930\u094D\u092E\u0947\u091F: XXXX-XXXX-XXXX-XXXX (\u091C\u0948\u0938\u0947 D94D-E66D-99D8-C74C)"
    };
  }
  const identity = await getMachineIdentity();
  const remoteBase = options.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const transport = options.customTransport ?? defaultJsonPostTransport;
  if (remoteBase && isVTechWordPressBackend(remoteBase)) {
    const cleanEmail = (options.email ?? "").trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return {
        ok: false,
        httpStatus: 400,
        code: "EMAIL_REQUIRED",
        error: "\u0915\u0943\u092A\u092F\u093E \u0935\u0939\u0940 Email ID \u0926\u0930\u094D\u091C \u0915\u0930\u0947\u0902 \u091C\u093F\u0938\u0938\u0947 \u0906\u092A\u0928\u0947 VTechEasy \u092A\u0930 \u092F\u0939 \u0938\u0949\u092B\u094D\u091F\u0935\u0947\u092F\u0930 \u0916\u0930\u0940\u0926\u093E \u0925\u093E\u0964"
      };
    }
    const endpoint = buildVTechEndpointUrl(remoteBase, "activate");
    const resp = await transport(endpoint, {
      license_key: cleanKey,
      device_id: identity.machineId,
      email: cleanEmail
    });
    if (!resp.data) {
      return {
        ok: false,
        httpStatus: resp.status || 503,
        code: "REMOTE_UNREACHABLE",
        error: resp.blockedByHtmlChallenge ? "VTechEasy \u0938\u0930\u094D\u0935\u0930 \u0938\u0947 \u0915\u0928\u0947\u0915\u094D\u0936\u0928 verify \u0928\u0939\u0940\u0902 \u0939\u094B \u092A\u093E\u092F\u093E\u0964 \u0915\u0943\u092A\u092F\u093E VSmart Desktop (.exe) \u0915\u0947 \u0905\u0902\u0926\u0930 \u0938\u0947 \u0907\u0902\u091F\u0930\u0928\u0947\u091F \u0911\u0928 \u0915\u0930\u0915\u0947 \u0926\u094B\u092C\u093E\u0930\u093E \u0915\u094B\u0936\u093F\u0936 \u0915\u0930\u0947\u0902\u0964" : `VTechEasy license server \u0938\u0947 \u0915\u0928\u0947\u0915\u094D\u091F \u0928\u0939\u0940\u0902 \u0939\u094B \u092A\u093E\u092F\u093E: ${resp.rawError || "Network error"}`
      };
    }
    const isSuccess = resp.data.success === true;
    if (!isSuccess) {
      const serverMsg = typeof resp.data.message === "string" && resp.data.message.trim() ? resp.data.message.trim() : "License activation rejected by VTechEasy server.";
      const isAnotherDevice = /another device|already active|device_mismatch/i.test(serverMsg);
      return {
        ok: false,
        httpStatus: isAnotherDevice ? 409 : resp.status >= 400 ? resp.status : 400,
        code: isAnotherDevice ? "DEVICE_LIMIT_REACHED" : "ACTIVATION_FAILED",
        error: isAnotherDevice ? `\u092F\u0939 License Key \u092A\u0939\u0932\u0947 \u0938\u0947 \u0915\u093F\u0938\u0940 \u0926\u0942\u0938\u0930\u0947 \u0932\u0948\u092A\u091F\u0949\u092A \u092A\u0930 \u090F\u0915\u094D\u091F\u093F\u0935 \u0939\u0948 (${serverMsg})\u0964 \u090F\u0915 \u0915\u0940 \u090F\u0915 \u0938\u092E\u092F \u092A\u0930 \u0938\u093F\u0930\u094D\u092B 1 \u0932\u0948\u092A\u091F\u0949\u092A \u092A\u0930 \u091A\u0932\u0924\u0940 \u0939\u0948\u0964` : serverMsg
      };
    }
    const nowIso2 = (/* @__PURE__ */ new Date()).toISOString();
    const signedToken = signLicenseToken({
      key: cleanKey,
      machineId: identity.machineId,
      email: cleanEmail,
      plan: typeof resp.data.plan === "string" ? resp.data.plan : "lifetime",
      iat: Date.now(),
      exp: null,
      verifiedAt: Date.now()
    });
    const stored2 = {
      licenseKey: cleanKey,
      maskedKey: maskLicenseKey(cleanKey),
      customerEmail: cleanEmail,
      customerName: typeof resp.data.customer_name === "string" && resp.data.customer_name.trim() ? resp.data.customer_name.trim() : cleanEmail.split("@")[0],
      plan: typeof resp.data.plan === "string" ? resp.data.plan : "lifetime",
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      activatedAt: nowIso2,
      expiresAt: typeof resp.data.expires_at === "string" ? resp.data.expires_at : null,
      lastVerifiedAt: nowIso2,
      token: signedToken
    };
    writeStoredDeviceLicense(stored2);
    hasVerifiedRemoteThisBoot = true;
    return {
      ok: true,
      status: await getCurrentDeviceLicenseStatus({
        forceVerify: false,
        customTransport: options.customTransport,
        remoteBaseOverride: options.remoteBaseOverride
      })
    };
  }
  if (remoteBase) {
    const resp = await transport(`${remoteBase}/api/license/activate`, {
      licenseKey: cleanKey,
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      ...options.email?.trim() ? { email: options.email.trim().toLowerCase() } : {}
    });
    const data = resp.data;
    if (!resp.ok || !data?.ok || !data.token) {
      return {
        ok: false,
        httpStatus: resp.status || 400,
        code: data?.code || "ACTIVATION_FAILED",
        error: data?.error || resp.rawError || "Remote license server rejected activation."
      };
    }
    const nowIso2 = (/* @__PURE__ */ new Date()).toISOString();
    const stored2 = {
      licenseKey: cleanKey,
      maskedKey: maskLicenseKey(cleanKey),
      customerEmail: data.customerEmail || options.email?.trim().toLowerCase() || "licensed-user",
      customerName: data.customerName || "Licensed User",
      plan: data.plan || "pro",
      machineId: identity.machineId,
      deviceName: identity.deviceName,
      activatedAt: data.activatedAt || nowIso2,
      expiresAt: data.expiresAt ?? null,
      lastVerifiedAt: nowIso2,
      token: data.token
    };
    writeStoredDeviceLicense(stored2);
    hasVerifiedRemoteThisBoot = true;
    return {
      ok: true,
      status: await getCurrentDeviceLicenseStatus({
        forceVerify: false,
        customTransport: options.customTransport,
        remoteBaseOverride: options.remoteBaseOverride
      })
    };
  }
  const localResult = activateLicenseLocally({
    licenseKey: cleanKey,
    machineId: identity.machineId,
    deviceName: identity.deviceName
  });
  if (!localResult.ok) {
    const httpStatus = localResult.code === "DEVICE_LIMIT_REACHED" ? 409 : localResult.code === "NOT_FOUND" ? 404 : localResult.code === "REVOKED" || localResult.code === "EXPIRED" ? 403 : 400;
    return {
      ok: false,
      httpStatus,
      code: localResult.code,
      error: localResult.error
    };
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const stored = {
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
    token: localResult.token
  };
  writeStoredDeviceLicense(stored);
  return { ok: true, status: await getCurrentDeviceLicenseStatus() };
}
async function deactivateCurrentDevice(options) {
  const identity = await getMachineIdentity();
  const stored = readStoredDeviceLicense();
  if (!stored) {
    return { ok: true, message: "No active license on this device." };
  }
  const remoteBase = options?.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const transport = options?.customTransport ?? defaultJsonPostTransport;
  if (remoteBase && isVTechWordPressBackend(remoteBase)) {
    try {
      await transport(buildVTechEndpointUrl(remoteBase, "deactivate"), {
        license_key: stored.licenseKey,
        device_id: identity.machineId
      });
    } catch {
    }
  } else if (remoteBase) {
    try {
      await transport(`${remoteBase}/api/license/deactivate`, {
        licenseKey: stored.licenseKey,
        machineId: identity.machineId
      });
    } catch {
    }
  } else {
    deactivateLicenseLocally({
      licenseKey: stored.licenseKey,
      machineId: identity.machineId
    });
  }
  writeStoredDeviceLicense(null);
  hasVerifiedRemoteThisBoot = false;
  return {
    ok: true,
    message: "\u0907\u0938 \u0932\u0948\u092A\u091F\u0949\u092A \u0938\u0947 \u0932\u093E\u0907\u0938\u0947\u0902\u0938 \u0939\u091F\u093E \u0926\u093F\u092F\u093E \u0917\u092F\u093E \u0939\u0948\u0964 \u0921\u093F\u0935\u093E\u0907\u0938 \u091F\u094D\u0930\u093E\u0902\u0938\u092B\u0930 \u0915\u0947 \u0932\u093F\u090F VTechEasy \u0921\u0948\u0936\u092C\u094B\u0930\u094D\u0921/\u0938\u092A\u094B\u0930\u094D\u091F \u091A\u0947\u0915 \u0915\u0930\u0947\u0902\u0964"
  };
}
async function getCurrentDeviceLicenseStatus(options = {}) {
  const identity = await getMachineIdentity();
  const remoteBase = options.remoteBaseOverride?.trim() || getRemoteLicenseServerUrl();
  const isVTech = isVTechWordPressBackend(remoteBase);
  const mode = remoteBase ? "remote" : "local";
  const provider = !remoteBase ? "local" : isVTech ? "vtech_wp" : "vsmart_api";
  const licenseRequired = isLicenseEnforcementEnabled();
  const buyUrl = getConfiguredBuyUrl();
  const transport = options.customTransport ?? defaultJsonPostTransport;
  const baseUnactivated = (reason) => ({
    activated: false,
    licenseRequired,
    mode,
    provider,
    remoteServerUrlConfigured: Boolean(remoteBase),
    machineId: identity.machineId,
    deviceName: identity.deviceName,
    buyUrl,
    license: null,
    ...reason ? { reason } : {}
  });
  const stored = readStoredDeviceLicense();
  if (!stored) {
    return baseUnactivated();
  }
  if (stored.machineId !== identity.machineId) {
    return baseUnactivated("Hardware mismatch: this license file belongs to a different laptop.");
  }
  if (stored.expiresAt && Date.now() > new Date(stored.expiresAt).getTime()) {
    return baseUnactivated("License has expired.");
  }
  if (provider === "local" || provider === "vtech_wp") {
    const tokenCheck = verifySignedLicenseToken(stored.token, identity.machineId);
    if (!tokenCheck.ok) {
      return baseUnactivated(tokenCheck.error);
    }
  }
  if (provider === "local") {
    const record = readLicenseRegistry().find((r) => r.licenseKey === stored.licenseKey);
    if (!record || record.status !== "active" || record.boundMachineId !== identity.machineId) {
      return baseUnactivated("License was revoked or unbound from this laptop.");
    }
  } else if (provider === "vtech_wp" && remoteBase) {
    const lastVerifiedMs = new Date(stored.lastVerifiedAt).getTime();
    const isWithinGraceWindow = Number.isFinite(lastVerifiedMs) && Date.now() - lastVerifiedMs <= OFFLINE_GRACE_MS;
    const shouldVerifyNow = Boolean(options.forceVerify) || !isWithinGraceWindow;
    if (shouldVerifyNow) {
      const endpoint = buildVTechEndpointUrl(remoteBase, "verify");
      const resp = await transport(endpoint, {
        license_key: stored.licenseKey,
        device_id: identity.machineId
      });
      if (resp.data) {
        const isValid = resp.data.valid === true || resp.data.valid !== false && resp.data.success === true;
        if (!isValid) {
          const reason = typeof resp.data.reason === "string" ? resp.data.reason : void 0;
          return baseUnactivated(mapVerifyReasonToFriendlyError(reason));
        }
        stored.lastVerifiedAt = (/* @__PURE__ */ new Date()).toISOString();
        writeStoredDeviceLicense(stored);
        hasVerifiedRemoteThisBoot = true;
      } else {
        if (Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
          return baseUnactivated(
            "\u0911\u092B\u0932\u093E\u0907\u0928 \u0917\u094D\u0930\u0947\u0938 \u092A\u0940\u0930\u093F\u092F\u0921 \u0938\u092E\u093E\u092A\u094D\u0924 \u0939\u094B \u0917\u092F\u093E \u0939\u0948\u0964 \u0915\u0943\u092A\u092F\u093E \u0907\u0902\u091F\u0930\u0928\u0947\u091F \u0915\u0928\u0947\u0915\u094D\u091F \u0915\u0930\u0915\u0947 \u0932\u093E\u0907\u0938\u0947\u0902\u0938 \u0935\u0947\u0930\u0940\u092B\u093E\u0908 \u0915\u0930\u0947\u0902\u0964"
          );
        }
      }
    }
  } else if (remoteBase) {
    const lastVerifiedMs = new Date(stored.lastVerifiedAt).getTime();
    if (options.forceVerify || Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
      const resp = await transport(`${remoteBase}/api/license/verify`, {
        licenseKey: stored.licenseKey,
        machineId: identity.machineId,
        token: stored.token
      });
      const data = resp.data;
      if (data) {
        if (!resp.ok || !data.ok) {
          return baseUnactivated(data.error || "Remote license check failed.");
        }
        stored.lastVerifiedAt = (/* @__PURE__ */ new Date()).toISOString();
        writeStoredDeviceLicense(stored);
        hasVerifiedRemoteThisBoot = true;
      } else if (Date.now() - lastVerifiedMs > OFFLINE_GRACE_MS) {
        return baseUnactivated("Offline grace period expired. Connect to internet to re-verify license.");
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
      lastVerifiedAt: stored.lastVerifiedAt
    }
  };
}

// server/services/codeEditorService.ts
var import_node_child_process4 = require("node:child_process");
var import_node_fs5 = __toESM(require("node:fs"), 1);
var import_node_os3 = __toESM(require("node:os"), 1);
var import_node_path5 = __toESM(require("node:path"), 1);

// server/services/projectStudioService.ts
var import_node_child_process2 = require("node:child_process");
var import_node_fs3 = __toESM(require("node:fs"), 1);
var import_node_path3 = __toESM(require("node:path"), 1);
var import_node_util2 = require("node:util");
var import_esbuild = require("esbuild");

// server/services/store.ts
var import_node_path2 = __toESM(require("node:path"), 1);
var BASE_WRITABLE_DIR = process.env.VSMART_USER_DATA_DIR?.trim() ? import_node_path2.default.resolve(process.env.VSMART_USER_DATA_DIR.trim()) : process.cwd();
var DATA_DIR = import_node_path2.default.resolve(BASE_WRITABLE_DIR, "server", "data");
var STORE_PATH = import_node_path2.default.join(DATA_DIR, "vsmart_store.json");
var WORKSPACE_ROOT = import_node_path2.default.resolve(BASE_WRITABLE_DIR, "vsmart_workspace");

// server/services/projectStudioService.ts
var execFileAsync2 = (0, import_node_util2.promisify)(import_node_child_process2.execFile);
var PROJECTS_DIR = import_node_path3.default.resolve(WORKSPACE_ROOT, "Projects");
var MAX_FILE_BYTES = 512 * 1024;
var RUN_MAX_BUFFER = 128 * 1024;
var VALID_PROJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
function ensureProjectsRoot() {
  import_node_fs3.default.mkdirSync(PROJECTS_DIR, { recursive: true });
  return PROJECTS_DIR;
}
function resolveProjectDir(projectName) {
  ensureProjectsRoot();
  const clean = projectName.trim().replace(/^Projects[\\/]+/i, "");
  if (!clean || !VALID_PROJECT_NAME_RE.test(clean) || clean.includes("..")) {
    return {
      ok: false,
      error: "Invalid project name. Use letters, numbers, dashes, dots, or underscores only."
    };
  }
  const absDir = import_node_path3.default.resolve(PROJECTS_DIR, clean);
  if (!absDir.startsWith(PROJECTS_DIR + import_node_path3.default.sep)) {
    return { ok: false, error: "Project path escapes Projects sandbox." };
  }
  return { ok: true, projectName: clean, absDir, relDir: `Projects/${clean}` };
}
function resolveProjectFilePath(projectName, relativeFilePath) {
  const proj = resolveProjectDir(projectName);
  if (!proj.ok) return proj;
  const trimmed = relativeFilePath.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!trimmed || trimmed.includes("\0") || trimmed.split("/").some((seg) => seg === ".." || seg === ".env")) {
    return { ok: false, error: "Invalid or restricted relative file path." };
  }
  const absPath = import_node_path3.default.resolve(proj.absDir, trimmed);
  if (!absPath.startsWith(proj.absDir + import_node_path3.default.sep)) {
    return { ok: false, error: "Path traversal outside project directory is blocked." };
  }
  const relInProject = import_node_path3.default.relative(proj.absDir, absPath).split(import_node_path3.default.sep).join("/");
  return {
    ok: true,
    projectName: proj.projectName,
    absPath,
    relInProject,
    workspacePath: `Projects/${proj.projectName}/${relInProject}`
  };
}
var CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

// server/services/systemAppsService.ts
var import_node_child_process3 = require("node:child_process");
var import_node_fs4 = __toESM(require("node:fs"), 1);
var import_node_os2 = __toESM(require("node:os"), 1);
var import_node_path4 = __toESM(require("node:path"), 1);
var import_node_util3 = require("node:util");
var execFileAsync3 = (0, import_node_util3.promisify)(import_node_child_process3.execFile);
var CACHE_TTL_MS = 10 * 6e4;
var cachedApps = [];
var cacheExpiresAt = 0;
var cachedWindowsStartApps = [];
var windowsStartAppsLastFetchedAt = 0;
var pendingWindowsStartAppsPromise = null;
function makeAppId(prefix, name, target) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
  let hash = 0;
  for (let i = 0; i < target.length; i++) {
    hash = hash * 31 + target.charCodeAt(i) >>> 0;
  }
  return `${prefix}_${slug || "app"}_${hash.toString(36)}`;
}
function classifyAppCategory(name, hint = "") {
  const text = `${name} ${hint}`.toLowerCase();
  if (/(chrome|edge|firefox|brave|opera|safari|browser|chromium)/i.test(text)) return "Browsers";
  if (/(code|studio|git|terminal|powershell|cmd|bash|node|python|docker|postman|intellij|pycharm|android|cursor|sublime|vim)/i.test(text)) {
    return "Dev & Tools";
  }
  if (/(word|excel|powerpoint|outlook|notion|obsidian|slack|teams|zoom|whatsapp|telegram|discord|notepad|calc|calendar|mail|office|libreoffice)/i.test(text)) {
    return "Productivity";
  }
  if (/(spotify|vlc|music|video|media|paint|photoshop|gimp|blender|obs|camera|photos|audacity|steam)/i.test(text)) {
    return "Media";
  }
  if (/(settings|explorer|finder|task manager|control panel|snipping|system|monitor|utility|files)/i.test(text)) {
    return "System";
  }
  return "Apps";
}
function walkShortcuts(dir, depth, results) {
  if (depth < 0 || results.length >= 400) return;
  let entries;
  try {
    entries = import_node_fs4.default.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (results.length >= 400) break;
    const fullPath = import_node_path4.default.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkShortcuts(fullPath, depth - 1, results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".lnk")) {
      const base = entry.name.replace(/\.lnk$/i, "").trim();
      if (base && !/(uninstall|remove|readme|help|manual|website|documentation|release notes|license|update\s*check)/i.test(base)) {
        results.push({ name: base, fullPath });
      }
    }
  }
}
function walkWindowsUserPrograms(dir, depth, results) {
  if (depth < 0 || results.length >= 120) return;
  let entries;
  try {
    entries = import_node_fs4.default.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (results.length >= 120) break;
    const fullPath = import_node_path4.default.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (/^(locales|resources|swiftshader|bin|lib|swift|__pycache__|\.)/i.test(entry.name)) continue;
      walkWindowsUserPrograms(fullPath, depth - 1, results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".exe")) {
      const base = entry.name.replace(/\.exe$/i, "").trim();
      if (base && !/(unins|setup|install|update|crashpad|reporter|helper|elevat|squirrel|vcredist|pythonw|pip|node|esbuild)/i.test(
        base
      )) {
        results.push({ name: base, fullPath });
      }
    }
  }
}
function refreshWindowsStartAppsInBackground(force = false) {
  if (process.platform !== "win32") return;
  if (pendingWindowsStartAppsPromise) return;
  if (!force && cachedWindowsStartApps.length > 0 && Date.now() - windowsStartAppsLastFetchedAt < CACHE_TTL_MS) {
    return;
  }
  pendingWindowsStartAppsPromise = (async () => {
    try {
      const { stdout } = await execFileAsync3(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-ExecutionPolicy",
          "Bypass",
          "-Command",
          "Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress"
        ],
        {
          encoding: "utf8",
          timeout: 5e3,
          windowsHide: true,
          maxBuffer: 2 * 1024 * 1024
        }
      );
      if (!stdout?.trim()) return;
      const parsed = JSON.parse(stdout.trim());
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const results = [];
      for (const item of list) {
        const name = typeof item?.Name === "string" ? item.Name.trim() : "";
        const appId = typeof item?.AppID === "string" ? item.AppID.trim() : "";
        if (!name || !appId) continue;
        if (/(uninstall|readme|release notes|documentation|website|manual|help)/i.test(name)) continue;
        results.push({ name, appId });
      }
      if (results.length > 0) {
        cachedWindowsStartApps = results;
        windowsStartAppsLastFetchedAt = Date.now();
        cachedApps = discoverWindowsApps();
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
      }
    } catch {
    } finally {
      pendingWindowsStartAppsPromise = null;
    }
  })();
}
function discoverWindowsStartAppsViaPowerShell() {
  refreshWindowsStartAppsInBackground(false);
  return cachedWindowsStartApps;
}
function discoverWindowsApps() {
  const found = [];
  const seenNames = /* @__PURE__ */ new Set();
  const addApp = (app2) => {
    const key = app2.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    found.push({
      ...app2,
      id: makeAppId("win", app2.name, app2.launchTarget)
    });
  };
  const startMenuDirs = [
    import_node_path4.default.join(process.env.PROGRAMDATA || "C:\\ProgramData", "Microsoft", "Windows", "Start Menu", "Programs"),
    process.env.APPDATA ? import_node_path4.default.join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs") : ""
  ].filter(Boolean);
  const shortcuts = [];
  for (const dir of startMenuDirs) {
    if (import_node_fs4.default.existsSync(dir)) {
      walkShortcuts(dir, 4, shortcuts);
    }
  }
  for (const sc of shortcuts) {
    addApp({
      name: sc.name,
      category: classifyAppCategory(sc.name),
      platform: "win32",
      source: "Start Menu",
      launchTarget: sc.fullPath,
      launchKind: "windows_shortcut"
    });
  }
  const desktopDirs = [
    import_node_path4.default.join(import_node_os2.default.homedir(), "Desktop"),
    process.env.OneDrive ? import_node_path4.default.join(process.env.OneDrive, "Desktop") : "",
    process.env.PUBLIC ? import_node_path4.default.join(process.env.PUBLIC, "Desktop") : ""
  ].filter(Boolean);
  const desktopShortcuts = [];
  for (const dir of desktopDirs) {
    if (import_node_fs4.default.existsSync(dir)) {
      walkShortcuts(dir, 0, desktopShortcuts);
    }
  }
  for (const sc of desktopShortcuts) {
    addApp({
      name: sc.name,
      category: classifyAppCategory(sc.name),
      platform: "win32",
      source: "Desktop",
      launchTarget: sc.fullPath,
      launchKind: "windows_shortcut"
    });
  }
  const startApps = discoverWindowsStartAppsViaPowerShell();
  for (const item of startApps) {
    addApp({
      name: item.name,
      category: classifyAppCategory(item.name),
      platform: "win32",
      source: "Installed App",
      launchTarget: item.appId,
      launchKind: "windows_uwp"
    });
  }
  const localPrograms = process.env.LOCALAPPDATA ? import_node_path4.default.join(process.env.LOCALAPPDATA, "Programs") : "";
  if (localPrograms && import_node_fs4.default.existsSync(localPrograms)) {
    const userExes = [];
    walkWindowsUserPrograms(localPrograms, 2, userExes);
    for (const exe of userExes) {
      addApp({
        name: exe.name,
        category: classifyAppCategory(exe.name),
        platform: "win32",
        source: "Local Programs",
        launchTarget: exe.fullPath,
        launchKind: "windows_exe"
      });
    }
  }
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  const builtInWindows = [
    { name: "File Explorer", target: import_node_path4.default.join(systemRoot, "explorer.exe"), kind: "windows_exe" },
    { name: "Notepad", target: import_node_path4.default.join(systemRoot, "System32", "notepad.exe"), kind: "windows_exe" },
    { name: "Calculator", target: import_node_path4.default.join(systemRoot, "System32", "calc.exe"), kind: "windows_exe" },
    { name: "Paint", target: import_node_path4.default.join(systemRoot, "System32", "mspaint.exe"), kind: "windows_exe" },
    { name: "Task Manager", target: import_node_path4.default.join(systemRoot, "System32", "Taskmgr.exe"), kind: "windows_exe" },
    { name: "Windows Settings", target: "ms-settings:", kind: "windows_uri" },
    { name: "Snipping Tool", target: "ms-screenclip:", kind: "windows_uri" },
    { name: "Command Prompt", target: import_node_path4.default.join(systemRoot, "System32", "cmd.exe"), kind: "windows_exe" },
    {
      name: "PowerShell",
      target: import_node_path4.default.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
      kind: "windows_exe"
    }
  ];
  for (const item of builtInWindows) {
    if (item.kind === "windows_uri" || import_node_fs4.default.existsSync(item.target)) {
      addApp({
        name: item.name,
        category: classifyAppCategory(item.name),
        platform: "win32",
        source: "Windows System",
        launchTarget: item.target,
        launchKind: item.kind
      });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
function discoverMacApps() {
  const found = [];
  const seenNames = /* @__PURE__ */ new Set();
  const appDirs = ["/Applications", "/System/Applications", import_node_path4.default.join(import_node_os2.default.homedir(), "Applications")];
  for (const dir of appDirs) {
    let entries;
    try {
      entries = import_node_fs4.default.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.name.endsWith(".app")) continue;
      const name = entry.name.replace(/\.app$/i, "").trim();
      if (!name || seenNames.has(name.toLowerCase())) continue;
      seenNames.add(name.toLowerCase());
      const fullPath = import_node_path4.default.join(dir, entry.name);
      found.push({
        id: makeAppId("mac", name, fullPath),
        name,
        category: classifyAppCategory(name),
        platform: "darwin",
        source: dir === "/System/Applications" ? "macOS System" : "Applications",
        launchTarget: fullPath,
        launchKind: "macos_app"
      });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
function parseDesktopFile(filePath) {
  try {
    const content = import_node_fs4.default.readFileSync(filePath, "utf8");
    if (/^\s*NoDisplay\s*=\s*true/im.test(content)) return null;
    if (/^\s*Hidden\s*=\s*true/im.test(content)) return null;
    const nameMatch = content.match(/^\s*Name\s*=\s*(.+)$/m);
    const execMatch = content.match(/^\s*Exec\s*=\s*(.+)$/m);
    const catMatch = content.match(/^\s*Categories\s*=\s*(.+)$/m);
    if (!nameMatch?.[1] || !execMatch?.[1]) return null;
    const cleanExec = execMatch[1].replace(/%[a-zA-Z]/g, "").trim().split(/\s+/)[0]?.replace(/^["']|["']$/g, "");
    if (!cleanExec) return null;
    return {
      name: nameMatch[1].trim(),
      execBin: cleanExec,
      categories: catMatch?.[1]?.trim() ?? ""
    };
  } catch {
    return null;
  }
}
function findExecutableInPath(binName) {
  if (import_node_path4.default.isAbsolute(binName)) {
    return import_node_fs4.default.existsSync(binName) ? binName : null;
  }
  const pathEnv = process.env.PATH || "";
  for (const dir of pathEnv.split(import_node_path4.default.delimiter)) {
    if (!dir) continue;
    const candidate = import_node_path4.default.join(dir, binName);
    try {
      import_node_fs4.default.accessSync(candidate, import_node_fs4.default.constants.X_OK);
      return candidate;
    } catch {
    }
  }
  return null;
}
function discoverLinuxApps() {
  const found = [];
  const seenNames = /* @__PURE__ */ new Set();
  const addApp = (app2) => {
    const key = app2.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    found.push({
      ...app2,
      id: makeAppId("lin", app2.name, app2.launchTarget)
    });
  };
  const desktopDirs = [
    "/usr/share/applications",
    "/usr/local/share/applications",
    import_node_path4.default.join(import_node_os2.default.homedir(), ".local", "share", "applications")
  ];
  for (const dir of desktopDirs) {
    let files;
    try {
      files = import_node_fs4.default.readdirSync(dir).filter((f) => f.endsWith(".desktop"));
    } catch {
      continue;
    }
    for (const file of files.slice(0, 140)) {
      const parsed = parseDesktopFile(import_node_path4.default.join(dir, file));
      if (!parsed) continue;
      const resolvedBin = findExecutableInPath(parsed.execBin);
      if (!resolvedBin) continue;
      addApp({
        name: parsed.name,
        category: classifyAppCategory(parsed.name, parsed.categories),
        platform: "linux",
        source: "Installed Apps",
        launchTarget: resolvedBin,
        launchKind: "linux_bin"
      });
    }
  }
  const probeBins = [
    { name: "Google Chrome", bin: "google-chrome", category: "Browsers" },
    { name: "Chromium Browser", bin: "chromium", category: "Browsers" },
    { name: "Firefox", bin: "firefox", category: "Browsers" },
    { name: "VS Code", bin: "code", category: "Dev & Tools" },
    { name: "File Manager", bin: "nautilus", category: "System" },
    { name: "Terminal", bin: "gnome-terminal", category: "Dev & Tools" },
    { name: "Calculator", bin: "gnome-calculator", category: "Productivity" },
    { name: "Text Editor", bin: "gedit", category: "Productivity" },
    { name: "VLC Media Player", bin: "vlc", category: "Media" },
    { name: "Node.js Runtime", bin: "node", category: "Dev & Tools" },
    { name: "Python", bin: "python3", category: "Dev & Tools" },
    { name: "Git CLI", bin: "git", category: "Dev & Tools" },
    { name: "Bash Shell", bin: "bash", category: "System" }
  ];
  for (const probe of probeBins) {
    const resolved = findExecutableInPath(probe.bin);
    if (resolved) {
      addApp({
        name: probe.name,
        category: probe.category,
        platform: "linux",
        source: "System Installed",
        launchTarget: resolved,
        launchKind: "linux_bin"
      });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
function discoverInstalledSystemApps(forceRefresh = false) {
  if (forceRefresh || cachedApps.length === 0 || Date.now() > cacheExpiresAt) {
    const platform = import_node_os2.default.platform();
    if (platform === "win32") {
      cachedApps = discoverWindowsApps();
    } else if (platform === "darwin") {
      cachedApps = discoverMacApps();
    } else {
      cachedApps = discoverLinuxApps();
    }
    cacheExpiresAt = Date.now() + CACHE_TTL_MS;
  }
  return {
    platform: import_node_os2.default.platform(),
    hostname: import_node_os2.default.hostname(),
    apps: cachedApps.map(({ id, name, category, platform, source }) => ({
      id,
      name,
      category,
      platform,
      source
    }))
  };
}
function findDiscoveredAppById(appId) {
  if (cachedApps.length === 0) {
    discoverInstalledSystemApps(true);
  }
  return cachedApps.find((a) => a.id === appId) ?? null;
}
function spawnAndVerify(command, args, opts = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok, error) => {
      if (settled) return;
      settled = true;
      resolve({ ok, error });
    };
    try {
      const child = (0, import_node_child_process3.spawn)(command, args, {
        detached: true,
        stdio: "ignore",
        windowsHide: opts.windowsHide ?? false
      });
      child.once("error", (err) => finish(false, err.message));
      child.once("exit", (code) => {
        if (typeof code === "number" && code !== 0) {
          finish(false, `Process exited with code ${code}`);
        } else {
          finish(true);
        }
      });
      child.unref();
      setTimeout(() => finish(true), opts.waitMs ?? 180);
    } catch (err) {
      finish(false, err instanceof Error ? err.message : "Spawn failed");
    }
  });
}
async function launchDiscoveredSystemApp(appId) {
  const app2 = findDiscoveredAppById(appId);
  if (!app2) {
    return {
      ok: false,
      message: "Selected app was not found in this system\u2019s installed apps list."
    };
  }
  try {
    if (app2.launchKind === "windows_uwp") {
      const res2 = await spawnAndVerify("explorer.exe", [`shell:AppsFolder\\${app2.launchTarget}`], {
        windowsHide: true,
        waitMs: 220
      });
      return res2.ok ? { ok: true, appName: app2.name, message: `Launched ${app2.name}.` } : { ok: false, appName: app2.name, message: `Could not launch ${app2.name}: ${res2.error}` };
    }
    if (app2.launchKind === "windows_shortcut" || app2.launchKind === "windows_uri") {
      if (app2.launchKind === "windows_shortcut" && !import_node_fs4.default.existsSync(app2.launchTarget)) {
        return {
          ok: false,
          appName: app2.name,
          message: `Shortcut for ${app2.name} was not found on this PC.`
        };
      }
      const res2 = await spawnAndVerify("cmd.exe", ["/c", "start", "", app2.launchTarget], {
        windowsHide: true,
        waitMs: 240
      });
      return res2.ok ? { ok: true, appName: app2.name, message: `Launched ${app2.name}.` } : { ok: false, appName: app2.name, message: `Could not launch ${app2.name}: ${res2.error}` };
    }
    if (app2.launchKind === "windows_exe") {
      if (!import_node_fs4.default.existsSync(app2.launchTarget)) {
        return {
          ok: false,
          appName: app2.name,
          message: `Executable for ${app2.name} was not found on this PC.`
        };
      }
      const res2 = await spawnAndVerify(app2.launchTarget, app2.launchArgs ?? [], {
        waitMs: 200
      });
      return res2.ok ? { ok: true, appName: app2.name, message: `Launched ${app2.name}.` } : { ok: false, appName: app2.name, message: `Could not launch ${app2.name}: ${res2.error}` };
    }
    if (app2.launchKind === "macos_app") {
      await execFileAsync3("open", ["-a", app2.launchTarget], { timeout: 5e3 });
      return { ok: true, appName: app2.name, message: `Launched ${app2.name}.` };
    }
    const hasDisplay = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
    if (!hasDisplay) {
      return {
        ok: false,
        appName: app2.name,
        message: `${app2.name} \u0907\u0938 \u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0930 \u0907\u0902\u0938\u094D\u091F\u0949\u0932 \u0939\u0948, \u0932\u0947\u0915\u093F\u0928 GUI \u0910\u092A \u0932\u0949\u0928\u094D\u091A \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F VSmart \u0915\u094B \u092F\u0942\u091C\u093C\u0930 \u0915\u0947 Windows/macOS/Linux \u0921\u0947\u0938\u094D\u0915\u091F\u0949\u092A \u092A\u0930 \u091A\u0932\u093E\u0928\u093E \u0939\u094B\u0917\u093E\u0964`
      };
    }
    const res = await spawnAndVerify(app2.launchTarget, app2.launchArgs ?? [], { waitMs: 180 });
    return res.ok ? { ok: true, appName: app2.name, message: `Launched ${app2.name}.` } : { ok: false, appName: app2.name, message: `Could not launch ${app2.name}: ${res.error}` };
  } catch (err) {
    return {
      ok: false,
      appName: app2.name,
      message: err instanceof Error ? `Could not launch ${app2.name}: ${err.message}` : `Could not launch ${app2.name}.`
    };
  }
}

// server/services/codeEditorService.ts
var CACHE_TTL_MS2 = 10 * 6e4;
var cachedReport = null;
var cachedAt = 0;
var internalEditorsById = /* @__PURE__ */ new Map();
var BUILTIN_STUDIO_EDITOR = {
  id: "vsmart_code_studio",
  name: "VSmart AI Code Studio",
  shortName: "Code Studio",
  category: "builtin",
  badge: "Built-in + Live Preview",
  description: "Instant file tree, AI edits, deep audit, and live browser preview inside VSmart.",
  source: "builtin",
  recommended: true,
  launchKind: "builtin",
  executablePath: ""
};
function expandWindowsEnvVars(rawPath) {
  return rawPath.replace(/%([^%]+)%/g, (_m, varName) => process.env[varName] ?? "");
}
function buildEditorCatalog() {
  return [
    {
      id: "vscode",
      name: "Visual Studio Code",
      shortName: "VS Code",
      category: "code_editor",
      badge: "Installed on PC",
      description: "Open project folder directly in Microsoft VS Code with full extensions.",
      cliCommands: ["code", "code-insiders"],
      winPaths: [
        "%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe",
        "%ProgramFiles%\\Microsoft VS Code\\Code.exe",
        "%ProgramFiles(x86)%\\Microsoft VS Code\\Code.exe",
        "%LOCALAPPDATA%\\Programs\\Microsoft VS Code Insiders\\Code - Insiders.exe"
      ],
      macApps: ["/Applications/Visual Studio Code.app", "~/Applications/Visual Studio Code.app"],
      linuxPaths: ["/usr/bin/code", "/usr/share/code/bin/code", "/snap/bin/code"],
      appNameMatchers: [/^visual studio code/i, /^vs code/i]
    },
    {
      id: "cursor",
      name: "Cursor AI Editor",
      shortName: "Cursor",
      category: "ai_ide",
      badge: "AI Code Editor",
      description: "Open project folder directly in Cursor AI IDE on this PC.",
      cliCommands: ["cursor"],
      winPaths: [
        "%LOCALAPPDATA%\\Programs\\cursor\\Cursor.exe",
        "%LOCALAPPDATA%\\Cursor\\Cursor.exe",
        "%ProgramFiles%\\Cursor\\Cursor.exe"
      ],
      macApps: ["/Applications/Cursor.app", "~/Applications/Cursor.app"],
      linuxPaths: ["/usr/bin/cursor", "/usr/local/bin/cursor", "/opt/Cursor/cursor"],
      appNameMatchers: [/^cursor\b/i]
    },
    {
      id: "windsurf",
      name: "Windsurf AI IDE",
      shortName: "Windsurf",
      category: "ai_ide",
      badge: "AI Code Editor",
      description: "Open project folder in Windsurf AI code editor.",
      cliCommands: ["windsurf"],
      winPaths: [
        "%LOCALAPPDATA%\\Programs\\Windsurf\\Windsurf.exe",
        "%ProgramFiles%\\Windsurf\\Windsurf.exe"
      ],
      macApps: ["/Applications/Windsurf.app", "~/Applications/Windsurf.app"],
      linuxPaths: ["/usr/bin/windsurf", "/usr/local/bin/windsurf"],
      appNameMatchers: [/^windsurf\b/i]
    },
    {
      id: "antigravity",
      name: "Antigravity IDE",
      shortName: "Antigravity",
      category: "ai_ide",
      badge: "AI Code Editor",
      description: "Open project folder in Antigravity IDE installed on this PC.",
      cliCommands: ["antigravity", "agy"],
      winPaths: [
        "%LOCALAPPDATA%\\Programs\\Antigravity\\Antigravity.exe",
        "%ProgramFiles%\\Antigravity\\Antigravity.exe"
      ],
      macApps: ["/Applications/Antigravity.app", "~/Applications/Antigravity.app"],
      linuxPaths: ["/usr/bin/antigravity", "/usr/local/bin/antigravity"],
      appNameMatchers: [/^antigravity\b/i]
    },
    {
      id: "trae",
      name: "Trae AI IDE",
      shortName: "Trae",
      category: "ai_ide",
      badge: "AI Code Editor",
      description: "Open project folder in Trae AI code editor.",
      cliCommands: ["trae"],
      winPaths: ["%LOCALAPPDATA%\\Programs\\Trae\\Trae.exe", "%ProgramFiles%\\Trae\\Trae.exe"],
      macApps: ["/Applications/Trae.app", "~/Applications/Trae.app"],
      linuxPaths: ["/usr/bin/trae", "/usr/local/bin/trae"],
      appNameMatchers: [/^trae\b/i]
    },
    {
      id: "webstorm",
      name: "JetBrains WebStorm",
      shortName: "WebStorm",
      category: "full_ide",
      badge: "JetBrains IDE",
      description: "Open web project directly in JetBrains WebStorm.",
      cliCommands: ["webstorm", "wstorm"],
      winPaths: ["%ProgramFiles%\\JetBrains\\WebStorm\\bin\\webstorm64.exe"],
      macApps: ["/Applications/WebStorm.app", "~/Applications/WebStorm.app"],
      linuxPaths: ["/usr/bin/webstorm", "/snap/bin/webstorm"],
      appNameMatchers: [/webstorm/i]
    },
    {
      id: "intellij",
      name: "IntelliJ IDEA",
      shortName: "IntelliJ",
      category: "full_ide",
      badge: "JetBrains IDE",
      description: "Open project directly in IntelliJ IDEA.",
      cliCommands: ["idea", "intellij-idea-community", "intellij-idea-ultimate"],
      winPaths: [
        "%ProgramFiles%\\JetBrains\\IntelliJ IDEA Community Edition\\bin\\idea64.exe",
        "%ProgramFiles%\\JetBrains\\IntelliJ IDEA\\bin\\idea64.exe"
      ],
      macApps: ["/Applications/IntelliJ IDEA.app", "/Applications/IntelliJ IDEA CE.app"],
      linuxPaths: ["/usr/bin/idea", "/snap/bin/intellij-idea-community", "/snap/bin/intellij-idea-ultimate"],
      appNameMatchers: [/intellij idea/i]
    },
    {
      id: "pycharm",
      name: "JetBrains PyCharm",
      shortName: "PyCharm",
      category: "full_ide",
      badge: "JetBrains IDE",
      description: "Open Python or web project in PyCharm.",
      cliCommands: ["pycharm", "charm"],
      winPaths: [
        "%ProgramFiles%\\JetBrains\\PyCharm Community Edition\\bin\\pycharm64.exe",
        "%ProgramFiles%\\JetBrains\\PyCharm\\bin\\pycharm64.exe"
      ],
      macApps: ["/Applications/PyCharm.app", "/Applications/PyCharm CE.app"],
      linuxPaths: ["/usr/bin/pycharm", "/snap/bin/pycharm-community", "/snap/bin/pycharm-professional"],
      appNameMatchers: [/pycharm/i]
    },
    {
      id: "android_studio",
      name: "Android Studio",
      shortName: "Android Studio",
      category: "full_ide",
      badge: "Mobile IDE",
      description: "Open project in Android Studio.",
      cliCommands: ["studio"],
      winPaths: ["%ProgramFiles%\\Android\\Android Studio\\bin\\studio64.exe"],
      macApps: ["/Applications/Android Studio.app"],
      linuxPaths: ["/usr/bin/android-studio", "/snap/bin/android-studio", "/opt/android-studio/bin/studio.sh"],
      appNameMatchers: [/android studio/i]
    },
    {
      id: "sublime",
      name: "Sublime Text",
      shortName: "Sublime",
      category: "code_editor",
      badge: "Fast Editor",
      description: "Open project folder in Sublime Text.",
      cliCommands: ["subl", "sublime_text"],
      winPaths: [
        "%ProgramFiles%\\Sublime Text\\subl.exe",
        "%ProgramFiles%\\Sublime Text\\sublime_text.exe",
        "%ProgramFiles%\\Sublime Text 3\\subl.exe"
      ],
      macApps: ["/Applications/Sublime Text.app"],
      linuxPaths: ["/usr/bin/subl", "/opt/sublime_text/sublime_text"],
      appNameMatchers: [/sublime text/i]
    },
    {
      id: "notepadpp",
      name: "Notepad++",
      shortName: "Notepad++",
      category: "code_editor",
      badge: "Lightweight",
      description: "Open project files in Notepad++.",
      cliCommands: ["notepad++"],
      winPaths: ["%ProgramFiles%\\Notepad++\\notepad++.exe", "%ProgramFiles(x86)%\\Notepad++\\notepad++.exe"],
      macApps: [],
      linuxPaths: [],
      appNameMatchers: [/notepad\+\+/i]
    },
    {
      id: "zed",
      name: "Zed Editor",
      shortName: "Zed",
      category: "code_editor",
      badge: "Ultra-Fast",
      description: "Open project folder in Zed code editor.",
      cliCommands: ["zed"],
      winPaths: ["%LOCALAPPDATA%\\Programs\\Zed\\Zed.exe"],
      macApps: ["/Applications/Zed.app", "~/Applications/Zed.app"],
      linuxPaths: ["/usr/bin/zed", "/usr/local/bin/zed"],
      appNameMatchers: [/^zed\b/i]
    },
    {
      id: "neovim",
      name: "Neovim",
      shortName: "Neovim",
      category: "terminal_editor",
      badge: "Terminal Editor",
      description: "Open project in Neovim.",
      cliCommands: ["nvim"],
      winPaths: [],
      macApps: [],
      linuxPaths: ["/usr/bin/nvim", "/usr/local/bin/nvim"],
      appNameMatchers: [/^neovim\b/i]
    }
  ];
}
function findExecutableOnPath(cmd) {
  const pathEnv = process.env.PATH || "";
  const dirs = pathEnv.split(import_node_path5.default.delimiter).filter(Boolean);
  const exts = process.platform === "win32" ? (process.env.PATHEXT || ".EXE;.CMD;.BAT").split(";").filter(Boolean) : [""];
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = import_node_path5.default.join(dir, process.platform === "win32" ? `${cmd}${ext}` : cmd);
      try {
        if (import_node_fs5.default.existsSync(candidate) && import_node_fs5.default.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch {
      }
    }
  }
  return null;
}
function expandHome(raw) {
  if (raw.startsWith("~/")) {
    return import_node_path5.default.join(import_node_os3.default.homedir(), raw.slice(2));
  }
  return raw;
}
function probeRuntimeVersion(cmd, args, label) {
  const bin = findExecutableOnPath(cmd);
  if (!bin) return null;
  try {
    const out = (0, import_node_child_process4.execFileSync)(bin, args, {
      encoding: "utf8",
      timeout: 1500,
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    const firstLine = out.split(/\r?\n/)[0]?.trim() || "Installed";
    return { name: label, version: firstLine.slice(0, 48) };
  } catch {
    return { name: label, version: "Installed" };
  }
}
function detectInstalledBrowsers(installedAppNames) {
  const found = /* @__PURE__ */ new Set();
  const checks = [
    {
      name: "Google Chrome",
      cmds: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"],
      winPaths: [
        "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe",
        "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe",
        "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe"
      ],
      macApps: ["/Applications/Google Chrome.app"],
      pattern: /google chrome|chromium/i
    },
    {
      name: "Microsoft Edge",
      cmds: ["microsoft-edge", "microsoft-edge-stable"],
      winPaths: [
        "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe",
        "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"
      ],
      macApps: ["/Applications/Microsoft Edge.app"],
      pattern: /microsoft edge/i
    },
    {
      name: "Brave Browser",
      cmds: ["brave-browser", "brave"],
      winPaths: [
        "%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
        "%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"
      ],
      macApps: ["/Applications/Brave Browser.app"],
      pattern: /\bbrave\b/i
    },
    {
      name: "Mozilla Firefox",
      cmds: ["firefox"],
      winPaths: [
        "%ProgramFiles%\\Mozilla Firefox\\firefox.exe",
        "%ProgramFiles(x86)%\\Mozilla Firefox\\firefox.exe"
      ],
      macApps: ["/Applications/Firefox.app"],
      pattern: /firefox/i
    },
    {
      name: "Safari",
      cmds: [],
      winPaths: [],
      macApps: ["/Applications/Safari.app"],
      pattern: /\bsafari\b/i
    }
  ];
  for (const b of checks) {
    if (installedAppNames.some((n) => b.pattern.test(n))) {
      found.add(b.name);
      continue;
    }
    if (process.platform === "win32") {
      if (b.winPaths.some((p) => import_node_fs5.default.existsSync(expandWindowsEnvVars(p)))) {
        found.add(b.name);
        continue;
      }
    } else if (process.platform === "darwin") {
      if (b.macApps.some((p) => import_node_fs5.default.existsSync(expandHome(p)))) {
        found.add(b.name);
        continue;
      }
    }
    if (b.cmds.some((c) => Boolean(findExecutableOnPath(c)))) {
      found.add(b.name);
    }
  }
  return Array.from(found);
}
function getOsLabel() {
  if (process.platform === "win32") return "Windows";
  if (process.platform === "darwin") return "macOS";
  if (process.platform === "linux") return "Linux";
  return process.platform;
}
function toPublicEditor(editor) {
  return {
    id: editor.id,
    name: editor.name,
    shortName: editor.shortName,
    category: editor.category,
    badge: editor.badge,
    description: editor.description,
    source: editor.source,
    recommended: editor.recommended
  };
}
function analyzeDevEnvironment(forceRefresh = false) {
  if (!forceRefresh && cachedReport && Date.now() - cachedAt < CACHE_TTL_MS2) {
    return cachedReport;
  }
  const nextInternalMap = /* @__PURE__ */ new Map();
  nextInternalMap.set(BUILTIN_STUDIO_EDITOR.id, BUILTIN_STUDIO_EDITOR);
  const installedApps = discoverInstalledSystemApps(forceRefresh).apps;
  const installedAppNames = installedApps.map((a) => a.name);
  const catalog = buildEditorCatalog();
  for (const def of catalog) {
    let detected = null;
    if (process.platform === "win32") {
      for (const rawPath of def.winPaths) {
        const expanded = expandWindowsEnvVars(rawPath);
        if (expanded && !expanded.includes("%") && import_node_fs5.default.existsSync(expanded)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: "known_location",
            launchKind: "binary",
            executablePath: expanded,
            extraArgs: def.extraArgs
          };
          break;
        }
      }
    } else if (process.platform === "darwin") {
      for (const rawApp of def.macApps) {
        const expanded = expandHome(rawApp);
        if (import_node_fs5.default.existsSync(expanded)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: "known_location",
            launchKind: "macos_app",
            executablePath: expanded,
            extraArgs: def.extraArgs
          };
          break;
        }
      }
    } else {
      for (const p of def.linuxPaths) {
        if (import_node_fs5.default.existsSync(p)) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: "known_location",
            launchKind: "binary",
            executablePath: p,
            extraArgs: def.extraArgs
          };
          break;
        }
      }
    }
    if (!detected) {
      for (const cli of def.cliCommands) {
        const bin = findExecutableOnPath(cli);
        if (bin) {
          detected = {
            id: def.id,
            name: def.name,
            shortName: def.shortName,
            category: def.category,
            badge: def.badge,
            description: def.description,
            source: "path",
            launchKind: "binary",
            executablePath: bin,
            extraArgs: def.extraArgs
          };
          break;
        }
      }
    }
    if (!detected && def.appNameMatchers.length > 0) {
      const matchedApp = installedApps.find((a) => def.appNameMatchers.some((re) => re.test(a.name)));
      const internalApp = matchedApp ? findDiscoveredAppById(matchedApp.id) : void 0;
      if (internalApp) {
        detected = {
          id: def.id,
          name: def.name,
          shortName: def.shortName,
          category: def.category,
          badge: def.badge,
          description: def.description,
          source: "installed_app",
          launchKind: internalApp.launchKind === "macos_app" ? "macos_app" : internalApp.launchKind === "windows_shortcut" ? "windows_shortcut" : "binary",
          executablePath: internalApp.launchTarget,
          extraArgs: def.extraArgs
        };
      }
    }
    if (detected) {
      nextInternalMap.set(detected.id, detected);
    }
  }
  const runtimes = [
    { name: "Node.js", version: process.version }
  ];
  const gitRt = probeRuntimeVersion("git", ["--version"], "Git");
  if (gitRt) runtimes.push(gitRt);
  const pyRt = probeRuntimeVersion("python3", ["--version"], "Python") ?? probeRuntimeVersion("python", ["--version"], "Python");
  if (pyRt) runtimes.push(pyRt);
  const browsers = detectInstalledBrowsers(installedAppNames);
  const editors = Array.from(nextInternalMap.values()).map(toPublicEditor);
  internalEditorsById = nextInternalMap;
  cachedReport = {
    platform: process.platform,
    osLabel: getOsLabel(),
    hostname: import_node_os3.default.hostname(),
    arch: import_node_os3.default.arch(),
    totalRamGb: Math.round(import_node_os3.default.totalmem() / 1024 ** 3 * 10) / 10,
    cpuCores: import_node_os3.default.cpus().length,
    runtimes,
    browsers,
    editors,
    scannedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  cachedAt = Date.now();
  return cachedReport;
}
function getInternalEditorById(editorId) {
  if (internalEditorsById.size === 0) {
    analyzeDevEnvironment(false);
  }
  return internalEditorsById.get(editorId);
}
async function openProjectInDetectedEditor(projectName, editorId) {
  const cleanEditorId = editorId.trim();
  const resolvedProject = resolveProjectDir(projectName);
  if (!resolvedProject.ok) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      message: resolvedProject.error
    };
  }
  if (!import_node_fs5.default.existsSync(resolvedProject.absDir)) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      projectName: resolvedProject.projectName,
      message: `Project "${resolvedProject.projectName}" workspace \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u093E\u0964`
    };
  }
  if (cleanEditorId === BUILTIN_STUDIO_EDITOR.id) {
    return {
      ok: true,
      mode: "builtin",
      editorId: BUILTIN_STUDIO_EDITOR.id,
      editorName: BUILTIN_STUDIO_EDITOR.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `Project "${resolvedProject.projectName}" VSmart AI Code Studio \u092E\u0947\u0902 \u0916\u0941\u0932 \u0930\u0939\u093E \u0939\u0948\u0964`
    };
  }
  const editor = getInternalEditorById(cleanEditorId);
  if (!editor) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      projectName: resolvedProject.projectName,
      message: `Editor "${cleanEditorId}" \u0907\u0938 \u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0930 detected \u0928\u0939\u0940\u0902 \u0939\u0948\u0964`
    };
  }
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY && editor.category !== "terminal_editor") {
    return {
      ok: false,
      mode: "error",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `${editor.name} \u0915\u094B GUI desktop (Windows/macOS .exe app) \u091A\u093E\u0939\u093F\u090F\u0964 Web mode \u092E\u0947\u0902 VSmart AI Code Studio \u092F\u093E Browser Preview \u0907\u0938\u094D\u0924\u0947\u092E\u093E\u0932 \u0915\u0930\u0947\u0902\u0964`
    };
  }
  try {
    if (editor.launchKind === "macos_app") {
      const child = (0, import_node_child_process4.spawn)("open", ["-a", editor.executablePath, resolvedProject.absDir], {
        detached: true,
        stdio: "ignore"
      });
      child.unref();
    } else if (process.platform === "win32" && /\.(cmd|bat)$/i.test(editor.executablePath)) {
      const child = (0, import_node_child_process4.spawn)(
        "cmd.exe",
        ["/c", editor.executablePath, ...editor.extraArgs ?? [], resolvedProject.absDir],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true
        }
      );
      child.unref();
    } else {
      const child = (0, import_node_child_process4.spawn)(
        editor.executablePath,
        [...editor.extraArgs ?? [], resolvedProject.absDir],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: false
        }
      );
      child.unref();
    }
    return {
      ok: true,
      mode: "external",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      projectRelDir: resolvedProject.relDir,
      message: `\u091C\u0940 \u092C\u0949\u0938, "${resolvedProject.projectName}" \u092A\u094D\u0930\u094B\u091C\u0947\u0915\u094D\u091F \u0915\u094B ${editor.name} \u092E\u0947\u0902 \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`
    };
  } catch (err) {
    return {
      ok: false,
      mode: "error",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolvedProject.projectName,
      message: `${editor.name} launch \u0928\u0939\u0940\u0902 \u0939\u094B \u0938\u0915\u093E: ${err instanceof Error ? err.message : "Unknown error"}`
    };
  }
}
async function openFileInDetectedEditor(projectName, relativeFilePath, editorId) {
  const cleanEditorId = editorId.trim() || BUILTIN_STUDIO_EDITOR.id;
  const resolved = resolveProjectFilePath(projectName, relativeFilePath);
  if (!resolved.ok) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      message: resolved.error
    };
  }
  if (!import_node_fs5.default.existsSync(resolved.absPath)) {
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `File "${resolved.relInProject}" project "${resolved.projectName}" \u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u0940\u0964`
    };
  }
  let contentPreview;
  let lineCount;
  try {
    const stat = import_node_fs5.default.statSync(resolved.absPath);
    if (stat.isFile() && stat.size <= 15e4) {
      const raw = import_node_fs5.default.readFileSync(resolved.absPath, "utf8");
      contentPreview = raw.slice(0, 12e3);
      lineCount = raw.split(/\r?\n/).length;
    }
  } catch {
  }
  if (cleanEditorId === BUILTIN_STUDIO_EDITOR.id) {
    return {
      ok: true,
      mode: "builtin",
      editorId: BUILTIN_STUDIO_EDITOR.id,
      editorName: BUILTIN_STUDIO_EDITOR.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `File "${resolved.relInProject}" VSmart AI Code Studio \u092E\u0947\u0902 \u0916\u0941\u0932 \u0930\u0939\u0940 \u0939\u0948\u0964`
    };
  }
  const isHeadlessLinux2 = process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  const editor = getInternalEditorById(cleanEditorId);
  if (!editor) {
    if (isHeadlessLinux2 && /^(vscode|vscode_insiders|cursor|windsurf|antigravity|trae|vscodium|android_studio|sublime|pycharm|intellij|webstorm)$/i.test(cleanEditorId)) {
      return {
        ok: false,
        mode: "error",
        editorId: cleanEditorId,
        editorName: cleanEditorId === "vscode" ? "VS Code" : cleanEditorId,
        projectName: resolved.projectName,
        projectRelDir: `Projects/${resolved.projectName}`,
        filePath: resolved.relInProject,
        contentPreview,
        lineCount,
        message: `${cleanEditorId === "vscode" ? "VS Code" : cleanEditorId} \u0906\u092A\u0915\u0947 PC \u092A\u0930 desktop window \u092E\u0947\u0902 \u0915\u0947\u0935\u0932 VSmart Electron Desktop app \u0938\u0947 \u0916\u0941\u0932\u0947\u0917\u093E\u0964 Web mode \u092E\u0947\u0902 \u092E\u0948\u0902 \u0916\u0941\u0926 \u0915\u093E built-in editor \u091C\u092C\u0930\u0926\u0938\u094D\u0924\u0940 \u0928\u0939\u0940\u0902 \u0916\u094B\u0932\u0942\u0901\u0917\u093E\u0964`
      };
    }
    return {
      ok: false,
      mode: "error",
      editorId: cleanEditorId,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `Editor "${cleanEditorId}" \u0907\u0938 \u0938\u093F\u0938\u094D\u091F\u092E \u092A\u0930 detected \u0928\u0939\u0940\u0902 \u0939\u0948\u0964`
    };
  }
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY && editor.category !== "terminal_editor") {
    return {
      ok: false,
      mode: "error",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `${editor.name} \u0906\u092A\u0915\u0947 PC \u092A\u0930 desktop window \u092E\u0947\u0902 \u0915\u0947\u0935\u0932 VSmart Electron Desktop app \u0938\u0947 \u0916\u0941\u0932\u0947\u0917\u093E\u0964 Web mode \u092E\u0947\u0902 \u092E\u0948\u0902 \u0916\u0941\u0926 \u0915\u093E built-in editor \u091C\u092C\u0930\u0926\u0938\u094D\u0924\u0940 \u0928\u0939\u0940\u0902 \u0916\u094B\u0932\u0942\u0901\u0917\u093E\u0964`
    };
  }
  const supportsGoto = /^(vscode|vscode_insiders|cursor|windsurf|antigravity|trae|vscodium)$/i.test(
    editor.id
  );
  const targetArgs = supportsGoto ? ["--goto", resolved.absPath] : [resolved.absPath];
  try {
    if (editor.launchKind === "macos_app") {
      const child = (0, import_node_child_process4.spawn)("open", ["-a", editor.executablePath, resolved.absPath], {
        detached: true,
        stdio: "ignore"
      });
      child.unref();
    } else if (process.platform === "win32" && /\.(cmd|bat)$/i.test(editor.executablePath)) {
      const child = (0, import_node_child_process4.spawn)(
        "cmd.exe",
        ["/c", editor.executablePath, ...editor.extraArgs ?? [], ...targetArgs],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true
        }
      );
      child.unref();
    } else {
      const child = (0, import_node_child_process4.spawn)(
        editor.executablePath,
        [...editor.extraArgs ?? [], ...targetArgs],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: false
        }
      );
      child.unref();
    }
    return {
      ok: true,
      mode: "external",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      projectRelDir: `Projects/${resolved.projectName}`,
      filePath: resolved.relInProject,
      contentPreview,
      lineCount,
      message: `"${resolved.relInProject}" \u0915\u094B ${editor.name} \u092E\u0947\u0902 \u0932\u093E\u0907\u0935 \u0916\u094B\u0932 \u0926\u093F\u092F\u093E \u0939\u0948\u0964`
    };
  } catch (err) {
    return {
      ok: false,
      mode: "error",
      editorId: editor.id,
      editorName: editor.name,
      projectName: resolved.projectName,
      filePath: resolved.relInProject,
      message: `${editor.name} \u092E\u0947\u0902 file \u0916\u094B\u0932\u0928\u0947 \u092E\u0947\u0902 error: ${err instanceof Error ? err.message : "Unknown error"}`
    };
  }
}

// server/services/systemFsService.ts
var import_node_child_process5 = require("node:child_process");
var import_node_fs6 = __toESM(require("node:fs"), 1);
var import_node_os4 = __toESM(require("node:os"), 1);
var import_node_path6 = __toESM(require("node:path"), 1);
var SENSITIVE_NAME_RE = /^(?:\.env(?:\..+)?|\.ssh|\.gnupg|\.aws|id_rsa|id_ed25519|authorized_keys|known_hosts|cookies|login data|web data|key4\.db|cert9\.db)$/i;
var FOLDER_ALIASES = {
  desktop: "Desktop",
  documents: "Documents",
  docs: "Documents",
  downloads: "Downloads",
  pictures: "Pictures",
  photos: "Pictures",
  music: "Music",
  videos: "Videos",
  home: "",
  workspace: "__WORKSPACE__",
  projects: "__PROJECTS__"
};
function isHeadlessLinux() {
  return process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
}
function getSafeUserRoots() {
  const homeDir = import_node_path6.default.resolve(import_node_os4.default.homedir());
  const workspaceDir = import_node_path6.default.resolve(WORKSPACE_ROOT);
  const projectsDir = import_node_path6.default.resolve(workspaceDir, "Projects");
  const protectedRoots = /* @__PURE__ */ new Set([
    homeDir,
    workspaceDir,
    projectsDir,
    import_node_path6.default.resolve(homeDir, "Desktop"),
    import_node_path6.default.resolve(homeDir, "Documents"),
    import_node_path6.default.resolve(homeDir, "Downloads"),
    import_node_path6.default.resolve(homeDir, "Pictures"),
    import_node_path6.default.resolve(homeDir, "Music"),
    import_node_path6.default.resolve(homeDir, "Videos"),
    import_node_path6.default.parse(homeDir).root
  ]);
  return { homeDir, workspaceDir, projectsDir, protectedRoots };
}
function isStrictlyInside(candidate, parent) {
  const resolvedCandidate = import_node_path6.default.resolve(candidate);
  const resolvedParent = import_node_path6.default.resolve(parent);
  if (resolvedCandidate === resolvedParent) return true;
  const sep = resolvedParent.endsWith(import_node_path6.default.sep) ? "" : import_node_path6.default.sep;
  return resolvedCandidate.startsWith(resolvedParent + sep);
}
function containsSensitiveSegment(absPath) {
  const segments = absPath.split(/[\\/]+/).filter(Boolean);
  return segments.some((seg) => SENSITIVE_NAME_RE.test(seg));
}
function resolveRealUserPath(rawPath) {
  const input = String(rawPath ?? "").trim();
  if (!input) {
    return { ok: false, error: "Path is required." };
  }
  if (input.includes("\0")) {
    return { ok: false, error: "Invalid null byte in path." };
  }
  const { homeDir, workspaceDir, projectsDir, protectedRoots } = getSafeUserRoots();
  const normalizedSlashes = input.replace(/\\/g, "/");
  const rawSegments = normalizedSlashes.split("/").filter(Boolean);
  if (rawSegments.some((s) => s === "..")) {
    return { ok: false, error: 'Security policy blocked path traversal ("..").' };
  }
  let candidate;
  if (normalizedSlashes.startsWith("~/") || normalizedSlashes === "~") {
    const rest = normalizedSlashes === "~" ? "" : normalizedSlashes.slice(2);
    candidate = import_node_path6.default.resolve(homeDir, rest);
  } else if (import_node_path6.default.isAbsolute(input)) {
    candidate = import_node_path6.default.resolve(input);
  } else {
    const firstLower = rawSegments[0]?.toLowerCase() ?? "";
    const mapped = FOLDER_ALIASES[firstLower];
    const rest = rawSegments.slice(1).join(import_node_path6.default.sep);
    if (mapped === "__WORKSPACE__") {
      candidate = rest ? import_node_path6.default.resolve(workspaceDir, rest) : workspaceDir;
    } else if (mapped === "__PROJECTS__") {
      candidate = rest ? import_node_path6.default.resolve(projectsDir, rest) : projectsDir;
    } else if (typeof mapped === "string") {
      const base = mapped ? import_node_path6.default.join(homeDir, mapped) : homeDir;
      candidate = rest ? import_node_path6.default.resolve(base, rest) : base;
    } else {
      const wsCandidate = import_node_path6.default.resolve(workspaceDir, input);
      candidate = import_node_fs6.default.existsSync(wsCandidate) ? wsCandidate : import_node_path6.default.resolve(homeDir, input);
    }
  }
  const insideHome = isStrictlyInside(candidate, homeDir);
  const insideWorkspace = isStrictlyInside(candidate, workspaceDir);
  if (!insideHome && !insideWorkspace) {
    return {
      ok: false,
      error: `Security policy restricted path "${input}": only user folders (Home, Desktop, Documents, Downloads, Projects) and VSmart workspace are allowed.`
    };
  }
  if (containsSensitiveSegment(candidate)) {
    return {
      ok: false,
      error: `Security policy blocked sensitive credential/system file "${input}".`
    };
  }
  const isProtectedRoot = protectedRoots.has(import_node_path6.default.resolve(candidate));
  const displayPath = insideWorkspace ? import_node_path6.default.relative(workspaceDir, candidate).replace(/\\/g, "/") || "Workspace" : `~/${import_node_path6.default.relative(homeDir, candidate).replace(/\\/g, "/")}`.replace(/\/$/, "") || "~";
  return { ok: true, absPath: candidate, displayPath, isProtectedRoot };
}
function revealInSystemFileManager(rawPath) {
  const resolved = resolveRealUserPath(rawPath);
  if (!resolved.ok) {
    return { ok: false, message: resolved.error };
  }
  if (!import_node_fs6.default.existsSync(resolved.absPath)) {
    return { ok: false, message: `"${resolved.displayPath}" was not found.`, displayPath: resolved.displayPath };
  }
  if (isHeadlessLinux()) {
    return {
      ok: false,
      desktopBridgeRequired: true,
      displayPath: resolved.displayPath,
      message: `Explorer/Finder window "${resolved.displayPath}" ke liye VSmart Electron Desktop app chahiye.`
    };
  }
  try {
    const isFile = import_node_fs6.default.statSync(resolved.absPath).isFile();
    if (process.platform === "win32") {
      const args = isFile ? [`/select,${resolved.absPath}`] : [resolved.absPath];
      const child = (0, import_node_child_process5.spawn)("explorer.exe", args, { detached: true, stdio: "ignore" });
      child.unref();
    } else if (process.platform === "darwin") {
      const args = isFile ? ["-R", resolved.absPath] : [resolved.absPath];
      const child = (0, import_node_child_process5.spawn)("open", args, { detached: true, stdio: "ignore" });
      child.unref();
    } else {
      const targetDir = isFile ? import_node_path6.default.dirname(resolved.absPath) : resolved.absPath;
      const child = (0, import_node_child_process5.spawn)("xdg-open", [targetDir], { detached: true, stdio: "ignore" });
      child.unref();
    }
    return {
      ok: true,
      displayPath: resolved.displayPath,
      message: `File Manager mein "${resolved.displayPath}" khol diya hai.`
    };
  } catch (err) {
    return {
      ok: false,
      displayPath: resolved.displayPath,
      message: `File Manager kholne mein error: ${err instanceof Error ? err.message : "Unknown error"}`
    };
  }
}

// electron/ipcHandlers.ts
var import_node_child_process6 = require("node:child_process");
var import_node_fs7 = __toESM(require("node:fs"), 1);
var import_node_os5 = __toESM(require("node:os"), 1);
var import_node_path7 = __toESM(require("node:path"), 1);
var import_node_util4 = require("node:util");
var execFileAsync4 = (0, import_node_util4.promisify)(import_node_child_process6.execFile);
var ALLOWLISTED_APPS = {
  chrome: {
    win32: "chrome",
    win32Process: "chrome.exe",
    win32Paths: () => [
      import_node_path7.default.join(process.env.PROGRAMFILES || "C:\\Program Files", "Google", "Chrome", "Application", "chrome.exe"),
      import_node_path7.default.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Google", "Chrome", "Application", "chrome.exe"),
      import_node_path7.default.join(process.env.LOCALAPPDATA || "", "Google", "Chrome", "Application", "chrome.exe")
    ],
    darwin: "Google Chrome",
    linux: "google-chrome"
  },
  vscode: {
    win32: "code",
    win32Process: "Code.exe",
    win32Paths: () => [
      import_node_path7.default.join(process.env.LOCALAPPDATA || "", "Programs", "Microsoft VS Code", "Code.exe"),
      import_node_path7.default.join(process.env.PROGRAMFILES || "C:\\Program Files", "Microsoft VS Code", "Code.exe"),
      import_node_path7.default.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Microsoft VS Code", "Code.exe")
    ],
    darwin: "Visual Studio Code",
    linux: "code"
  },
  notepad: { win32: "notepad", win32Process: "notepad.exe", darwin: "TextEdit", linux: "gedit" },
  calculator: { win32: "calc", win32Process: "CalculatorApp.exe", darwin: "Calculator", linux: "gnome-calculator" },
  explorer: { win32: "explorer", darwin: "Finder", linux: "xdg-open" },
  paint: { win32: "mspaint", win32Process: "mspaint.exe", darwin: "Preview", linux: "gimp" },
  cmd: { win32: "cmd", darwin: "Terminal", linux: "x-terminal-emulator" },
  powershell: { win32: "powershell", darwin: "Terminal", linux: "bash" },
  taskmgr: { win32: "taskmgr", win32Process: "Taskmgr.exe", darwin: "Activity Monitor", linux: "gnome-system-monitor" },
  settings: { win32: "ms-settings:", darwin: "System Settings", linux: "gnome-control-center" }
};
var APP_KEY_ALIASES = {
  chrome: "chrome",
  "google chrome": "chrome",
  vscode: "vscode",
  "vs code": "vscode",
  "visual studio code": "vscode",
  code: "vscode",
  notepad: "notepad",
  calculator: "calculator",
  calc: "calculator",
  explorer: "explorer",
  "file explorer": "explorer",
  "this pc": "explorer",
  paint: "paint",
  mspaint: "paint",
  "ms paint": "paint",
  cmd: "cmd",
  "command prompt": "cmd",
  powershell: "powershell",
  "task manager": "taskmgr",
  taskmgr: "taskmgr",
  settings: "settings",
  "windows settings": "settings"
};
function resolveAppKey(raw) {
  const clean = (raw ?? "").toLowerCase().trim();
  return APP_KEY_ALIASES[clean] ?? (ALLOWLISTED_APPS[clean] ? clean : null);
}
async function handleAllowlistedDesktopAction(payload) {
  const platform = import_node_os5.default.platform();
  if (payload.action === "open_app") {
    const key = resolveAppKey(payload.target);
    const mapped = key ? ALLOWLISTED_APPS[key] : void 0;
    if (!key || !mapped) {
      return {
        ok: false,
        summary: `Application "${payload.target}" is not in the allowlisted desktop apps (${Object.keys(ALLOWLISTED_APPS).join(", ")}).`
      };
    }
    if (platform === "win32") {
      const explicitExe = mapped.win32Paths?.().find((p) => p && import_node_fs7.default.existsSync(p));
      if (explicitExe) {
        await execFileAsync4("cmd.exe", ["/c", "start", "", explicitExe], {
          timeout: 5e3,
          windowsHide: true
        });
      } else {
        await execFileAsync4("cmd.exe", ["/c", "start", "", mapped.win32], {
          timeout: 5e3,
          windowsHide: true
        });
      }
    } else if (platform === "darwin") {
      await execFileAsync4("open", ["-a", mapped.darwin], { timeout: 5e3 });
    } else {
      await execFileAsync4(mapped.linux, [], { timeout: 5e3 });
    }
    return { ok: true, summary: `Opened ${key} on ${platform}.` };
  }
  if (payload.action === "close_app") {
    const key = resolveAppKey(payload.target);
    const mapped = key ? ALLOWLISTED_APPS[key] : void 0;
    if (!key || !mapped?.win32Process) {
      return {
        ok: false,
        summary: `Cannot safely close "${payload.target}" automatically on ${platform}.`
      };
    }
    if (platform === "win32") {
      try {
        await execFileAsync4("taskkill", ["/IM", mapped.win32Process, "/F"], {
          timeout: 5e3,
          windowsHide: true
        });
        return { ok: true, summary: `Closed ${key}.` };
      } catch {
        return { ok: false, summary: `${key} is not currently running or could not be closed.` };
      }
    }
    return { ok: false, summary: `Close app is not implemented on ${platform}.` };
  }
  if (payload.action === "lock_screen") {
    if (platform === "win32") {
      await execFileAsync4("rundll32.exe", ["user32.dll,LockWorkStation"]);
    } else if (platform === "darwin") {
      await execFileAsync4("pmset", ["displaysleepnow"]);
    } else {
      await execFileAsync4("loginctl", ["lock-session"]);
    }
    return { ok: true, summary: "Locked workstation screen." };
  }
  if (payload.action === "control_volume") {
    const level = Math.max(0, Math.min(100, Math.round(payload.value ?? 50)));
    if (platform === "darwin") {
      await execFileAsync4("osascript", ["-e", `set volume output volume ${level}`]);
      return { ok: true, summary: `Set system volume to ${level}%.` };
    }
    if (platform === "linux") {
      await execFileAsync4("amixer", ["sset", "Master", `${level}%`]);
      return { ok: true, summary: `Set system volume to ${level}%.` };
    }
    return { ok: false, summary: "Volume control on Windows requires nircmd or PowerShell audio module." };
  }
  return { ok: false, summary: `Action "${payload.action}" is not supported on ${platform}.` };
}

// electron/trayManager.ts
var import_node_zlib = require("node:zlib");
function createTrayIconPngBuffer(size = 32) {
  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const outerR = width * 0.44;
  const innerR = width * 0.22;
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const px = rowStart + 1 + x * 4;
      if (dist <= innerR) {
        raw[px] = 56;
        raw[px + 1] = 189;
        raw[px + 2] = 248;
        raw[px + 3] = 255;
      } else if (dist <= outerR && dist >= outerR - 2.6) {
        raw[px] = 14;
        raw[px + 1] = 165;
        raw[px + 2] = 233;
        raw[px + 3] = 255;
      } else if (dist < outerR) {
        raw[px] = 11;
        raw[px + 1] = 16;
        raw[px + 2] = 27;
        raw[px + 3] = 240;
      } else {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const compressed = (0, import_node_zlib.deflateSync)(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = crc32(Buffer.concat([typeBuf, data]));
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function crc32(buf) {
  let c = 4294967295;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c >>> 1 ^ (c & 1 ? 3988292384 : 0);
    }
  }
  return c ^ 4294967295;
}
function shouldHideToTrayOnClose(params) {
  return !params.isQuitting && params.minimizeToTray;
}
function buildTrayMenuTemplate(handlers) {
  return [
    {
      id: "status",
      label: "VSmart AI \u2014 Active in Background",
      type: "normal",
      enabled: false
    },
    { type: "separator" },
    {
      id: "show",
      label: "Show",
      type: "normal",
      click: handlers.onShow
    },
    {
      id: "minimize",
      label: "Minimize to Tray",
      type: "normal",
      click: handlers.onMinimizeToTray
    },
    { type: "separator" },
    {
      id: "quit",
      label: "Quit",
      type: "normal",
      click: handlers.onQuit
    }
  ];
}

// electron/visualAutomator.ts
var import_node_child_process7 = require("node:child_process");
var import_node_os6 = __toESM(require("node:os"), 1);
var MAX_VISUAL_TYPE_CHARS = 400;
function escapeSendKeysLiteral(input) {
  return input.replace(/([+^%~(){}[\]])/g, "{$1}");
}
function runPowerShell(script, envOverrides, timeoutMs = 15e3) {
  return new Promise((resolve) => {
    const child = (0, import_node_child_process7.spawn)(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      {
        env: { ...process.env, ...envOverrides },
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      }
    );
    let stderr = "";
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
      }
      resolve({ ok: false, summary: "Timed out while executing visible desktop typing." });
    }, timeoutMs);
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ ok: false, summary: `PowerShell launch error: ${err.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ ok: true, summary: "Typed text visibly in the active window." });
      } else {
        resolve({ ok: false, summary: stderr.trim() || `Desktop typing exited with code ${code}.` });
      }
    });
  });
}
async function typeTextVisiblyOnDesktop(opts) {
  const rawText = String(opts.text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!rawText) {
    return { ok: false, summary: "No text provided to type." };
  }
  if (rawText.length > MAX_VISUAL_TYPE_CHARS) {
    return {
      ok: false,
      summary: `Visible keystroke typing is limited to ${MAX_VISUAL_TYPE_CHARS} characters for safety.`
    };
  }
  if (import_node_os6.default.platform() !== "win32") {
    return {
      ok: false,
      summary: `Live desktop keystroke typing is currently supported on Windows desktop builds (detected ${import_node_os6.default.platform()}).`
    };
  }
  const delayMs = Math.min(80, Math.max(12, Math.round(opts.delayMs ?? 28)));
  const escaped = escapeSendKeysLiteral(rawText);
  const windowHint = (opts.windowTitleHint ?? "").trim().slice(0, 80);
  const psScript = `
Add-Type -AssemblyName System.Windows.Forms
$wshell = New-Object -ComObject WScript.Shell
$hint = $env:VSMART_TYPE_WINDOW_HINT
if ($hint -and $hint.Length -gt 0) {
  $focused = $false
  for ($attempt = 0; $attempt -lt 8; $attempt++) {
    if ($wshell.AppActivate($hint)) {
      $focused = $true
      break
    }
    Start-Sleep -Milliseconds 250
  }
  if (-not $focused -and $hint -match '(?i)^notepad$') {
    Start-Process -FilePath 'notepad.exe'
    for ($attempt = 0; $attempt -lt 12; $attempt++) {
      Start-Sleep -Milliseconds 250
      if ($wshell.AppActivate('Notepad')) {
        $focused = $true
        break
      }
    }
  }
  if (-not $focused) {
    Write-Error "Could not focus window matching '$hint'. Cancelled typing to avoid writing into the wrong window."
    exit 2
  }
  Start-Sleep -Milliseconds 350
}
$text = $env:VSMART_TYPE_TEXT
$delay = [int]$env:VSMART_TYPE_DELAY_MS
# Chunk safely while preserving {special} SendKeys tokens intact
$i = 0
while ($i -lt $text.Length) {
  if ($text[$i] -eq '{') {
    $close = $text.IndexOf('}', $i)
    if ($close -gt $i) {
      $token = $text.Substring($i, $close - $i + 1)
      [System.Windows.Forms.SendKeys]::SendWait($token)
      $i = $close + 1
    } else {
      $i++
    }
  } elseif ($text[$i] -eq "\`n") {
    [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
    $i++
  } else {
    [System.Windows.Forms.SendKeys]::SendWait($text[$i].ToString())
    $i++
  }
  if ($delay -gt 0) {
    Start-Sleep -Milliseconds $delay
  }
}
if ($env:VSMART_TYPE_PRESS_ENTER -eq '1') {
  Start-Sleep -Milliseconds 120
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
}
`.trim();
  const res = await runPowerShell(
    psScript,
    {
      VSMART_TYPE_WINDOW_HINT: windowHint,
      VSMART_TYPE_TEXT: escaped,
      VSMART_TYPE_DELAY_MS: String(delayMs),
      VSMART_TYPE_PRESS_ENTER: opts.pressEnter ? "1" : "0"
    },
    Math.max(12e3, rawText.length * delayMs + 8e3)
  );
  return res.ok ? { ok: true, summary: `Typed "${rawText.slice(0, 60)}${rawText.length > 60 ? "..." : ""}" visibly on screen.` } : res;
}
async function focusDesktopWindow(windowTitleHint) {
  const hint = String(windowTitleHint ?? "").trim().slice(0, 80);
  if (!hint) return { ok: false, summary: "Window title hint is required." };
  if (import_node_os6.default.platform() !== "win32") {
    return { ok: false, summary: `Window focus automation is currently supported on Windows (detected ${import_node_os6.default.platform()}).` };
  }
  const psScript = `
$wshell = New-Object -ComObject WScript.Shell
$ok = $wshell.AppActivate($env:VSMART_FOCUS_HINT)
if (-not $ok) { exit 2 }
`.trim();
  const res = await runPowerShell(psScript, { VSMART_FOCUS_HINT: hint }, 5e3);
  return res.ok ? { ok: true, summary: `Focused "${hint}" window.` } : { ok: false, summary: `Could not focus window matching "${hint}".` };
}

// electron/main.ts
var mainWindow = null;
var tray = null;
var embeddedServer = null;
var localAppUrl = "http://127.0.0.1:3000";
var serverStartupError = null;
var isQuitting = false;
var minimizeToTray = false;
var isMiniBarMode = false;
var savedNormalBounds = null;
function loadEnvFileIntoProcess(filePath) {
  if (!import_node_fs8.default.existsSync(filePath)) return;
  try {
    const raw = import_node_fs8.default.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!/^[A-Z0-9_]+$/i.test(key)) continue;
      if (process.env[key] && process.env[key].trim().length > 0) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if (val.startsWith('"') && val.endsWith('"') || val.startsWith("'") && val.endsWith("'")) {
        val = val.slice(1, -1);
      }
      if (val.length > 0) {
        process.env[key] = val;
      }
    }
  } catch {
  }
}
function configurePackagedLicenseEnv() {
  const userDataDir = import_electron.app.getPath("userData");
  process.env.VSMART_USER_DATA_DIR = userDataDir;
  loadEnvFileIntoProcess(import_node_path8.default.join(userDataDir, ".env"));
  loadEnvFileIntoProcess(import_node_path8.default.join(import_node_path8.default.dirname(process.execPath), ".env"));
  loadEnvFileIntoProcess(import_node_path8.default.join(import_electron.app.getAppPath(), ".env"));
  if (import_electron.app.isPackaged) {
    process.env.VSMART_REQUIRE_LICENSE = process.env.VSMART_REQUIRE_LICENSE || "true";
    process.env.VSMART_LICENSE_SERVER_URL = process.env.VSMART_LICENSE_SERVER_URL || DEFAULT_VTECH_LICENSE_SERVER_URL;
    process.env.VSMART_LICENSE_PROVIDER = process.env.VSMART_LICENSE_PROVIDER || "vtech_wp";
    process.env.VSMART_BUY_URL = process.env.VSMART_BUY_URL || DEFAULT_VTECH_BUY_URL;
  }
}
async function postJsonWithElectronFallback(url, body) {
  const direct = await defaultJsonPostTransport(url, body);
  if (direct.data !== null) {
    return direct;
  }
  let parsed;
  try {
    parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return direct;
    }
  } catch {
    return direct;
  }
  let hiddenWin = null;
  try {
    hiddenWin = new import_electron.BrowserWindow({
      show: false,
      width: 320,
      height: 240,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true
      }
    });
    const bootstrapUrl = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}/`;
    await new Promise((resolve) => {
      let settled = false;
      let loadCount = 0;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const hardTimer = setTimeout(done, 5500);
      let settleTimer = null;
      hiddenWin.webContents.on("did-finish-load", () => {
        loadCount += 1;
        if (settleTimer) clearTimeout(settleTimer);
        settleTimer = setTimeout(() => {
          clearTimeout(hardTimer);
          done();
        }, loadCount >= 2 ? 350 : 1800);
      });
      hiddenWin.webContents.on("did-fail-load", () => {
        clearTimeout(hardTimer);
        if (settleTimer) clearTimeout(settleTimer);
        done();
      });
      void hiddenWin.loadURL(bootstrapUrl).catch(() => {
        clearTimeout(hardTimer);
        done();
      });
    });
    const safeUrlLiteral = JSON.stringify(parsed.toString());
    const safeBodyLiteral = JSON.stringify(JSON.stringify(body));
    const script = `
      (async () => {
        const res = await fetch(${safeUrlLiteral}, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: ${safeBodyLiteral}
        });
        const text = await res.text();
        return { ok: res.ok, status: res.status, text };
      })();
    `;
    const rawResult = await hiddenWin.webContents.executeJavaScript(script, true);
    try {
      const parsedJson = JSON.parse(rawResult.text);
      return {
        ok: rawResult.ok,
        status: rawResult.status,
        data: parsedJson
      };
    } catch {
      return {
        ok: false,
        status: rawResult.status || 502,
        data: null,
        blockedByHtmlChallenge: true,
        rawError: "VTechEasy server did not return JSON after browser challenge."
      };
    }
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: null,
      rawError: err instanceof Error ? err.message : "Electron license transport error"
    };
  } finally {
    if (hiddenWin && !hiddenWin.isDestroyed()) {
      hiddenWin.destroy();
    }
  }
}
async function startEmbeddedServerIfPackaged() {
  if (!import_electron.app.isPackaged || process.env.ELECTRON_START_URL) {
    if (process.env.ELECTRON_START_URL) {
      localAppUrl = process.env.ELECTRON_START_URL;
    }
    return;
  }
  try {
    const appPath = import_electron.app.getAppPath();
    const userDataDir = import_electron.app.getPath("userData");
    import_node_fs8.default.mkdirSync(userDataDir, { recursive: true });
    const distDir = import_node_path8.default.join(appPath, "dist");
    process.env.NODE_ENV = "production";
    process.env.VSMART_EMBEDDED_SERVER = "1";
    process.env.VSMART_USER_DATA_DIR = userDataDir;
    process.env.VSMART_DIST_DIR = distDir;
    process.env.VSMART_REQUIRE_LICENSE = process.env.VSMART_REQUIRE_LICENSE || "true";
    process.env.VSMART_LICENSE_SERVER_URL = process.env.VSMART_LICENSE_SERVER_URL || DEFAULT_VTECH_LICENSE_SERVER_URL;
    process.env.VSMART_LICENSE_PROVIDER = process.env.VSMART_LICENSE_PROVIDER || "vtech_wp";
    process.env.VSMART_BUY_URL = process.env.VSMART_BUY_URL || DEFAULT_VTECH_BUY_URL;
    const serverCjsPath = import_node_path8.default.join(__dirname, "server.cjs");
    if (!import_node_fs8.default.existsSync(serverCjsPath)) {
      throw new Error(`Bundled server module not found at ${serverCjsPath}`);
    }
    const runtimeRequire = (0, import_node_module.createRequire)(__filename);
    const serverMod = runtimeRequire(serverCjsPath);
    if (typeof serverMod?.startServer !== "function") {
      throw new Error("Bundled server module did not export startServer().");
    }
    const started = await serverMod.startServer({
      port: 3e3,
      host: "127.0.0.1",
      distDir,
      allowFallbackPort: true
    });
    embeddedServer = started.server;
    localAppUrl = started.url;
    serverStartupError = null;
  } catch (err) {
    serverStartupError = err instanceof Error ? `${err.message}
${err.stack ?? ""}`.trim() : String(err);
  }
}
function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
async function loadDiagnosticErrorScreen(win, detail) {
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>VSmart AI \u2014 Startup Diagnostic</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
    background:#04081B; color:#e2e8f0; font-family:system-ui,-apple-system,sans-serif; padding:24px; }
  .card { max-width:640px; width:100%; background:#0A132C; border:1px solid rgba(56,189,248,0.4);
    border-radius:16px; padding:24px; box-shadow:0 24px 60px rgba(0,0,0,0.6); }
  h1 { margin:0 0 8px; font-size:18px; color:#38bdf8; }
  p { margin:0 0 12px; font-size:13px; color:#cbd5e1; line-height:1.5; }
  pre { background:#020617; border:1px solid #1e293b; border-radius:10px; padding:12px;
    font-size:11px; color:#fda4af; white-space:pre-wrap; word-break:break-word; max-height:240px; overflow:auto; }
</style></head>
<body>
  <div class="card">
    <h1>VSmart AI Desktop could not start its local service</h1>
    <p>Please share the diagnostic message below with support:</p>
    <pre>${escapeHtml(detail)}</pre>
  </div>
</body></html>`;
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}
function showMainWindow() {
  if (!mainWindow) {
    void createWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  if (process.platform === "darwin") {
    import_electron.app.dock?.show();
  }
}
function hideMainWindowToTray() {
  if (!mainWindow) return;
  mainWindow.hide();
  if (process.platform === "darwin") {
    import_electron.app.dock?.hide();
  }
}
function setupSystemTray() {
  if (tray) return;
  const iconBuffer = createTrayIconPngBuffer(32);
  const icon = import_electron.nativeImage.createFromBuffer(iconBuffer).resize({ width: 16, height: 16 });
  tray = new import_electron.Tray(icon);
  tray.setToolTip("VSmart AI \u2014 Personal Voice Assistant");
  const menuTemplate = buildTrayMenuTemplate({
    onShow: showMainWindow,
    onMinimizeToTray: hideMainWindowToTray,
    onQuit: () => {
      isQuitting = true;
      tray?.destroy();
      tray = null;
      import_electron.app.quit();
    }
  });
  tray.setContextMenu(import_electron.Menu.buildFromTemplate(menuTemplate));
  tray.on("click", () => {
    if (!mainWindow) {
      showMainWindow();
      return;
    }
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      showMainWindow();
    }
  });
  tray.on("double-click", showMainWindow);
}
function destroySystemTray() {
  if (!tray) return;
  try {
    tray.destroy();
  } catch {
  }
  tray = null;
}
function closeEmbeddedServerCleanly() {
  if (!embeddedServer) return;
  try {
    const srv = embeddedServer;
    srv.closeAllConnections?.();
    srv.close();
  } catch {
  }
  embeddedServer = null;
}
async function createWindow() {
  mainWindow = new import_electron.BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 720,
    backgroundColor: "#04081B",
    title: "VSmart AI",
    autoHideMenuBar: true,
    webPreferences: {
      preload: import_node_path8.default.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      // Keep voice wake-word active only when window is open or explicitly minimized to tray
      backgroundThrottling: false
    }
  });
  mainWindow.removeMenu();
  mainWindow.setMenuBarVisibility(false);
  mainWindow.on("close", (event) => {
    if (shouldHideToTrayOnClose({ isQuitting, minimizeToTray })) {
      event.preventDefault();
      hideMainWindowToTray();
      return;
    }
    isQuitting = true;
    destroySystemTray();
    closeEmbeddedServerCleanly();
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedURL) => {
      if (mainWindow && !validatedURL.startsWith("data:")) {
        void loadDiagnosticErrorScreen(
          mainWindow,
          `Failed to load ${validatedURL}
Error ${errorCode}: ${errorDescription}`
        );
      }
    }
  );
  if (serverStartupError) {
    await loadDiagnosticErrorScreen(mainWindow, serverStartupError);
    return;
  }
  try {
    await mainWindow.loadURL(localAppUrl);
  } catch (err) {
    await loadDiagnosticErrorScreen(
      mainWindow,
      `Could not load ${localAppUrl}: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}
var gotSingleInstanceLock = import_electron.app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  import_electron.app.quit();
} else {
  import_electron.app.on("second-instance", () => {
    showMainWindow();
  });
  import_electron.app.whenReady().then(async () => {
    import_electron.Menu.setApplicationMenu(null);
    configurePackagedLicenseEnv();
    await startEmbeddedServerIfPackaged();
    import_electron.session.defaultSession.setPermissionRequestHandler(
      (webContents, permission, callback) => {
        const origin = webContents.getURL();
        const isLocalUi = origin.startsWith("http://127.0.0.1:") || origin.startsWith("http://localhost:");
        if (isLocalUi && (permission === "media" || permission === "audioCapture" || permission === "clipboard-read")) {
          callback(true);
          return;
        }
        callback(false);
      }
    );
    import_electron.ipcMain.handle(
      "vsmart:desktop-action",
      async (_event, payload) => {
        return handleAllowlistedDesktopAction(payload);
      }
    );
    import_electron.ipcMain.handle("vsmart:capture-screen", async () => {
      const sources = await import_electron.desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: { width: 1920, height: 1080 }
      });
      const primary = sources[0];
      if (!primary) return { ok: false, error: "No screen source found" };
      return { ok: true, dataUrl: primary.thumbnail.toDataURL() };
    });
    import_electron.ipcMain.handle("vsmart:list-apps", (_event, forceRefresh) => {
      return discoverInstalledSystemApps(Boolean(forceRefresh));
    });
    import_electron.ipcMain.handle("vsmart:launch-app", async (_event, appId) => {
      if (typeof appId !== "string" || !appId.trim()) {
        return { ok: false, message: "Invalid appId." };
      }
      const discovered = findDiscoveredAppById(appId.trim());
      if (!discovered) {
        return { ok: false, message: "Selected app was not found on this system." };
      }
      if (discovered.launchKind === "windows_shortcut" || discovered.launchKind === "macos_app" || discovered.launchKind === "windows_exe") {
        const errText = await import_electron.shell.openPath(discovered.launchTarget);
        if (!errText) {
          return { ok: true, appName: discovered.name, message: `Launched ${discovered.name}.` };
        }
      }
      return launchDiscoveredSystemApp(discovered.id);
    });
    const appIconCache = /* @__PURE__ */ new Map();
    import_electron.ipcMain.handle("vsmart:get-app-icon", async (_event, appId) => {
      if (typeof appId !== "string" || !appId.trim()) return null;
      const cleanId = appId.trim();
      if (appIconCache.has(cleanId)) {
        return appIconCache.get(cleanId) ?? null;
      }
      const discovered = findDiscoveredAppById(cleanId);
      if (!discovered || discovered.launchKind !== "windows_shortcut" && discovered.launchKind !== "windows_exe" && discovered.launchKind !== "macos_app") {
        return null;
      }
      const candidatePaths = [discovered.launchTarget];
      if (discovered.launchKind === "windows_shortcut") {
        try {
          const link = import_electron.shell.readShortcutLink(discovered.launchTarget);
          const cleanedIcon = typeof link?.icon === "string" ? link.icon.replace(/,\s*-?\d+$/, "").trim() : "";
          if (cleanedIcon && import_node_fs8.default.existsSync(cleanedIcon)) {
            candidatePaths.push(cleanedIcon);
          }
          if (typeof link?.target === "string" && link.target.trim() && import_node_fs8.default.existsSync(link.target.trim())) {
            candidatePaths.push(link.target.trim());
          }
        } catch {
        }
      }
      for (const candidate of candidatePaths) {
        for (const iconSize of ["large", "normal"]) {
          try {
            const nativeImg = await import_electron.app.getFileIcon(candidate, { size: iconSize });
            if (nativeImg && !nativeImg.isEmpty()) {
              const dataUrl = nativeImg.toDataURL();
              appIconCache.set(cleanId, dataUrl);
              return dataUrl;
            }
          } catch {
          }
        }
      }
      return null;
    });
    import_electron.ipcMain.handle("vsmart:analyze-dev-environment", (_event, forceRefresh) => {
      return analyzeDevEnvironment(Boolean(forceRefresh));
    });
    import_electron.ipcMain.handle(
      "vsmart:open-project-in-editor",
      async (_event, payload) => {
        const projectName = typeof payload?.projectName === "string" ? payload.projectName.trim() : "";
        const editorId = typeof payload?.editorId === "string" ? payload.editorId.trim() : "";
        if (!projectName || !editorId) {
          return { ok: false, mode: "error", editorId, message: "Valid projectName and editorId are required." };
        }
        const editorMeta = getInternalEditorById(editorId);
        const result = await openProjectInDetectedEditor(projectName, editorId);
        if (!result.ok && editorMeta?.launchKind === "windows_shortcut" && editorMeta.executablePath) {
          const errText = await import_electron.shell.openPath(editorMeta.executablePath);
          if (!errText) {
            return {
              ok: true,
              mode: "external",
              editorId: editorMeta.id,
              editorName: editorMeta.name,
              projectName,
              message: `Launched ${editorMeta.name}.`
            };
          }
        }
        return result;
      }
    );
    import_electron.ipcMain.handle(
      "vsmart:open-file-in-editor",
      async (_event, payload) => {
        const projectName = typeof payload?.projectName === "string" ? payload.projectName.trim() : "";
        const filePath = typeof payload?.filePath === "string" ? payload.filePath.trim() : "";
        const editorId = typeof payload?.editorId === "string" ? payload.editorId.trim() : "vscode";
        if (!projectName || !filePath) {
          return { ok: false, mode: "error", editorId, message: "Valid projectName and filePath are required." };
        }
        return openFileInDetectedEditor(projectName, filePath, editorId);
      }
    );
    import_electron.ipcMain.handle("vsmart:reveal-path", (_event, targetPath) => {
      if (typeof targetPath !== "string" || !targetPath.trim()) {
        return { ok: false, message: "Valid path is required." };
      }
      return revealInSystemFileManager(targetPath.trim());
    });
    import_electron.ipcMain.handle("vsmart:open-external-url", async (_event, rawUrl) => {
      if (typeof rawUrl !== "string" || !rawUrl.trim()) {
        return { ok: false, error: "URL is required." };
      }
      try {
        const parsed = new URL(rawUrl.trim());
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return { ok: false, error: "Only http:// and https:// URLs are allowed." };
        }
        await import_electron.shell.openExternal(parsed.toString());
        return { ok: true, url: parsed.toString() };
      } catch {
        return { ok: false, error: "Invalid URL." };
      }
    });
    import_electron.ipcMain.handle("vsmart:hardware-info", () => ({
      platform: import_node_os7.default.platform(),
      arch: import_node_os7.default.arch(),
      totalRamGb: Math.round(import_node_os7.default.totalmem() / 1024 ** 3 * 10) / 10
    }));
    import_electron.ipcMain.handle("vsmart:machine-id", async () => {
      return getMachineIdentity();
    });
    import_electron.ipcMain.handle("vsmart:license-status", async (_event, forceVerify) => {
      return getCurrentDeviceLicenseStatus({
        forceVerify: Boolean(forceVerify),
        customTransport: postJsonWithElectronFallback
      });
    });
    import_electron.ipcMain.handle(
      "vsmart:license-activate",
      async (_event, payload) => {
        const key = typeof payload?.licenseKey === "string" ? payload.licenseKey.trim() : "";
        const email = typeof payload?.email === "string" ? payload.email.trim() : "";
        return activateCurrentDevice(key, {
          email,
          customTransport: postJsonWithElectronFallback
        });
      }
    );
    import_electron.ipcMain.handle("vsmart:license-deactivate", async () => {
      const result = await deactivateCurrentDevice({
        customTransport: postJsonWithElectronFallback
      });
      const status = await getCurrentDeviceLicenseStatus({
        forceVerify: false,
        customTransport: postJsonWithElectronFallback
      });
      return { ...result, status };
    });
    import_electron.ipcMain.handle("vsmart:window-hide", () => {
      hideMainWindowToTray();
      return { ok: true, hidden: true };
    });
    import_electron.ipcMain.handle("vsmart:window-show", () => {
      showMainWindow();
      return { ok: true, visible: true };
    });
    import_electron.ipcMain.handle("vsmart:tray-config", (_event, opts) => {
      if (typeof opts?.minimizeToTray === "boolean") {
        minimizeToTray = opts.minimizeToTray;
        if (minimizeToTray) {
          setupSystemTray();
        } else {
          destroySystemTray();
        }
      }
      return { ok: true, minimizeToTray };
    });
    import_electron.ipcMain.handle(
      "vsmart:visual-type",
      async (_event, payload) => {
        if (typeof payload?.text !== "string" || !payload.text.trim()) {
          return { ok: false, summary: "Text is required for visible typing." };
        }
        return typeTextVisiblyOnDesktop({
          text: payload.text,
          windowTitleHint: payload.windowTitleHint,
          pressEnter: Boolean(payload.pressEnter),
          delayMs: payload.delayMs
        });
      }
    );
    import_electron.ipcMain.handle("vsmart:focus-window", async (_event, windowTitleHint) => {
      if (typeof windowTitleHint !== "string" || !windowTitleHint.trim()) {
        return { ok: false, summary: "Window title hint is required." };
      }
      return focusDesktopWindow(windowTitleHint);
    });
    import_electron.ipcMain.handle("vsmart:set-mini-mode", (_event, enabled) => {
      if (!mainWindow) return { ok: false, miniMode: false };
      const target = Boolean(enabled);
      if (target === isMiniBarMode) {
        return { ok: true, miniMode: isMiniBarMode };
      }
      if (target) {
        savedNormalBounds = mainWindow.getBounds();
        const workArea = import_electron.screen.getPrimaryDisplay().workArea;
        const barW = Math.min(720, Math.max(540, Math.round(workArea.width * 0.52)));
        const barH = 112;
        const x = Math.round(workArea.x + (workArea.width - barW) / 2);
        const y = Math.round(workArea.y + 28);
        mainWindow.setMinimumSize(480, 96);
        mainWindow.setAlwaysOnTop(true, "floating");
        mainWindow.setBounds({ x, y, width: barW, height: barH }, true);
        isMiniBarMode = true;
      } else {
        mainWindow.setAlwaysOnTop(false);
        mainWindow.setMinimumSize(1080, 720);
        if (savedNormalBounds) {
          mainWindow.setBounds(savedNormalBounds, true);
        } else {
          mainWindow.setSize(1440, 920, true);
          mainWindow.center();
        }
        isMiniBarMode = false;
      }
      return { ok: true, miniMode: isMiniBarMode };
    });
    if (minimizeToTray) {
      setupSystemTray();
    }
    await createWindow();
    import_electron.globalShortcut.register("CommandOrControl+Shift+Space", () => {
      showMainWindow();
      mainWindow?.webContents.send("vsmart:toggle-mini-bar");
    });
    import_electron.app.on("activate", () => {
      showMainWindow();
    });
  });
  import_electron.app.on("will-quit", () => {
    import_electron.globalShortcut.unregisterAll();
    destroySystemTray();
    closeEmbeddedServerCleanly();
  });
  import_electron.app.on("before-quit", () => {
    isQuitting = true;
    destroySystemTray();
    closeEmbeddedServerCleanly();
  });
  import_electron.app.on("window-all-closed", () => {
    if (isQuitting || !minimizeToTray) {
      destroySystemTray();
      closeEmbeddedServerCleanly();
      import_electron.app.quit();
    }
  });
}
