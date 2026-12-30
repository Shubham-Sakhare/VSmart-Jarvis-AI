import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { getPreviewMimeType, listProjects, resolveProjectDir } from './projectStudioService.ts';
import { WORKSPACE_ROOT } from './store.ts';

const execFileAsync = promisify(execFile);

export interface LocalServerProbeResult {
  reachable: boolean;
  tcpOpen: boolean;
  url: string;
  host: string;
  port: number;
  httpStatus: number | null;
  latencyMs: number;
  contentType?: string;
  title?: string;
  isVSmartServer: boolean;
  errorCode?: string;
  errorMessage?: string;
  diagnosis: string;
}

export interface ListeningServiceEntry {
  port: number;
  address: string;
  pid: number | null;
  processName: string;
}

export interface ProcessSummaryEntry {
  pid: number;
  name: string;
  commandPreview: string;
}

export interface RunningServicesReport {
  platform: NodeJS.Platform;
  vsmartPid: number;
  vsmartPort: number;
  listeners: ListeningServiceEntry[];
  nodeProcesses: ProcessSummaryEntry[];
  workspaceProjects: Array<{
    name: string;
    hasHtmlPreview: boolean;
    previewUrl: string | null;
  }>;
  summary: string;
  note?: string;
}

export interface SafeCommandResult {
  ok: boolean;
  command: string;
  cwd: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  blockedReason?: string;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);
const COMMAND_TIMEOUT_MS = 12_000;
const MAX_OUTPUT_CHARS = 6_000;

const CATASTROPHIC_COMMAND_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\brm\s+-[a-z]*r[a-z]*f[a-z]*\s+(?:\/|~|\$HOME|\*)\s*(?:$|[;&|])/i, reason: 'Blocked catastrophic recursive delete command.' },
  { re: /\brm\s+-[a-z]*f[a-z]*r[a-z]*\s+(?:\/|~|\$HOME|\*)\s*(?:$|[;&|])/i, reason: 'Blocked catastrophic recursive delete command.' },
  { re: /\bformat\s+[a-z]:/i, reason: 'Blocked disk format command.' },
  { re: /\b(?:mkfs|fdisk|diskpart|bcdedit)\b/i, reason: 'Blocked disk/boot modification command.' },
  { re: /\b(?:shutdown|reboot|halt|poweroff)\b/i, reason: 'Blocked OS power-state command.' },
  { re: /\bdel\s+\/[a-z\s]*[fsq][a-z\s]*[c-z]:\\/i, reason: 'Blocked destructive Windows system delete command.' },
  { re: /\brmdir\s+\/s\s+\/q\s+[c-z]:\\/i, reason: 'Blocked destructive Windows directory wipe.' },
  { re: /:\(\)\s*\{\s*:\|:&\s*\};:/, reason: 'Blocked fork-bomb pattern.' },
  { re: /\breg\s+delete\s+hklm/i, reason: 'Blocked dangerous Windows registry deletion.' },
  { re: /\b(?:curl|wget)\b[^|]*\|\s*(?:sh|bash|powershell|pwsh|cmd)/i, reason: 'Blocked remote pipe-to-shell execution.' },
  { re: /\b(?:powershell|pwsh)(?:\.exe)?\b.*(?:\s-enc\b|\s-encodedcommand\b)/i, reason: 'Blocked encoded PowerShell command execution.' },
  { re: /\b(?:invoke-expression|iex)\s*\(/i, reason: 'Blocked dynamic PowerShell code execution (IEX).' },
  { re: /\bremove-item\b.*-recurse.*-force\s+(?:[a-z]:\\|\/|~|\$home)/i, reason: 'Blocked destructive recursive PowerShell deletion.' },
  { re: /\bcertutil\b.*-urlcache/i, reason: 'Blocked certutil remote download execution.' },
  { re: /\bchmod\s+-r\s+777\s+\/\s*(?:$|[;&|])/i, reason: 'Blocked recursive root permission wipe.' },
  { re: /\bdd\s+if=.*of=\/dev\//i, reason: 'Blocked raw block-device write command.' },
  { re: /\/dev\/(?:tcp|udp)\//i, reason: 'Blocked potential reverse-shell network redirect.' },
];

function normalizeLocalTarget(input: { url?: string; port?: number }):
  | { ok: true; url: string; host: string; port: number }
  | { ok: false; error: string } {
  const defaultPort = Number(process.env.PORT) || 3000;

  if (input.url && input.url.trim()) {
    const raw = input.url.trim();
    const withProto = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
    let parsed: URL;
    try {
      parsed = new URL(withProto);
    } catch {
      return { ok: false, error: `Invalid local server URL: "${raw}".` };
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { ok: false, error: 'Only HTTP/HTTPS localhost probes are allowed.' };
    }
    const lowerHost = parsed.hostname.toLowerCase();
    if (!LOCAL_HOSTS.has(lowerHost)) {
      return {
        ok: false,
        error: `Blocked: check_local_server only probes local addresses (localhost / 127.0.0.1), not "${parsed.hostname}".`,
      };
    }
    const effectivePort = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
    if (!Number.isInteger(effectivePort) || effectivePort < 1 || effectivePort > 65535) {
      return { ok: false, error: `Invalid port number: ${parsed.port}.` };
    }
    const probeHost = lowerHost === '0.0.0.0' ? '127.0.0.1' : lowerHost;
    parsed.hostname = probeHost;
    return { ok: true, url: parsed.toString(), host: probeHost, port: effectivePort };
  }

  const port = typeof input.port === 'number' && Number.isFinite(input.port) ? Math.floor(input.port) : defaultPort;
  if (port < 1 || port > 65535) {
    return { ok: false, error: `Invalid port number: ${port}. Must be 1–65535.` };
  }
  return { ok: true, url: `http://127.0.0.1:${port}/`, host: '127.0.0.1', port };
}

function checkTcpPortOpen(host: string, port: number, timeoutMs = 1500): Promise<{ open: boolean; errorCode?: string; errorMessage?: string }> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (res: { open: boolean; errorCode?: string; errorMessage?: string }) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(res);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish({ open: true }));
    socket.once('timeout', () => finish({ open: false, errorCode: 'ETIMEDOUT', errorMessage: `Connection timed out after ${timeoutMs}ms` }));
    socket.once('error', (err: NodeJS.ErrnoException) => {
      finish({ open: false, errorCode: err.code || 'ECONNERROR', errorMessage: err.message });
    });
  });
}

