import { execFile } from 'node:child_process';
import os from 'node:os';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ALLOWLISTED_APPS: Record<string, { win32: string; darwin: string; linux: string }> = {
  chrome: { win32: 'chrome', darwin: 'Google Chrome', linux: 'google-chrome' },
  vscode: { win32: 'code', darwin: 'Visual Studio Code', linux: 'code' },
  notepad: { win32: 'notepad', darwin: 'TextEdit', linux: 'gedit' },
  calculator: { win32: 'calc', darwin: 'Calculator', linux: 'gnome-calculator' },
  explorer: { win32: 'explorer', darwin: 'Finder', linux: 'xdg-open' },
};

export async function handleAllowlistedDesktopAction(payload: {
  action: 'open_app' | 'close_app' | 'control_volume' | 'lock_screen';
  target?: string;
  value?: number;
}): Promise<{ ok: boolean; summary: string }> {
  const platform = os.platform();

  if (payload.action === 'open_app') {
    const key = (payload.target ?? '').toLowerCase().trim();
    const mapped = ALLOWLISTED_APPS[key];
    if (!mapped) {
      return {
        ok: false,
        summary: `Application "${payload.target}" is not in the allowlisted desktop apps (${Object.keys(ALLOWLISTED_APPS).join(', ')}).`,
      };
    }

    if (platform === 'win32') {
      await execFileAsync('cmd', ['/c', 'start', '', mapped.win32], { timeout: 4000 });
    } else if (platform === 'darwin') {
      await execFileAsync('open', ['-a', mapped.darwin], { timeout: 4000 });
    } else {
      await execFileAsync(mapped.linux, [], { timeout: 4000 });
    }
    return { ok: true, summary: `Opened ${key} on ${platform}.` };
  }

  if (payload.action === 'lock_screen') {
    if (platform === 'win32') {
      await execFileAsync('rundll32.exe', ['user32.dll,LockWorkStation']);
    } else if (platform === 'darwin') {
      await execFileAsync('pmset', ['displaysleepnow']);
    } else {
      await execFileAsync('loginctl', ['lock-session']);
    }
    return { ok: true, summary: 'Locked workstation screen.' };
  }

  if (payload.action === 'control_volume') {
    const level = Math.max(0, Math.min(100, Math.round(payload.value ?? 50)));
    if (platform === 'darwin') {
      await execFileAsync('osascript', ['-e', `set volume output volume ${level}`]);
      return { ok: true, summary: `Set system volume to ${level}%.` };
    }
    if (platform === 'linux') {
      await execFileAsync('amixer', ['sset', 'Master', `${level}%`]);
      return { ok: true, summary: `Set system volume to ${level}%.` };
    }
    return { ok: false, summary: 'Volume control on Windows requires nircmd or PowerShell audio module.' };
  }

  return { ok: false, summary: `Action "${payload.action}" is not supported on ${platform}.` };
}
