import { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Check, X } from 'lucide-react';
import type { SystemAppItem } from './SystemAppsModal.tsx';
import {
  ICON_GRADIENT_OPTIONS,
  ICON_PRESET_OPTIONS,
  getGradientTileClass,
  getPresetIconComponent,
  getSmartBrandStyle,
  readAndResizeIconFile,
  type CustomAppIconEntry,
} from '../services/appIcons.ts';

interface AppIconPickerModalProps {
  app: SystemAppItem | null;
  currentEntry?: CustomAppIconEntry | null;
  onSave: (appId: string, entry: CustomAppIconEntry) => void;
  onReset: (appId: string) => void;
  onClose: () => void;
}

export function AppIconPickerModal({
  app,
  currentEntry = null,
  onSave,
  onReset,
  onClose,
}: AppIconPickerModalProps) {
  const smartDefault = app ? getSmartBrandStyle(app.name, app.category) : { presetId: 'app', gradientId: 'electric-cyan' };

  const [mode, setMode] = useState<'preset' | 'image'>('preset');
  const [presetId, setPresetId] = useState<string>(smartDefault.presetId);
  const [gradientId, setGradientId] = useState<string>(smartDefault.gradientId);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!app) return;
    const def = getSmartBrandStyle(app.name, app.category);
    if (currentEntry?.type === 'image') {
      setMode('image');
      setImageDataUrl(currentEntry.dataUrl);
      setPresetId(def.presetId);
      setGradientId(def.gradientId);
    } else if (currentEntry?.type === 'preset') {
      setMode('preset');
      setPresetId(currentEntry.presetId);
      setGradientId(currentEntry.gradientId);
      setImageDataUrl(null);
    } else {
      setMode('preset');
      setPresetId(def.presetId);
      setGradientId(def.gradientId);
      setImageDataUrl(null);
    }
    setUploadError(null);
  }, [app, currentEntry]);

  useEffect(() => {
    if (!app) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app, onClose]);

  if (!app) return null;

  const PreviewIcon = getPresetIconComponent(presetId);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const dataUrl = await readAndResizeIconFile(file);
      setImageDataUrl(dataUrl);
      setMode('image');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'इमेज अपलोड नहीं हो पाई।');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    if (mode === 'image' && imageDataUrl) {
      onSave(app.id, { type: 'image', dataUrl: imageDataUrl });
    } else {
      onSave(app.id, { type: 'preset', presetId, gradientId });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Change icon for ${app.name}`}
      onClick={onClose}
    >
      <div
        className="holo-neon-card w-full max-w-md rounded-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="vsmart-header-bg flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--vsmart-line)]">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white font-display truncate">
              Change Icon
            </h2>
            <p className="text-[11px] vsmart-text-muted truncate">{app.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close icon picker"
            className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Dock Preview + Upload Action */}
          <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-line)]">
            <div
              className={`holo-mac-icon w-14 h-14 rounded-[18px] border flex items-center justify-center shrink-0 ${
                mode === 'image' && imageDataUrl
                  ? 'bg-[var(--vsmart-surface-elevated)] border-[var(--vsmart-border)]'
                  : getGradientTileClass(gradientId)
              }`}
            >
              {mode === 'image' && imageDataUrl ? (
                <img
                  src={imageDataUrl}
                  alt={app.name}
                  className="w-10 h-10 object-contain rounded-lg relative z-10"
                />
              ) : (
                <PreviewIcon className="w-7 h-7 text-white drop-shadow-[0_1px_2px_rgba(2,6,23,0.55)]" />
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              <div className="text-xs font-semibold text-white truncate">
                {mode === 'image' && imageDataUrl ? 'Custom Image Selected' : 'Preset Neon Icon'}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.ico,.svg,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleFileChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50"
                >
                  <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{uploading ? 'Loading...' : 'Upload Image'}</span>
                </button>
              </div>
              {uploadError && (
                <p className="text-[11px] text-rose-300">{uploadError}</p>
              )}
            </div>
          </div>

          {/* Preset Icon Grid */}
          <div>
            <div className="text-[11px] font-semibold vsmart-text-muted mb-2">
              Choose Icon
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {ICON_PRESET_OPTIONS.map((opt) => {
                const Icon = opt.Icon;
                const active = mode === 'preset' && presetId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.label}
                    aria-label={opt.label}
                    aria-pressed={active}
                    onClick={() => {
                      setPresetId(opt.id);
                      setMode('preset');
                    }}
                    className={`h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                      active
                        ? 'vsmart-chip-active text-white scale-105'
                        : 'bg-[var(--vsmart-surface-soft)] border-[var(--vsmart-line)] text-slate-300 hover:text-white hover:border-[var(--vsmart-border)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Neon Gradient Color Swatches */}
          <div>
            <div className="text-[11px] font-semibold vsmart-text-muted mb-2">
              Tile Color
            </div>
            <div className="grid grid-cols-8 gap-2">
              {ICON_GRADIENT_OPTIONS.map((grad) => {
                const active = mode === 'preset' && gradientId === grad.id;
                return (
                  <button
                    key={grad.id}
                    type="button"
                    title={grad.label}
                    aria-label={grad.label}
                    aria-pressed={active}
                    onClick={() => {
                      setGradientId(grad.id);
                      setMode('preset');
                    }}
                    className={`h-7 rounded-lg transition-all cursor-pointer ${grad.swatchClass} ${
                      active
                        ? 'ring-2 ring-white scale-105 shadow-[0_0_12px_rgba(255,255,255,0.5)]'
                        : 'opacity-75 hover:opacity-100 hover:scale-105'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-[var(--vsmart-line)] bg-[var(--vsmart-surface-soft)]">
          {currentEntry ? (
            <button
              type="button"
              onClick={() => {
                onReset(app.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Default</span>
            </button>
          ) : (
            <span className="text-[11px] vsmart-text-muted">PNG / JPG / SVG / ICO</span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold text-white transition-all cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Icon</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
