import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { resolveSandboxPath } from './store.ts';

const execFileAsync = promisify(execFile);

const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024; // 10 MB

export interface SavedScreenshotInfo {
  relPath: string;
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

function buildScreenshotFileName(ext: 'png' | 'jpg' = 'png'): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `screenshot_${stamp}.${ext}`;
}

/**
 * Validates and saves a base64 image data URL safely inside vsmart_workspace/Screenshots/.
 */
export function saveScreenshotDataUrl(dataUrl: string):
  | { ok: true; screenshot: SavedScreenshotInfo }
  | { ok: false; error: string } {
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { ok: false, error: 'Invalid screenshot image format. Expected PNG/JPEG base64 data URL.' };
  }

  const ext = match[1] === 'png' ? 'png' : 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_SCREENSHOT_BYTES) {
    return { ok: false, error: 'Screenshot size must be between 1 byte and 10 MB.' };
  }

  const filename = buildScreenshotFileName(ext);
  const resolved = resolveSandboxPath(`Screenshots/${filename}`);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }

  fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
  fs.writeFileSync(resolved.absPath, buffer);

  return {
    ok: true,
    screenshot: {
      relPath: resolved.relPath,
      filename,
      sizeBytes: buffer.length,
      createdAt: new Date().toISOString(),
    },
  };
}

/**
 * Attempts a native OS desktop screenshot when VSmart is installed locally on Windows, macOS, or Linux desktop.
 * Uses strictly hardcoded OS utilities via execFile (zero shell injection).
 */
export async function captureNativeOsScreenshot(): Promise<
  | { ok: true; dataUrl: string; screenshot: SavedScreenshotInfo }
  | { ok: false; error: string }
> {
  const filename = buildScreenshotFileName('png');
  const resolved = resolveSandboxPath(`Screenshots/${filename}`);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });

  const platform = os.platform();
  try {
    if (platform === 'win32') {
      // Safe PowerShell .NET screen capture targeting the strictly resolved sandbox file path via env var
      const psScript = [
        'Add-Type -AssemblyName System.Windows.Forms;',
        'Add-Type -AssemblyName System.Drawing;',
        '$bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen;',
        '$bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height);',
        '$g = [System.Drawing.Graphics]::FromImage($bmp);',
        '$g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size);',
        '$bmp.Save($env:VSMART_SHOT_OUT, [System.Drawing.Imaging.ImageFormat]::Png);',
        '$g.Dispose(); $bmp.Dispose();',
      ].join(' ');
      await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psScript],
        {
          timeout: 8000,
          env: { ...process.env, VSMART_SHOT_OUT: resolved.absPath },
        }
      );
    } else if (platform === 'darwin') {
      await execFileAsync('screencapture', ['-x', resolved.absPath], { timeout: 8000 });
    } else {
      // Linux desktop capture (requires active X11/Wayland display)
      if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
        return { ok: false, error: 'Headless server has no desktop display.' };
      }
      const candidates: Array<[string, string[]]> = [
        ['gnome-screenshot', ['-f', resolved.absPath]],
        ['scrot', [resolved.absPath]],
        ['import', ['-window', 'root', resolved.absPath]],
        ['grim', [resolved.absPath]],
      ];
      let captured = false;
      for (const [cmd, args] of candidates) {
        try {
          await execFileAsync(cmd, args, { timeout: 6000 });
          if (fs.existsSync(resolved.absPath) && fs.statSync(resolved.absPath).size > 0) {
            captured = true;
            break;
          }
        } catch {
          // Try next capture binary
        }
      }
      if (!captured) {
        return { ok: false, error: 'No native Linux screenshot utility found.' };
      }
    }

    if (!fs.existsSync(resolved.absPath)) {
      return { ok: false, error: 'Native screenshot file was not created.' };
    }

    const buf = fs.readFileSync(resolved.absPath);
    if (buf.length === 0 || buf.length > MAX_SCREENSHOT_BYTES) {
      fs.unlinkSync(resolved.absPath);
      return { ok: false, error: 'Captured screenshot was empty or too large.' };
    }

    return {
      ok: true,
      dataUrl: `data:image/png;base64,${buf.toString('base64')}`,
      screenshot: {
        relPath: resolved.relPath,
        filename,
        sizeBytes: buf.length,
        createdAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Native OS screenshot failed.',
    };
  }
}

export function listSavedScreenshots(): SavedScreenshotInfo[] {
  const dir = resolveSandboxPath('Screenshots');
  if (!dir.ok || !fs.existsSync(dir.absPath)) return [];

  try {
    return fs
      .readdirSync(dir.absPath)
      .filter((f) => /\.(png|jpe?g)$/i.test(f))
      .map((filename) => {
        const abs = path.join(dir.absPath, filename);
        const stat = fs.statSync(abs);
        return {
          relPath: `Screenshots/${filename}`,
          filename,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20);
  } catch {
    return [];
  }
}
