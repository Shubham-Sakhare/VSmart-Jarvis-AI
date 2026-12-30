import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

interface AllowlistedAppEntry {
  win32: string;
  win32Process?: string;
  win32Paths?: () => string[];
  darwin: string;
  linux: string;
}

const ALLOWLISTED_APPS: Record<string, AllowlistedAppEntry> = {
  chrome: {
    win32: 'chrome',
    win32Process: 'chrome.exe',
    win32Paths: () => [
      path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ],
    darwin: 'Google Chrome',
    linux: 'google-chrome',
  },
  vscode: {
    win32: 'code',
    win32Process: 'Code.exe',
    win32Paths: () => [
      path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe'),
      path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft VS Code', 'Code.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft VS Code', 'Code.exe'),
    ],
    darwin: 'Visual Studio Code',
    linux: 'code',
  },
  notepad: { win32: 'notepad', win32Process: 'notepad.exe', darwin: 'TextEdit', linux: 'gedit' },
  calculator: { win32: 'calc', win32Process: 'CalculatorApp.exe', darwin: 'Calculator', linux: 'gnome-calculator' },
  explorer: { win32: 'explorer', darwin: 'Finder', linux: 'xdg-open' },
  paint: { win32: 'mspaint', win32Process: 'mspaint.exe', darwin: 'Preview', linux: 'gimp' },
  cmd: { win32: 'cmd', darwin: 'Terminal', linux: 'x-terminal-emulator' },
  powershell: { win32: 'powershell', darwin: 'Terminal', linux: 'bash' },
  taskmgr: { win32: 'taskmgr', win32Process: 'Taskmgr.exe', darwin: 'Activity Monitor', linux: 'gnome-system-monitor' },
  settings: { win32: 'ms-settings:', darwin: 'System Settings', linux: 'gnome-control-center' },
};

const APP_KEY_ALIASES: Record<string, string> = {
  chrome: 'chrome',
  'google chrome': 'chrome',
  vscode: 'vscode',
  'vs code': 'vscode',
  'visual studio code': 'vscode',
  code: 'vscode',
  notepad: 'notepad',
  calculator: 'calculator',
  calc: 'calculator',
  explorer: 'explorer',
  'file explorer': 'explorer',
  'this pc': 'explorer',
  paint: 'paint',
  mspaint: 'paint',
  'ms paint': 'paint',
  cmd: 'cmd',
  'command prompt': 'cmd',
  powershell: 'powershell',
  'task manager': 'taskmgr',
  taskmgr: 'taskmgr',
  settings: 'settings',
  'windows settings': 'settings',
};

function resolveAppKey(raw?: string): string | null {
  const clean = (raw ?? '').toLowerCase().trim();
  return APP_KEY_ALIASES[clean] ?? (ALLOWLISTED_APPS[clean] ? clean : null);
}

export async function handleAllowlistedDesktopAction(payload: {
  action: 'open_app' | 'close_app' | 'control_volume' | 'lock_screen';
  target?: string;
  value?: number;
}): Promise<{ ok: boolean; summary: string }> {
  const platform = os.platform();

  if (payload.action === 'open_app') {
    const key = resolveAppKey(payload.target);
    const mapped = key ? ALLOWLISTED_APPS[key] : undefined;
    if (!key || !mapped) {
      return {
        ok: false,
        summary: `Application "${payload.target}" is not in the allowlisted desktop apps (${Object.keys(ALLOWLISTED_APPS).join(', ')}).`,
      };
    }

    if (platform === 'win32') {
      const explicitExe = mapped.win32Paths?.().find((p) => p && fs.existsSync(p));
      if (explicitExe) {
        await execFileAsync('cmd.exe', ['/c', 'start', '', explicitExe], {
          timeout: 5000,
          windowsHide: true,
        });
      } else {
        await execFileAsync('cmd.exe', ['/c', 'start', '', mapped.win32], {
          timeout: 5000,
          windowsHide: true,
        });
      }
    } else if (platform === 'darwin') {
      await execFileAsync('open', ['-a', mapped.darwin], { timeout: 5000 });
    } else {
      await execFileAsync(mapped.linux, [], { timeout: 5000 });
    }
    return { ok: true, summary: `Opened ${key} on ${platform}.` };
  }

  if (payload.action === 'close_app') {
    const key = resolveAppKey(payload.target);
    const mapped = key ? ALLOWLISTED_APPS[key] : undefined;
    if (!key || !mapped) {
      return {
        ok: false,
        summary: `Cannot safely close "${payload.target}" automatically on ${platform}.`,
      };
    }
    if (platform === 'win32') {
      if (!mapped.win32Process) {
        return { ok: false, summary: `Cannot safely close "${payload.target}" automatically on ${platform}.` };
      }
      try {
        await execFileAsync('taskkill', ['/IM', mapped.win32Process, '/F'], {
          timeout: 5000,
          windowsHide: true,
        });
        return { ok: true, summary: `Closed ${key}.` };
      } catch {
        return { ok: false, summary: `${key} is not currently running or could not be closed.` };
      }
    }
    if (platform === 'darwin') {
      try {
        const safeAppName = mapped.darwin.replace(/["\\]/g, '');
        await execFileAsync('osascript', ['-e', `tell application "${safeAppName}" to quit`], {
          timeout: 5000,
        });
        return { ok: true, summary: `Closed ${key}.` };
      } catch {
        return { ok: false, summary: `${key} is not currently running or could not be closed.` };
      }
    }
    try {
      await execFileAsync('pkill', ['-x', mapped.linux], { timeout: 5000 });
      return { ok: true, summary: `Closed ${key}.` };
    } catch {
      return { ok: false, summary: `${key} is not currently running or could not be closed.` };
    }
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
    if (platform === 'win32') {
      const scalar = (level / 100).toFixed(2);
      const psScript = [
        'Add-Type -TypeDefinition @"',
        'using System;',
        'using System.Runtime.InteropServices;',
        '[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
        'interface IAudioEndpointVolume {',
        '  int f(); int g(); int h(); int i();',
        '  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);',
        '  int j();',
        '  int GetMasterVolumeLevelScalar(out float pfLevel);',
        '  int k(); int l(); int m(); int n();',
        '  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);',
        '}',
        '[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
        'interface IMMDevice { int Activate(ref Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev); }',
        '[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
        'interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }',
        '[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject {}',
        'public class VSmartAudio {',
        '  public static void SetVolume(float level) {',
        '    var enumerator = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;',
        '    IMMDevice dev; enumerator.GetDefaultAudioEndpoint(0, 1, out dev);',
        '    var epvid = typeof(IAudioEndpointVolume).GUID;',
        '    IAudioEndpointVolume epv; dev.Activate(ref epvid, 23, 0, out epv);',
        '    epv.SetMasterVolumeLevelScalar(level, Guid.Empty);',
        '    if (level > 0) epv.SetMute(false, Guid.Empty);',
        '  }',
        '}',
        '"@',
        `[VSmartAudio]::SetVolume(${scalar})`,
      ].join('\n');
      try {
        await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
          { timeout: 8000, windowsHide: true }
        );
        return { ok: true, summary: `Set Windows system volume to ${level}%.` };
      } catch (err) {
        return {
          ok: false,
          summary: `Could not set Windows system volume: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }
    return { ok: false, summary: `Volume control is not supported on ${platform}.` };
  }

  return { ok: false, summary: `Action "${payload.action}" is not supported on ${platform}.` };
}
