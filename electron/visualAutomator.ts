import { spawn } from 'node:child_process';
import os from 'node:os';

export interface VisualTypeOptions {
  text: string;
  windowTitleHint?: string;
  pressEnter?: boolean;
  delayMs?: number;
}

export interface VisualActionResult {
  ok: boolean;
  summary: string;
}

const MAX_VISUAL_TYPE_CHARS = 400;

/**
 * Escapes special characters for Windows System.Windows.Forms.SendKeys so arbitrary text
 * types literally without triggering Ctrl/Alt/Shift shortcuts or brace syntax errors.
 */
export function escapeSendKeysLiteral(input: string): string {
  return input.replace(/([+^%~(){}[\]])/g, '{$1}');
}

function runPowerShell(script: string, envOverrides: Record<string, string>, timeoutMs = 15_000): Promise<VisualActionResult> {
  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      {
        env: { ...process.env, ...envOverrides },
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let stderr = '';
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Ignore kill race
      }
      resolve({ ok: false, summary: 'Timed out while executing visible desktop typing.' });
    }, timeoutMs);

    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, summary: `PowerShell launch error: ${err.message}` });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ ok: true, summary: 'Typed text visibly in the active window.' });
      } else {
        resolve({ ok: false, summary: stderr.trim() || `Desktop typing exited with code ${code}.` });
      }
    });
  });
}

/**
 * Brings a matching desktop window to the foreground (Windows only) and types text visibly
 * character-by-character so the user sees the typing live on screen.
 */
export async function typeTextVisiblyOnDesktop(opts: VisualTypeOptions): Promise<VisualActionResult> {
  const rawText = String(opts.text ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!rawText) {
    return { ok: false, summary: 'No text provided to type.' };
  }
  if (rawText.length > MAX_VISUAL_TYPE_CHARS) {
    return {
      ok: false,
      summary: `Visible keystroke typing is limited to ${MAX_VISUAL_TYPE_CHARS} characters for safety.`,
    };
  }

  if (os.platform() !== 'win32') {
    return {
      ok: false,
      summary: `Live desktop keystroke typing is currently supported on Windows desktop builds (detected ${os.platform()}).`,
    };
  }

  const delayMs = Math.min(80, Math.max(12, Math.round(opts.delayMs ?? 28)));
  const escaped = escapeSendKeysLiteral(rawText);
  const windowHint = (opts.windowTitleHint ?? '').trim().slice(0, 80);

  // Use env variables so untrusted user text is NEVER interpolated directly into PowerShell syntax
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
      VSMART_TYPE_PRESS_ENTER: opts.pressEnter ? '1' : '0',
    },
    Math.max(12_000, rawText.length * delayMs + 8_000)
  );

  return res.ok
    ? { ok: true, summary: `Typed "${rawText.slice(0, 60)}${rawText.length > 60 ? '...' : ''}" visibly on screen.` }
    : res;
}

/**
 * Focuses an open desktop application window by title hint on Windows.
 */
export async function focusDesktopWindow(windowTitleHint: string): Promise<VisualActionResult> {
  const hint = String(windowTitleHint ?? '').trim().slice(0, 80);
  if (!hint) return { ok: false, summary: 'Window title hint is required.' };
  if (os.platform() !== 'win32') {
    return { ok: false, summary: `Window focus automation is currently supported on Windows (detected ${os.platform()}).` };
  }
  const psScript = `
$wshell = New-Object -ComObject WScript.Shell
$ok = $wshell.AppActivate($env:VSMART_FOCUS_HINT)
if (-not $ok) { exit 2 }
`.trim();
  const res = await runPowerShell(psScript, { VSMART_FOCUS_HINT: hint }, 5_000);
  return res.ok
    ? { ok: true, summary: `Focused "${hint}" window.` }
    : { ok: false, summary: `Could not focus window matching "${hint}".` };
}