/**
 * Performs a real TCP socket + HTTP GET probe against a localhost port/URL.
 * Also checks whether VSmart's own /api/health endpoint is responding on that port.
 */
export async function probeLocalServer(input: { url?: string; port?: number } = {}): Promise<
  | { ok: true; result: LocalServerProbeResult }
  | { ok: false; error: string }
> {
  const target = normalizeLocalTarget(input);
  if (!target.ok) return target;

  const startedAt = Date.now();
  const tcp = await checkTcpPortOpen(target.host, target.port, 1600);

  if (!tcp.open) {
    const latencyMs = Date.now() - startedAt;
    const isRefused = tcp.errorCode === 'ECONNREFUSED';
    return {
      ok: true,
      result: {
        reachable: false,
        tcpOpen: false,
        url: target.url,
        host: target.host,
        port: target.port,
        httpStatus: null,
        latencyMs,
        isVSmartServer: false,
        errorCode: tcp.errorCode,
        errorMessage: tcp.errorMessage,
        diagnosis: isRefused
          ? `Port ${target.port} par koi server/process listen nahi kar raha hai (ECONNREFUSED). Server band hai ya kisi aur port par chal raha hai.`
          : `Port ${target.port} tak connection nahi ban paya (${tcp.errorCode ?? 'error'}: ${tcp.errorMessage ?? 'unreachable'}).`,
      },
    };
  }

  let httpStatus: number | null = null;
  let contentType: string | undefined;
  let title: string | undefined;
  let isVSmartServer = false;
  let fetchError: string | undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(target.url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });
    httpStatus = res.status;
    contentType = res.headers.get('content-type') ?? undefined;
    if (contentType && /text\/html/i.test(contentType)) {
      const text = (await res.text()).slice(0, 6000);
      const m = /<title[^>]*>([^<]{1,120})<\/title>/i.exec(text);
      if (m) title = m[1].trim();
    }
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'HTTP probe failed';
  } finally {
    clearTimeout(timer);
  }

  // Check if VSmart's own /api/health endpoint responds on this port
  const healthCtrl = new AbortController();
  const healthTimer = setTimeout(() => healthCtrl.abort(), 1400);
  try {
    const hRes = await fetch(`http://${target.host}:${target.port}/api/health`, {
      signal: healthCtrl.signal,
    });
    if (hRes.ok) {
      const json = (await hRes.json().catch(() => null)) as { ok?: boolean; status?: string } | null;
      if (json && (json.ok === true || json.status === 'ok')) {
        isVSmartServer = true;
      }
    }
  } catch {
    // Not VSmart health endpoint
  } finally {
    clearTimeout(healthTimer);
  }

  const latencyMs = Date.now() - startedAt;
  const reachable = httpStatus !== null && httpStatus >= 200 && httpStatus < 500;
  const diagnosis =
    httpStatus === null
      ? `Port ${target.port} TCP par khula hai, lekin HTTP response nahi mila (${fetchError ?? 'unknown error'}).`
      : httpStatus >= 200 && httpStatus < 400
        ? isVSmartServer
          ? `Port ${target.port} par VSmart AI server LIVE hai (HTTP ${httpStatus}, ${latencyMs}ms).`
          : `Local server port ${target.port} par LIVE hai (HTTP ${httpStatus}, ${latencyMs}ms${title ? `, "${title}"` : ''}).`
        : `Port ${target.port} respond kar raha hai lekin HTTP error ${httpStatus} aa raha hai (${latencyMs}ms).`;

  return {
    ok: true,
    result: {
      reachable,
      tcpOpen: true,
      url: target.url,
      host: target.host,
      port: target.port,
      httpStatus,
      latencyMs,
      contentType,
      title,
      isVSmartServer,
      errorMessage: fetchError,
      diagnosis,
    },
  };
}

