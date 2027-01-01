import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Cpu,
  ExternalLink,
  Globe,
  Laptop,
  Loader2,
  RefreshCw,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type { DetectedCodeEditor, DevEnvironmentReport } from '../../shared/types.ts';

export interface EditorChooserModalProps {
  open: boolean;
  mode: 'pre_build' | 'open_existing';
  promptText?: string;
  projectName?: string | null;
  defaultOpenInBrowser?: boolean;
  hasHtmlPreview?: boolean;
  onClose: () => void;
  onConfirmBuild?: (choice: { editorId: string; editorName: string; openInBrowser: boolean }) => void;
  onOpenExistingInStudio?: (projectName: string) => void;
  onOpenExistingInBrowser?: (projectName: string) => void;
  onExternalEditorLaunched?: (result: { ok: boolean; editorName?: string; message: string }) => void;
}

type DesktopEditorBridge = {
  vsmartDesktop?: {
    isElectron?: boolean;
    analyzeDevEnvironment?: (forceRefresh?: boolean) => Promise<DevEnvironmentReport>;
    openProjectInEditor?: (
      projectName: string,
      editorId: string
    ) => Promise<{ ok: boolean; mode?: string; editorName?: string; message: string }>;
  };
};

export function EditorChooserModal({
  open,
  mode,
  promptText = '',
  projectName = null,
  defaultOpenInBrowser = false,
  hasHtmlPreview = true,
  onClose,
  onConfirmBuild,
  onOpenExistingInStudio,
  onOpenExistingInBrowser,
  onExternalEditorLaunched,
}: EditorChooserModalProps) {
  const [report, setReport] = useState<DevEnvironmentReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedEditorId, setSelectedEditorId] = useState<string>('vsmart_code_studio');
  const [openInBrowser, setOpenInBrowser] = useState<boolean>(defaultOpenInBrowser);
  const [launching, setLaunching] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setOpenInBrowser(defaultOpenInBrowser);
  }, [defaultOpenInBrowser, open]);

  const scanEnvironment = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setFeedback(null);
    try {
      const electronWin =
        typeof window !== 'undefined' ? (window as unknown as DesktopEditorBridge) : undefined;
      let data: DevEnvironmentReport | null = null;
      if (electronWin?.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.analyzeDevEnvironment) {
        data = await electronWin.vsmartDesktop.analyzeDevEnvironment(forceRefresh);
      } else {
        const res = await fetch(`/api/system/editors${forceRefresh ? '?refresh=1' : ''}`);
        if (res.ok) {
          data = (await res.json()) as DevEnvironmentReport;
        }
      }
      if (data) {
        setReport(data);
        setSelectedEditorId((prev) =>
          data!.editors.some((e) => e.id === prev) ? prev : data!.editors[0]?.id ?? 'vsmart_code_studio'
        );
      }
    } catch {
      setFeedback({
        ok: false,
        text: 'सिस्टम एनालिसिस लोड नहीं हो सका। आप VSmart AI Code Studio में आगे बढ़ सकते हैं।',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void scanEnvironment(false);
    }
  }, [open, scanEnvironment]);

  if (!open) return null;

  const editors: DetectedCodeEditor[] = report?.editors ?? [
    {
      id: 'vsmart_code_studio',
      name: 'VSmart AI Code Studio',
      shortName: 'Code Studio',
      category: 'builtin',
      badge: 'Built-in + Live Preview',
      description: 'Instant file tree, AI edits, deep audit, and live browser preview inside VSmart.',
      source: 'builtin',
      recommended: true,
    },
  ];

  const externalEditorCount = editors.filter((e) => e.id !== 'vsmart_code_studio').length;
  const selectedEditor = editors.find((e) => e.id === selectedEditorId) ?? editors[0];

  const handleConfirm = async () => {
    if (mode === 'pre_build') {
      onConfirmBuild?.({
        editorId: selectedEditor.id,
        editorName: selectedEditor.name,
        openInBrowser,
      });
      return;
    }

    if (!projectName) return;

    if (selectedEditor.id === 'vsmart_code_studio') {
      onOpenExistingInStudio?.(projectName);
      onClose();
      return;
    }

    setLaunching(true);
    setFeedback(null);
    try {
      const electronWin =
        typeof window !== 'undefined' ? (window as unknown as DesktopEditorBridge) : undefined;
      let result: { ok: boolean; editorName?: string; message: string };
      if (electronWin?.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.openProjectInEditor) {
        result = await electronWin.vsmartDesktop.openProjectInEditor(projectName, selectedEditor.id);
      } else {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/open-editor`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ editorId: selectedEditor.id }),
        });
        result = (await res.json()) as { ok: boolean; editorName?: string; message: string };
      }

      setFeedback({ ok: result.ok, text: result.message });
      onExternalEditorLaunched?.(result);
      if (result.ok) {
        window.setTimeout(() => onClose(), 800);
      }
    } catch {
      setFeedback({ ok: false, text: `${selectedEditor.name} खोलने में समस्या आई।` });
    } finally {
      setLaunching(false);
    }
  };

  const renderCategoryIcon = (category: DetectedCodeEditor['category']) => {
    if (category === 'builtin') return <Sparkles className="w-4 h-4 text-cyan-300" aria-hidden="true" />;
    if (category === 'ai_ide') return <Cpu className="w-4 h-4 text-fuchsia-300" aria-hidden="true" />;
    if (category === 'terminal_editor') return <Terminal className="w-4 h-4 text-emerald-300" aria-hidden="true" />;
    return <Code2 className="w-4 h-4 text-sky-300" aria-hidden="true" />;
  };

  return (
    <div
      className="vsmart-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="editor-chooser-title"
    >
      <div className="vsmart-popover w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--vsmart-line)] bg-white/[0.025]">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[var(--vsmart-accent)]/16 border border-[var(--vsmart-border)]/65 flex items-center justify-center shrink-0">
                <Laptop className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
              </span>
              <div>
                <h2 id="editor-chooser-title" className="text-base font-bold text-white">
                  {mode === 'pre_build'
                    ? 'PC System Analysis — Code Editor चुनें'
                    : `प्रोजेक्ट खोलें: ${projectName ?? ''}`}
                </h2>
                <p className="text-xs text-slate-300">
                  {mode === 'pre_build'
                    ? 'मैंने आपके सिस्टम को एनालाइज़ किया है — बताइए यह प्रोजेक्ट किस Editor में लिखना और खोलना है?'
                    : 'चुनिए कि यह प्रोजेक्ट VSmart Code Studio, PC Code Editor, या Browser में खोलना है।'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void scanEnvironment(true)}
              disabled={loading}
              className="vsmart-btn-soft inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-50"
              title="Re-scan installed PC editors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Re-Scan</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close editor chooser"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Prompt preview in pre_build mode */}
          {mode === 'pre_build' && promptText && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[var(--vsmart-accent)]/12 border border-[var(--vsmart-border)]/50 text-xs text-slate-100">
              <span className="font-semibold text-[var(--vsmart-accent)]">आपका कमांड: </span>
              <span>{promptText}</span>
            </div>
          )}

          {/* Live PC System Specs & Runtimes Strip */}
          <div className="rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold vsmart-text-accent flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
                {loading
                  ? 'आपके PC के Code Editors और Dev Environment की जांच हो रही है...'
                  : report
                    ? `${report.osLabel} (${report.arch}) · ${report.totalRamGb} GB RAM · ${report.cpuCores} Cores`
                    : 'PC Environment Ready'}
              </span>
              {report && (
                <span className="text-[11px] text-emerald-300 font-medium">
                  {editors.length} Editor{editors.length === 1 ? '' : 's'} Ready
                </span>
              )}
            </div>

            {report && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-200">
                {report.runtimes.map((rt) => (
                  <span
                    key={rt.name}
                    className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-[var(--vsmart-line)] text-slate-100"
                  >
                    {rt.name}: {rt.version}
                  </span>
                ))}
                {report.browsers.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 inline-flex items-center gap-1">
                    <Globe className="w-3 h-3" aria-hidden="true" />
                    Browsers: {report.browsers.slice(0, 3).join(', ')}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Detected Editors Grid */}
          <div>
            <p className="text-xs font-semibold text-slate-200 mb-2">
              Code लिखने / खोलने के लिए Editor चुनें:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {editors.map((ed) => {
                const isSelected = selectedEditor.id === ed.id;
                return (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => setSelectedEditorId(ed.id)}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--vsmart-accent)]/14 border-[var(--vsmart-accent)] shadow-[0_0_20px_-8px_var(--vsmart-shadow-a)]'
                        : 'bg-white/[0.03] border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-white/[0.06] border border-[var(--vsmart-line)] flex items-center justify-center shrink-0">
                          {renderCategoryIcon(ed.category)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{ed.name}</div>
                          <div className="text-[10px] font-medium text-[var(--vsmart-accent)]">{ed.badge}</div>
                        </div>
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-[var(--vsmart-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed vsmart-text-muted">{ed.description}</p>
                  </button>
                );
              })}
            </div>

            {externalEditorCount === 0 && !loading && (
              <p className="mt-2.5 text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-400/25 rounded-lg px-3 py-2">
                Tip: अभी Web/Cloud मोड में केवल built-in VSmart AI Code Studio मिला। जब आप VSmart Desktop (.exe) अपने लैपटॉप पर चलाएंगे, तो आपके PC के VS Code, Cursor, Windsurf, Sublime, IntelliJ आदि यहाँ अपने-आप detect हो जाएंगे।
              </p>
            )}
          </div>

          {/* Auto-Open in Browser toggle (pre_build mode) */}
          {mode === 'pre_build' && (
            <label className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-emerald-950/30 border border-emerald-400/30 cursor-pointer">
              <div className="flex items-center gap-2.5 min-w-0">
                <Globe className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-xs font-semibold text-emerald-100">
                    प्रोजेक्ट बनते ही Browser में Live Open करें
                  </div>
                  <div className="text-[11px] text-emerald-200/80">
                    HTML/Web प्रोजेक्ट तैयार होते ही सीधे Chrome / Default Browser में खुल जाएगा।
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={openInBrowser}
                onChange={(e) => setOpenInBrowser(e.target.checked)}
                className="w-4 h-4 accent-cyan-400 cursor-pointer shrink-0"
              />
            </label>
          )}

          {/* Direct Open in Browser shortcut in open_existing mode */}
          {mode === 'open_existing' && projectName && hasHtmlPreview && onOpenExistingInBrowser && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-950/30 border border-emerald-400/30">
              <div className="flex items-center gap-2 text-xs text-emerald-100">
                <Globe className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                <span>क्या आप इस प्रोजेक्ट को सीधे Browser में Live देखना चाहते हैं?</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenExistingInBrowser(projectName);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/25 border border-emerald-300/50 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/35 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Browser में खोलें</span>
              </button>
            </div>
          )}

          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs border ${
                feedback.ok
                  ? 'bg-emerald-950/40 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-950/40 border-rose-400/40 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[var(--vsmart-line)] bg-white/[0.02]">
          <button
            type="button"
            onClick={onClose}
            className="vsmart-btn-soft px-4 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer"
          >
            रद्द करें
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={launching}
            className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-xl text-white transition-all cursor-pointer disabled:opacity-50"
          >
            {launching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {mode === 'pre_build'
                ? `${selectedEditor.shortName} में बनाना शुरू करें`
                : `${selectedEditor.shortName} में खोलें`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
