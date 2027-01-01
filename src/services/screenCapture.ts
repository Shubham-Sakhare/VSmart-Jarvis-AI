export interface SavedScreenshotMeta {
  relPath: string;
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export interface CapturedScreenResult {
  dataUrl: string;
  source: 'electron' | 'browser' | 'native_os';
  saved?: SavedScreenshotMeta | null;
}

export async function saveCapturedScreenshot(dataUrl: string): Promise<SavedScreenshotMeta | null> {
  try {
    const res = await fetch('/api/system/screenshot/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok?: boolean; screenshot?: SavedScreenshotMeta };
    return body.ok && body.screenshot ? body.screenshot : null;
  } catch {
    return null;
  }
}

async function tryNativeOsCapture(): Promise<CapturedScreenResult | null> {
  try {
    const res = await fetch('/api/system/screenshot/capture', { method: 'POST' });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      ok?: boolean;
      dataUrl?: string;
      screenshot?: SavedScreenshotMeta;
    };
    if (body.ok && body.dataUrl) {
      return {
        dataUrl: body.dataUrl,
        source: 'native_os',
        saved: body.screenshot ?? null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Multi-tier screenshot capture:
 * 1. Electron native desktopCapturer (1920x1080) when running as installed desktop .exe
 * 2. Browser user-consented getDisplayMedia single-frame grab
 * 3. Native OS backend capture (/api/system/screenshot/capture) for local Windows/macOS/Linux installs
 */
export async function captureScreenSmart(): Promise<CapturedScreenResult> {
  // Tier 1: Electron desktop shell native capture
  const electronWin = window as unknown as {
    vsmartDesktop?: {
      isElectron?: boolean;
      captureScreenFrame?: () => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
    };
  };

  if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.captureScreenFrame) {
    const res = await electronWin.vsmartDesktop.captureScreenFrame();
    if (res.ok && res.dataUrl) {
      const saved = await saveCapturedScreenshot(res.dataUrl);
      return { dataUrl: res.dataUrl, source: 'electron', saved };
    }
    // Fall back to native OS capture if desktopCapturer had an issue
    const nativeFallback = await tryNativeOsCapture();
    if (nativeFallback) return nativeFallback;
    throw new Error(res.error || 'Desktop screen capture failed.');
  }

  // Tier 2: Browser getDisplayMedia
  let browserErr: unknown = null;
  if (navigator.mediaDevices?.getDisplayMedia) {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 1 },
        audio: false,
      });

      try {
        const video = document.createElement('video');
        video.srcObject = stream;
        video.muted = true;
        await video.play();
        await new Promise((r) => setTimeout(r, 180));

        const canvas = document.createElement('canvas');
        const maxW = 1920;
        const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));

        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not acquire 2D canvas context.');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        const saved = await saveCapturedScreenshot(dataUrl);
        return { dataUrl, source: 'browser', saved };
      } finally {
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch (err) {
      browserErr = err;
      // If user explicitly dismissed the browser share dialog (not a permissions-policy block),
      // still check if local native OS screenshot is available on their desktop install.
    }
  }

  // Tier 3: Backend Native OS screenshot (works automatically on local Windows/macOS/Linux installs)
  const nativeResult = await tryNativeOsCapture();
  if (nativeResult) return nativeResult;

  const rawMsg = browserErr instanceof Error ? browserErr.message : '';
  if (/permissions policy|display-capture|not allowed/i.test(rawMsg)) {
    throw new Error(
      'ब्राउज़र प्रीव्यू ने स्क्रीन-कैप्चर ब्लॉक किया है। आप नीचे Paste (Ctrl+V) या Upload से स्क्रीनशॉट जोड़ सकते हैं — और यूज़र के लैपटॉप पर VSmart .exe इंस्टॉल होने पर 1-क्लिक फुल स्क्रीनशॉट अपने आप चलेगा।'
    );
  }
  throw new Error(
    rawMsg ||
      'स्क्रीनशॉट कैप्चर नहीं हो सका। आप Ctrl+V से Paste कर सकते हैं या इमेज अपलोड कर सकते हैं।'
  );
}

export async function captureSingleScreenFrame(): Promise<string> {
  const result = await captureScreenSmart();
  return result.dataUrl;
}