function truncateOutput(str: string): string {
  const cleaned = str.trim();
  if (cleaned.length <= MAX_OUTPUT_CHARS) return cleaned;
  return `${cleaned.slice(0, MAX_OUTPUT_CHARS)}\n...[truncated]`;
}

function buildScrubbedEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const secretKeyRe = /(API_KEY|SECRET|TOKEN|PASSWORD|PRIVATE_KEY|CREDENTIAL|GEMINI_KEY)/i;
  for (const key of Object.keys(env)) {
    if (secretKeyRe.test(key)) {
      delete env[key];
    }
  }
  return env;
}

/**
 * Lists actual listening TCP ports and active Node/dev processes across Windows, Linux, and macOS.
 */
export async function listListeningPortsAndProcesses(): Promise<RunningServicesReport> {
  const platform = process.platform;
  const vsmartPort = Number(process.env.PORT) || 3000;
  const listeners: ListeningServiceEntry[] = [];
  const nodeProcesses: ProcessSummaryEntry[] = [];
  let note: string | undefined;

  const seenListeners = new Set<string>();
  const addListener = (entry: ListeningServiceEntry) => {
    if (!Number.isInteger(entry.port) || entry.port < 1 || entry.port > 65535) return;
    const key = `${entry.port}:${entry.pid ?? 'x'}`;
    if (seenListeners.has(key)) return;
    seenListeners.add(key);
    listeners.push(entry);
  };

  if (platform === 'win32') {
    const pidNames = new Map<number, string>();
    try {
      const { stdout: taskOut } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], {
        timeout: 4000,
        windowsHide: true,
      });
      for (const line of taskOut.split(/\r?\n/)) {
        const m = /^"([^"]+)","(\d+)"/.exec(line.trim());
        if (m) {
          const name = m[1];
          const pid = Number(m[2]);
          pidNames.set(pid, name);
          if (/node|python|java|vite|tsx|uvicorn|next|electron|nginx|httpd/i.test(name)) {
            nodeProcesses.push({ pid, name, commandPreview: name });
          }
        }
      }
    } catch {
      note = 'tasklist output unavailable in this environment.';
    }

    try {
      const { stdout: netOut } = await execFileAsync('netstat', ['-ano', '-p', 'tcp'], {
        timeout: 4000,
        windowsHide: true,
      });
      for (const line of netOut.split(/\r?\n/)) {
        const m = /^\s*TCP\s+([^\s]+):(\d+)\s+[^\s]+\s+LISTENING\s+(\d+)/i.exec(line);
        if (m) {
          const pid = Number(m[3]);
          addListener({
            address: m[1],
            port: Number(m[2]),
            pid,
            processName: pidNames.get(pid) ?? 'unknown',
          });
        }
      }
    } catch {
      note = note ? `${note} netstat unavailable.` : 'netstat unavailable.';
    }
  } else {
    // Linux / macOS: try `ss -ltnp`, fallback to `lsof`
    let parsedPorts = false;
    try {
      const { stdout: ssOut } = await execFileAsync('ss', ['-ltnp'], { timeout: 3500 });
      for (const line of ssOut.split(/\r?\n/).slice(1)) {
        const portMatch = /\s(\*|\[::\]|[\d.]+|::|127\.0\.0\.1):(\d+)\s/.exec(line);
        if (!portMatch) continue;
        const pidMatch = /pid=(\d+)/.exec(line);
        const procMatch = /users:\(\("([^"]+)"/.exec(line);
        addListener({
          address: portMatch[1],
          port: Number(portMatch[2]),
          pid: pidMatch ? Number(pidMatch[1]) : null,
          processName: procMatch ? procMatch[1] : 'unknown',
        });
      }
      parsedPorts = listeners.length > 0;
    } catch {
      // Fallback below
    }

    if (!parsedPorts) {
      try {
        const { stdout: lsofOut } = await execFileAsync('lsof', ['-iTCP', '-sTCP:LISTEN', '-P', '-n'], {
          timeout: 3500,
        });
        for (const line of lsofOut.split(/\r?\n/).slice(1)) {
          const parts = line.trim().split(/\s+/);
          if (parts.length < 9) continue;
          const procName = parts[0];
          const pid = Number(parts[1]) || null;
          const addrPort = parts[8];
          const pMatch = /:(\d+)$/.exec(addrPort);
          if (pMatch) {
            addListener({
              address: addrPort.slice(0, pMatch.index) || '*',
              port: Number(pMatch[1]),
              pid,
              processName: procName,
            });
          }
        }
      } catch {
        // Container may restrict ss/lsof; note honestly
        if (listeners.length === 0) {
          note = 'OS port listing tools (ss/lsof) are restricted in this environment; using active socket checks instead.';
        }
      }
    }

    try {
      const { stdout: psOut } = await execFileAsync('ps', ['-eo', 'pid,comm,args'], { timeout: 3500 });
      for (const line of psOut.split(/\r?\n/).slice(1)) {
        const m = /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(line);
        if (!m) continue;
        const pid = Number(m[1]);
        const name = m[2];
        const cmd = m[3].trim();
        if (/\b(node|tsx|vite|next|python|python3|uvicorn|gunicorn|java|electron|esbuild)\b/i.test(cmd)) {
          // Never leak secrets or env args
          const safePreview = cmd.replace(/(--(?:key|token|password|secret)\S*)/gi, '[REDACTED]').slice(0, 120);
          nodeProcesses.push({ pid, name, commandPreview: safePreview });
        }
      }
    } catch {
      // Ignore restricted ps
    }
  }

  listeners.sort((a, b) => a.port - b.port);

  // Also include verified active workspace projects & their real preview URLs
  const workspaceProjects = listProjects().map((p) => ({
    name: p.name,
    hasHtmlPreview: p.hasHtmlPreview,
    previewUrl: p.hasHtmlPreview ? `/api/projects/${encodeURIComponent(p.name)}/preview` : null,
  }));

  const portListText =
    listeners.length > 0
      ? listeners
          .slice(0, 15)
          .map((l) => `:${l.port} (${l.processName}${l.pid ? ` #${l.pid}` : ''})`)
          .join(', ')
      : 'no externally visible listening sockets reported';

  const summary = `Active OS: ${platform}. VSmart server PID ${process.pid} (configured port ${vsmartPort}). Listening ports: ${portListText}. Dev processes: ${nodeProcesses.length}. Workspace projects: ${workspaceProjects.length}.`;

  return {
    platform,
    vsmartPid: process.pid,
    vsmartPort,
    listeners: listeners.slice(0, 30),
    nodeProcesses: nodeProcesses.slice(0, 20),
    workspaceProjects,
    summary,
    ...(note ? { note } : {}),
  };
}

