import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Clipboard,
  Download,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { saveCapturedScreenshot, type SavedScreenshotMeta } from '../services/screenCapture.ts';

interface ScreenshotModalProps {
  open: boolean;
  imageDataUrl: string | null;
  savedMeta: SavedScreenshotMeta | null;
  capturing: boolean;
  captureNote: string | null;
  onClose: () => void;
  onRetake: () => void;
  onImageProvided: (dataUrl: string, saved: SavedScreenshotMeta | null) => void;
  onAnalyzeWithAi: (dataUrl: string) => void;
  onAttachToChat: (dataUrl: string) => void;
}

export function ScreenshotModal({
  open,
  imageDataUrl,
  savedMeta,
  capturing,
  captureNote,
  onClose,
  onRetake,
  onImageProvided,
  onAnalyzeWithAi,
  onAttachToChat,
}: ScreenshotModalProps) {
  const [copied, setCopied] = useState(false);
  const [savingExternal, setSavingExternal] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const ingestImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setLocalError('कृपया केवल PNG या JPG इमेज चुनें।');
      return;
    }
    setLocalError(null);
    setSavingExternal(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('इमेज पढ़ने में त्रुटि हुई।'));
        reader.readAsDataURL(file);
      });
      const saved = await saveCapturedScreenshot(dataUrl);
      onImageProvided(dataUrl, saved);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'इमेज लोड नहीं हो सकी।');
    } finally {
      setSavingExternal(false);
    }
  };

  // Support Ctrl+V instant screenshot paste while modal is open
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void ingestImageFile(file);
            return;
          }
        }
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const handleDownload = () => {
    if (!imageDataUrl) return;
    const a = document.createElement('a');
    a.href = imageDataUrl;
    a.download = savedMeta?.filename || `vsmart-screenshot-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyImage = async () => {
    if (!imageDataUrl) return;
    setLocalError(null);
    try {
      const blob = await (await fetch(imageDataUrl)).blob();
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } else {
        setLocalError('Clipboard copy उपलब्ध नहीं है—कृपया Download PNG बटन इस्तेमाल करें।');
      }
    } catch {
      setLocalError('Clipboard permission नहीं मिली—कृपया Download PNG बटन इस्तेमाल करें।');
    }
  };

  if (!open) return null;

  return (
    <div
      className="vsmart-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Screenshot Studio"
      onClick={onClose}
    >
      <div
        className="vsmart-popover w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[var(--vsmart-line)] bg-white/[0.025]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--vsmart-accent)]/16 border border-[var(--vsmart-border)]/65 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5 text-[var(--vsmart-accent)]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white tracking-tight">
                Screenshot Capture
              </h2>
              <p className="text-xs vsmart-text-muted truncate">
                {savedMeta
                  ? `Saved to ${savedMeta.relPath} (${Math.max(1, Math.round(savedMeta.sizeBytes / 1024))} KB)`
                  : 'Capture screen, save PNG, copy, or ask VSmart AI to analyze'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRetake}
              disabled={capturing}
              className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${capturing ? 'animate-spin' : ''}`} />
              {imageDataUrl ? 'Retake' : 'Capture Screen'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Screenshot Modal"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hidden upload input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void ingestImageFile(file);
            e.target.value = '';
          }}
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {captureNote && (
            <div className="px-4 py-3 rounded-xl bg-amber-950/45 border border-amber-500/35 text-xs text-amber-200 leading-relaxed">
              {captureNote}
            </div>
          )}

          {localError && (
            <div className="px-4 py-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
              {localError}
            </div>
          )}

          {capturing || savingExternal ? (
            <div className="h-72 rounded-xl border border-[var(--vsmart-line)] bg-black/30 flex flex-col items-center justify-center gap-3 vsmart-text-accent">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--vsmart-accent)]" />
              <p className="text-sm">
                {capturing ? 'Capturing screen frame...' : 'Saving screenshot to workspace...'}
              </p>
            </div>
          ) : imageDataUrl ? (
            <div className="rounded-xl border border-[var(--vsmart-line)] bg-black/35 p-2 flex items-center justify-center overflow-hidden">
              <img
                src={imageDataUrl}
                alt="Captured screenshot"
                className="max-h-[52vh] w-auto rounded-lg object-contain shadow-lg"
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--vsmart-border)]/55 bg-white/[0.025] p-8 flex flex-col items-center justify-center text-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[var(--vsmart-accent)]/14 border border-[var(--vsmart-border)]/60 flex items-center justify-center">
                <ImagePlus className="w-7 h-7 text-[var(--vsmart-accent)]" />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="text-sm font-semibold text-white">
                  Press Ctrl+V to Paste or Upload a Screenshot
                </h3>
                <p className="text-xs vsmart-text-muted leading-relaxed">
                  Windows पर <span className="text-[var(--vsmart-accent)] font-medium">Win + Shift + S</span> दबाकर स्क्रीनशॉट लें और यहाँ <span className="text-[var(--vsmart-accent)] font-medium">Ctrl + V</span> करें — या नीचे से इमेज चुनें। VSmart Desktop (.exe) पर 1-क्लिक फुल स्क्रीनशॉट अपने आप कैप्चर होता है।
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer transition"
                >
                  <Upload className="w-4 h-4" />
                  Upload Screenshot Image
                </button>
                <button
                  type="button"
                  onClick={onRetake}
                  className="vsmart-btn-soft inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition"
                >
                  <Camera className="w-4 h-4" />
                  Try Capture Again
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Action Bar */}
        <div className="px-6 py-4 border-t border-[var(--vsmart-line)] bg-white/[0.02] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] border border-[var(--vsmart-line)] text-slate-200 cursor-pointer transition"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload / Replace
          </button>

          {imageDataUrl && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] border border-[var(--vsmart-line)] text-slate-100 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => void handleCopyImage()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] border border-[var(--vsmart-line)] text-slate-100 cursor-pointer transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Clipboard className="w-3.5 h-3.5" />}
                {copied ? 'Copied!' : 'Copy Image'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onAttachToChat(imageDataUrl);
                  onClose();
                }}
                className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                Attach to Chat
              </button>
              <button
                type="button"
                onClick={() => {
                  onAnalyzeWithAi(imageDataUrl);
                  onClose();
                }}
                className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Analyze with VSmart AI
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
