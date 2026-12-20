import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface MachineIdentity {
  machineId: string;
  deviceName: string;
  platform: string;
  arch: string;
}

let cachedIdentity: MachineIdentity | null = null;

async function readWindowsMachineGuid(): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      'reg',
      ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
      { timeout: 3000 }
    );
    const match = stdout.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
    if (match?.[1]) return match[1].trim();
  } catch {
    // Fallback below
  }
  return '';
}

async function readMacPlatformUuid(): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      'ioreg',
      ['-rd1', '-c', 'IOPlatformExpertDevice'],
      { timeout: 3000 }
    );
    const match = stdout.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
    if (match?.[1]) return match[1].trim();
  } catch {
    // Fallback below
  }
  return '';
}

function readLinuxMachineId(): string {
  for (const candidate of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
    try {
      if (fs.existsSync(candidate)) {
        const value = fs.readFileSync(candidate, 'utf8').trim();
        if (value) return value;
      }
    } catch {
      // Try next candidate
    }
  }
  return '';
}

/**
 * Computes a deterministic, privacy-preserving hardware fingerprint hash for this laptop.
 * Never exposes raw serial numbers or OS GUIDs — only a salted SHA-256 machine ID.
 */
export function computeHashedMachineId(rawSignals: {
  osGuid?: string;
  hostname: string;
  platform: string;
  arch: string;
  cpuModel: string;
  totalMem: number;
}): string {
  const payload = [
    'vsmart-hw-v1',
    (rawSignals.osGuid ?? '').trim().toLowerCase(),
    rawSignals.hostname.trim().toLowerCase(),
    rawSignals.platform,
    rawSignals.arch,
    rawSignals.cpuModel.trim().toLowerCase(),
    String(rawSignals.totalMem),
  ].join('|');

  const digest = crypto.createHash('sha256').update(payload).digest('hex').slice(0, 32).toUpperCase();
  return `VSM-${digest.slice(0, 8)}-${digest.slice(8, 16)}-${digest.slice(16, 24)}`;
}

export async function getMachineIdentity(): Promise<MachineIdentity> {
  if (cachedIdentity) return cachedIdentity;

  const platform = os.platform();
  const arch = os.arch();
  const hostname = os.hostname() || 'unknown-laptop';
  const cpuModel = os.cpus()?.[0]?.model || 'generic-cpu';
  const totalMem = os.totalmem();

  let osGuid = '';
  if (platform === 'win32') {
    osGuid = await readWindowsMachineGuid();
  } else if (platform === 'darwin') {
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
    totalMem,
  });

  cachedIdentity = {
    machineId,
    deviceName: `${hostname} (${platform}/${arch})`,
    platform,
    arch,
  };
  return cachedIdentity;
}