/**
 * Checks whether a command string contains catastrophic/destructive OS patterns.
 */
export function checkDangerousCommand(command: string): { safe: boolean; reason?: string } {
  const trimmed = command.trim();
  if (!trimmed) return { safe: false, reason: 'Command is empty.' };
  if (trimmed.length > 400) return { safe: false, reason: 'Command exceeds 400 character safety limit.' };
  if (trimmed.includes('\0')) return { safe: false, reason: 'Command contains invalid null bytes.' };
  for (const rule of CATASTROPHIC_COMMAND_PATTERNS) {
    if (rule.re.test(trimmed)) {
      return { safe: false, reason: rule.reason };
    }
  }
  return { safe: true };
}

/**
 * Executes a confirmation-gated system command safely inside workspace or a workspace project folder
 * with scrubbed secret environment variables, strict timeout, and catastrophic-pattern blocking.
 */
export async function runSafeSystemCommand(params: {
  command: string;
  projectName?: string;
}): Promise<SafeCommandResult> {
  const startedAt = Date.now();
  const cmd = params.command.trim();
  const safety = checkDangerousCommand(cmd);
  if (!safety.safe) {
    return {
      ok: false,
      command: cmd,
      cwd: WORKSPACE_ROOT,
      exitCode: -1,
      stdout: '',
      stderr: safety.reason ?? 'Command blocked by safety policy.',
      durationMs: Date.now() - startedAt,
      blockedReason: safety.reason,
    };
  }

  let cwd = WORKSPACE_ROOT;
  if (params.projectName && params.projectName.trim()) {
    const resolved = resolveProjectDir(params.projectName.trim());
    if (!resolved.ok) {
      return {
        ok: false,
        command: cmd,
        cwd: WORKSPACE_ROOT,
        exitCode: -1,
        stdout: '',
        stderr: resolved.error,
        durationMs: Date.now() - startedAt,
      };
    }
    cwd = resolved.absDir;
  }

  const shellBin = process.platform === 'win32' ? 'cmd.exe' : '/bin/sh';
  const shellArgs = process.platform === 'win32' ? ['/d', '/s', '/c', cmd] : ['-c', cmd];

  try {
    const { stdout, stderr } = await execFileAsync(shellBin, shellArgs, {
      cwd,
      env: buildScrubbedEnv(),
      timeout: COMMAND_TIMEOUT_MS,
      maxBuffer: 256 * 1024,
      windowsHide: true,
    });
    return {
      ok: true,
      command: cmd,
      cwd,
      exitCode: 0,
      stdout: truncateOutput(stdout),
      stderr: truncateOutput(stderr),
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    const e = err as { code?: number | string; stdout?: string; stderr?: string; message?: string; killed?: boolean };
    return {
      ok: false,
      command: cmd,
      cwd,
      exitCode: typeof e.code === 'number' ? e.code : 1,
      stdout: truncateOutput(String(e.stdout ?? '')),
      stderr: truncateOutput(
        e.killed
          ? `Command timed out after ${COMMAND_TIMEOUT_MS}ms.`
          : String(e.stderr || e.message || 'Command exited with error.')
      ),
      durationMs: Date.now() - startedAt,
    };
  }
}

export interface ManagedServerInfo {
  id: string;
  projectName: string;
  mode: 'static' | 'command';
  host: string;
  port: number;
  url: string;
  pid: number | null;
  command: string;
  startedAt: string;
  logs: string[];
}

export interface StartLocalServerResult {
  ok: boolean;
  server?: ManagedServerInfo;
  verifiedLive: boolean;
  httpStatus: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  error?: string;
}

interface InternalManagedServer extends ManagedServerInfo {
  child?: ChildProcess;
  httpServer?: http.Server;
}

const managedServers = new Map<string, InternalManagedServer>();
const MAX_SERVER_LOGS = 40;
let exitHookRegistered = false;

function registerServerCleanupHook() {
  if (exitHookRegistered) return;
  exitHookRegistered = true;
  process.once('exit', () => {
    for (const srv of managedServers.values()) {
      try {
        srv.httpServer?.close();
      } catch {
        // ignore
      }
      try {
        srv.child?.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    managedServers.clear();
  });
}

function appendServerLog(srv: InternalManagedServer, line: string) {
  const cleaned = line.trim();
  if (!cleaned) return;
  for (const part of cleaned.split(/\r?\n/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    srv.logs.push(trimmed.slice(0, 300));
    if (srv.logs.length > MAX_SERVER_LOGS) {
      srv.logs.shift();
    }
  }
}

function toPublicServerInfo(srv: InternalManagedServer): ManagedServerInfo {
  return {
    id: srv.id,
    projectName: srv.projectName,
    mode: srv.mode,
    host: srv.host,
    port: srv.port,
    url: srv.url,
    pid: srv.pid,
    command: srv.command,
    startedAt: srv.startedAt,
    logs: [...srv.logs],
  };
}

export function getManagedServers(): ManagedServerInfo[] {
  return Array.from(managedServers.values()).map(toPublicServerInfo);
}

async function findFreeLocalPort(preferredPort?: number): Promise<number> {
  const tryPort = (port: number) =>
    new Promise<number | null>((resolve) => {
      const tester = net.createServer();
      tester.unref();
      tester.once('error', () => resolve(null));
      tester.listen(port, '127.0.0.1', () => {
        const addr = tester.address();
        const boundPort = typeof addr === 'object' && addr ? addr.port : port;
        tester.close(() => resolve(boundPort));
      });
    });

  if (preferredPort && preferredPort >= 1024 && preferredPort <= 65535) {
    const got = await tryPort(preferredPort);
    if (got !== null) return got;
  }

  for (const candidate of [4173, 4174, 4175, 5173, 8080, 8081]) {
    const got = await tryPort(candidate);
    if (got !== null) return got;
  }

  const ephemeral = await tryPort(0);
  if (ephemeral !== null) return ephemeral;
  throw new Error('Could not bind a free local port.');
}

/**
 * Starts a real local server for a workspace project inside Projects/<projectName>.
 * - If a safe custom command is provided, spawns it in a scrubbed environment and probes HTTP until live.
 * - Otherwise starts a zero-dependency Node static HTTP server serving the project folder immediately.
 */
export async function startLocalProjectServer(params: {
  projectName?: string;
  port?: number;
  command?: string;
}): Promise<StartLocalServerResult> {
  registerServerCleanupHook();
  const startedAt = Date.now();

  let projectName = params.projectName?.trim() || '';
  if (!projectName) {
    const htmlProjects = [...listProjects()]
      .filter((p) => p.hasHtmlPreview)
      .sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime());
    if (htmlProjects.length > 0) {
      projectName = htmlProjects[0].name;
    } else {
      const anyProject = [...listProjects()].sort(
        (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
      )[0];
      if (!anyProject) {
        return {
          ok: false,
          verifiedLive: false,
          httpStatus: null,
          stdout: '',
          stderr: 'No project folder found in Projects/. Create or specify a project first.',
          durationMs: Date.now() - startedAt,
          error: 'No project folder found in Projects/.',
        };
      }
      projectName = anyProject.name;
    }
  }

  const resolved = resolveProjectDir(projectName);
  if (!resolved.ok) {
    return {
      ok: false,
      verifiedLive: false,
      httpStatus: null,
      stdout: '',
      stderr: resolved.error,
      durationMs: Date.now() - startedAt,
      error: resolved.error,
    };
  }
  if (!fs.existsSync(resolved.absDir)) {
    return {
      ok: false,
      verifiedLive: false,
      httpStatus: null,
      stdout: '',
      stderr: `Project "${resolved.projectName}" workspace में नहीं मिला।`,
      durationMs: Date.now() - startedAt,
      error: `Project "${resolved.projectName}" not found.`,
    };
  }

  const key = resolved.projectName.toLowerCase();
  const existing = managedServers.get(key);
  if (existing) {
    const probe = await probeLocalServer({ url: existing.url });
    if (probe.ok && probe.result.reachable) {
      return {
        ok: true,
        server: toPublicServerInfo(existing),
        verifiedLive: true,
        httpStatus: probe.result.httpStatus,
        stdout: existing.logs.join('\n'),
        stderr: '',
        durationMs: Date.now() - startedAt,
      };
    }
    await stopLocalProjectServer(existing.projectName);
  }

  const rawCommand = params.command?.trim();
  const vsmartPort = Number(process.env.PORT) || 3000;
  const preferredPort =
    typeof params.port === 'number' && Number.isFinite(params.port) && params.port !== vsmartPort
      ? Math.floor(params.port)
      : undefined;

  // Mode 1: Approved custom dev command
  if (rawCommand) {
    const safety = checkDangerousCommand(rawCommand);
    if (!safety.safe) {
      return {
        ok: false,
        verifiedLive: false,
        httpStatus: null,
        stdout: '',
        stderr: safety.reason ?? 'Command blocked by safety policy.',
        durationMs: Date.now() - startedAt,
        error: safety.reason,
      };
    }

    const port = await findFreeLocalPort(preferredPort);
    const shellBin = process.platform === 'win32' ? 'cmd.exe' : '/bin/sh';
    const shellArgs = process.platform === 'win32' ? ['/d', '/s', '/c', rawCommand] : ['-c', rawCommand];
    const env = buildScrubbedEnv();
    env.PORT = String(port);

    let child: ChildProcess;
    try {
      child = spawn(shellBin, shellArgs, {
        cwd: resolved.absDir,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to spawn local server command.';
      return {
        ok: false,
        verifiedLive: false,
        httpStatus: null,
        stdout: '',
        stderr: msg,
        durationMs: Date.now() - startedAt,
        error: msg,
      };
    }

    const srv: InternalManagedServer = {
      id: `srv_${Date.now().toString(36)}`,
      projectName: resolved.projectName,
      mode: 'command',
      host: '127.0.0.1',
      port,
      url: `http://127.0.0.1:${port}/`,
      pid: child.pid ?? null,
      command: rawCommand,
      startedAt: new Date().toISOString(),
      logs: [`$ ${rawCommand} (cwd: ${resolved.relDir}, PORT=${port})`],
      child,
    };

    const stderrLines: string[] = [];
    child.stdout?.on('data', (chunk) => appendServerLog(srv, String(chunk)));
    child.stderr?.on('data', (chunk) => {
      const text = String(chunk);
      appendServerLog(srv, `[stderr] ${text}`);
      stderrLines.push(text.trim());
    });
    child.once('exit', (code) => {
      appendServerLog(srv, `[process exited with code ${code ?? 'null'}]`);
      if (managedServers.get(key) === srv) {
        managedServers.delete(key);
      }
    });

    managedServers.set(key, srv);

    // Poll until HTTP reachable (up to ~6 seconds)
    let probeStatus: number | null = null;
    let verifiedLive = false;
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      const probe = await probeLocalServer({ url: srv.url });
      if (probe.ok && probe.result.reachable) {
        verifiedLive = true;
        probeStatus = probe.result.httpStatus;
        break;
      }
      await new Promise((r) => setTimeout(r, 450));
    }

    if (!verifiedLive && child.exitCode !== null) {
      managedServers.delete(key);
      return {
        ok: false,
        verifiedLive: false,
        httpStatus: null,
        stdout: srv.logs.join('\n'),
        stderr: stderrLines.join('\n') || `Command exited early with code ${child.exitCode}.`,
        durationMs: Date.now() - startedAt,
        error: `Command exited early with code ${child.exitCode}.`,
      };
    }

    return {
      ok: true,
      server: toPublicServerInfo(srv),
      verifiedLive,
      httpStatus: probeStatus,
      stdout: srv.logs.join('\n'),
      stderr: stderrLines.join('\n'),
      durationMs: Date.now() - startedAt,
    };
  }

  // Mode 2: Built-in zero-dependency static HTTP server inside Projects/<projectName>
  const port = await findFreeLocalPort(preferredPort);
  const rootDir = path.resolve(resolved.absDir);

  const server = http.createServer((req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
      let rel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel = `${rel}index.html`;
      const target = path.resolve(rootDir, rel);
      const inside = target === rootDir || target.startsWith(`${rootDir}${path.sep}`);
      if (!inside) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }
      let finalPath = target;
      if (!fs.existsSync(finalPath) || fs.statSync(finalPath).isDirectory()) {
        const indexFallback = path.join(rootDir, 'index.html');
        if (fs.existsSync(indexFallback)) {
          finalPath = indexFallback;
        } else {
          const entries = fs.readdirSync(rootDir).slice(0, 60);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            `<!doctype html><html><body style="font-family:sans-serif;background:#071326;color:#e2e8f0;padding:24px;"><h2>${resolved.projectName}</h2><ul>${entries
              .map((name) => `<li><a style="color:#38bdf8" href="/${encodeURIComponent(name)}">${name}</a></li>`)
              .join('')}</ul></body></html>`
          );
          return;
        }
      }
      const mime = getPreviewMimeType(finalPath);
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(finalPath).pipe(res);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err instanceof Error ? err.message : 'Server error');
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });

  const cmdLabel = `node-static-server "${resolved.relDir}" --port ${port}`;
  const srv: InternalManagedServer = {
    id: `srv_${Date.now().toString(36)}`,
    projectName: resolved.projectName,
    mode: 'static',
    host: '127.0.0.1',
    port,
    url: `http://127.0.0.1:${port}/`,
    pid: process.pid,
    command: cmdLabel,
    startedAt: new Date().toISOString(),
    logs: [
      `$ ${cmdLabel}`,
      `Serving ${resolved.relDir} at http://127.0.0.1:${port}/ (PID ${process.pid})`,
    ],
    httpServer: server,
  };
  managedServers.set(key, srv);

  const probe = await probeLocalServer({ url: srv.url });
  const verifiedLive = probe.ok && probe.result.reachable;
  if (verifiedLive) {
    appendServerLog(srv, `Verified HTTP ${probe.result.httpStatus} in ${probe.result.latencyMs}ms`);
  }

  return {
    ok: true,
    server: toPublicServerInfo(srv),
    verifiedLive,
    httpStatus: probe.ok ? probe.result.httpStatus : null,
    stdout: srv.logs.join('\n'),
    stderr: '',
    durationMs: Date.now() - startedAt,
  };
}

/**
 * Cleanly stops a VSmart-managed local server by project name or port number.
 */
export async function stopLocalProjectServer(target: string | number): Promise<{
  ok: boolean;
  stopped?: ManagedServerInfo;
  message: string;
}> {
  const needle = String(target).trim().toLowerCase();
  const portNum = Number(needle);

  let foundKey: string | null = null;
  let foundSrv: InternalManagedServer | null = null;
  for (const [k, s] of managedServers.entries()) {
    if (k === needle || s.projectName.toLowerCase() === needle || (Number.isInteger(portNum) && s.port === portNum)) {
      foundKey = k;
      foundSrv = s;
      break;
    }
  }

  if (!foundKey || !foundSrv) {
    return {
      ok: false,
      message: `No active VSmart-managed local server matched "${target}".`,
    };
  }

  managedServers.delete(foundKey);
  if (foundSrv.httpServer) {
    await new Promise<void>((resolve) => {
      foundSrv!.httpServer!.close(() => resolve());
    });
  }
  if (foundSrv.child && foundSrv.child.exitCode === null) {
    try {
      foundSrv.child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }

  const info = toPublicServerInfo(foundSrv);
  return {
    ok: true,
    stopped: info,
    message: `Stopped local server for "${foundSrv.projectName}" on port ${foundSrv.port}.`,
  };
}

