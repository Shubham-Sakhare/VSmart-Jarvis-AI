import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  KeyRound,
  Laptop,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Unlink,
  Volume2,
} from 'lucide-react';
import type {
  AppSettings,
  DesktopUpdateState,
  HardwareProfile,
  OllamaModelInfo,
  TTSSettings,
  VoiceSettings,
} from '../../shared/types.ts';
import { STUDIO_VOICE_OPTIONS } from '../services/ttsEngine.ts';
import { applyVoicePreset, detectMatchingPreset, VOICE_PRESETS } from '../services/voicePresets.ts';
import { UI_THEME_OPTIONS, type VsmartUiTheme } from '../services/uiTheme.ts';
import type { ClientLicenseStatus } from './LicenseGateModal.tsx';
import { BackupRestoreSection } from './BackupRestoreSection.tsx';
import { GeminiApiKeySection } from './GeminiApiKeySection.tsx';
import { getDesktopUpdaterBridge } from './UpdateNotificationBanner.tsx';

interface SoftwareUpdateStatusClient {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  feedConfigured: boolean;
  releaseNotes?: string;
  downloadUrl?: string;
  checkedAt: string;
  message: string;
}

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onTestTTS: (ttsOverride: TTSSettings) => void;
  licenseStatus?: ClientLicenseStatus | null;
  onRefreshLicenseStatus?: () => Promise<void>;
  onOpenLicensePreview?: () => void;
  onOpenOnboarding?: () => void;
  uiTheme?: VsmartUiTheme;
  onChangeUiTheme?: (theme: VsmartUiTheme) => void;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onTestTTS,
  licenseStatus,
  onRefreshLicenseStatus,
  onOpenLicensePreview,
  onOpenOnboarding,
  uiTheme = 'cyber_cyan',
  onChangeUiTheme,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [ollamaInfo, setOllamaInfo] = useState<{
    reachable: boolean;
    models: OllamaModelInfo[];
    error?: string;
  } | null>(null);
  const [hardware, setHardware] = useState<HardwareProfile | null>(null);
  const [checkingOllama, setCheckingOllama] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Commercial License & 1-Laptop Hardware Lock controls
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [licenseEmailInput, setLicenseEmailInput] = useState(licenseStatus?.license?.customerEmail ?? '');
  const [demoCustomerEmail, setDemoCustomerEmail] = useState('');
  const [demoPlan, setDemoPlan] = useState<'standard' | 'pro' | 'lifetime'>('pro');
  const [issuedDemoKey, setIssuedDemoKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [licenseBusy, setLicenseBusy] = useState(false);
  const [licenseFeedback, setLicenseFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [updateStatus, setUpdateStatus] = useState<SoftwareUpdateStatusClient | null>(null);
  const [desktopUpdate, setDesktopUpdate] = useState<DesktopUpdateState | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    const bridge = getDesktopUpdaterBridge();
    if (!bridge) return;
    let active = true;
    void bridge.getUpdateStatus?.().then((initial) => {
      if (active && initial) setDesktopUpdate(initial);
    });
    const unsub = bridge.onUpdateEvent?.((next) => {
      if (active && next) setDesktopUpdate(next);
    });
    return () => {
      active = false;
      unsub?.();
    };
  }, []);

  const handleCheckUpdates = useCallback(async () => {
    setCheckingUpdate(true);
    try {
      const bridge = getDesktopUpdaterBridge();
      if (bridge?.checkForUpdates) {
        const state = await bridge.checkForUpdates();
        if (state) setDesktopUpdate(state);
        if (state?.supported) return;
      }
      const res = await fetch('/api/system/updates');
      if (res.ok) {
        setUpdateStatus((await res.json()) as SoftwareUpdateStatusClient);
      }
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  const handleDownloadDesktopUpdate = useCallback(async () => {
    const bridge = getDesktopUpdaterBridge();
    if (!bridge?.downloadUpdate) return;
    const state = await bridge.downloadUpdate();
    if (state) setDesktopUpdate(state);
  }, []);

  const handleInstallDesktopUpdate = useCallback(async () => {
    const bridge = getDesktopUpdaterBridge();
    if (!bridge?.installUpdate) return;
    await bridge.installUpdate();
  }, []);

  const handleIssueDemoKey = useCallback(async () => {
    const email = demoCustomerEmail.trim();
    if (!email || licenseBusy) return;
    setLicenseBusy(true);
    setLicenseFeedback(null);
    try {
      const res = await fetch('/api/license/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerEmail: email, plan: demoPlan }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        license?: { licenseKey: string };
        error?: string;
      };
      if (res.ok && data.license?.licenseKey) {
        setIssuedDemoKey(data.license.licenseKey);
        setLicenseKeyInput(data.license.licenseKey);
        setLicenseFeedback({
          ok: true,
          text: `Generated 1-laptop key: ${data.license.licenseKey}`,
        });
      } else {
        setLicenseFeedback({ ok: false, text: data.error || 'Could not generate license key.' });
      }
    } finally {
      setLicenseBusy(false);
    }
  }, [demoCustomerEmail, demoPlan, licenseBusy]);

  const handleActivateLicenseFromSettings = useCallback(async () => {
    const key = licenseKeyInput.trim().toUpperCase();
    const email = licenseEmailInput.trim().toLowerCase();
    if (!key || licenseBusy) return;
    setLicenseBusy(true);
    setLicenseFeedback(null);
    try {
      const desktop = (
        window as unknown as {
          vsmartDesktop?: {
            isElectron?: boolean;
            activateLicense?: (
              licenseKey: string,
              email?: string
            ) => Promise<{ ok: boolean; error?: string }>;
          };
        }
      ).vsmartDesktop;

      if (desktop?.isElectron && desktop.activateLicense) {
        const result = await desktop.activateLicense(key, email || undefined);
        if (result.ok) {
          setLicenseFeedback({ ok: true, text: 'यह लैपटॉप सफलतापूर्वक Activate हो गया है!' });
          await onRefreshLicenseStatus?.();
        } else {
          setLicenseFeedback({ ok: false, text: result.error || 'Activation failed.' });
        }
        return;
      }

      const res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: key, ...(email ? { email } : {}) }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        setLicenseFeedback({ ok: true, text: 'यह लैपटॉप सफलतापूर्वक Activate हो गया है!' });
        await onRefreshLicenseStatus?.();
      } else {
        setLicenseFeedback({ ok: false, text: data.error || 'Activation failed.' });
      }
    } finally {
      setLicenseBusy(false);
    }
  }, [licenseKeyInput, licenseEmailInput, licenseBusy, onRefreshLicenseStatus]);

  const handleDeactivateLaptop = useCallback(async () => {
    if (licenseBusy) return;
    setLicenseBusy(true);
    setLicenseFeedback(null);
    try {
      const desktop = (
        window as unknown as {
          vsmartDesktop?: {
            isElectron?: boolean;
            deactivateLicense?: () => Promise<{ ok: boolean; message?: string }>;
          };
        }
      ).vsmartDesktop;

      if (desktop?.isElectron && desktop.deactivateLicense) {
        const data = await desktop.deactivateLicense();
        setLicenseFeedback({
          ok: Boolean(data.ok),
          text: data.message || 'Device deactivated.',
        });
        await onRefreshLicenseStatus?.();
        return;
      }

      const res = await fetch('/api/license/deactivate', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      setLicenseFeedback({
        ok: Boolean(data.ok),
        text: data.message || 'Device deactivated.',
      });
      await onRefreshLicenseStatus?.();
    } finally {
      setLicenseBusy(false);
    }
  }, [licenseBusy, onRefreshLicenseStatus]);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const checkOllama = async (urlOverride?: string) => {
    setCheckingOllama(true);
    try {
      const target = urlOverride ?? draft.ai.ollamaUrl;
      const res = await fetch(`/api/ollama/status?url=${encodeURIComponent(target)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          ollama: { reachable: boolean; models: OllamaModelInfo[]; error?: string };
          hardware: HardwareProfile;
        };
        setOllamaInfo(data.ollama);
        setHardware(data.hardware);
      }
    } finally {
      setCheckingOllama(false);
    }
  };

  useEffect(() => {
    void checkOllama();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <form onSubmit={handleSave} className="max-w-4xl mx-auto space-y-6 pb-8">
        <div className="rounded-2xl holo-neon-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white font-display">Assistant Configuration</h1>
            <p className="text-sm vsmart-text-muted mt-1">
              Configure neon theme, AI orchestration (Gemini / Local Ollama), VAD voice pipeline, wake word, and speech synthesis.
            </p>
          </div>
          <button
            type="submit"
            className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl text-white transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savedNotice ? 'Saved' : 'Save Settings'}</span>
          </button>
        </div>

        {/* Local Gemini API Key Setup (saved in AppData/.env, applies immediately) */}
        <GeminiApiKeySection />

        {/* Neon Color Theme Switcher */}
        {onChangeUiTheme && (
          <section className="p-5 rounded-2xl holo-neon-card space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-white font-display flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
                  <span>Neon Glossy Theme</span>
                </h2>
                <p className="text-xs vsmart-text-muted mt-0.5">
                  Instantly switch the entire dashboard glass aura and glowing rims.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {(['single', 'gradient'] as const).map((groupKey) => {
                const items = UI_THEME_OPTIONS.filter((opt) => opt.category === groupKey);
                return (
                  <div key={groupKey}>
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      {groupKey === 'single' ? `Single Neon (${items.length})` : `Gradient Combos (${items.length})`}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {items.map((opt) => {
                        const selected = uiTheme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeUiTheme(opt.id)}
                            aria-pressed={selected}
                            aria-label={`Select ${opt.label} theme`}
                            className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              selected
                                ? 'bg-white/10 border-[var(--vsmart-border)] shadow-[0_0_20px_-6px_var(--vsmart-shadow-a)]'
                                : 'bg-white/[0.025] border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] hover:bg-white/[0.06]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-8 h-8 rounded-lg shrink-0 border border-white/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] ${opt.swatchClass}`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-white truncate">{opt.label}</span>
                                {selected && (
                                  <Check className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
                                )}
                              </div>
                              <p className="text-[10px] text-slate-300/80 truncate mt-0.5">{opt.subtitle}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 1: AI Brain & Ollama Hardware Advisor */}
        <section className="p-5 rounded-2xl holo-neon-card space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-100">01. AI Brain & Model Selection</h2>
            <button
              type="button"
              onClick={() => void checkOllama()}
              disabled={checkingOllama}
              className="inline-flex items-center gap-1.5 text-xs font-semibold vsmart-text-accent hover:text-white cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingOllama ? 'animate-spin' : ''}`} />
              <span>Probe Ollama</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium vsmart-text-muted">Primary AI Provider</span>
              <select
                value={draft.ai.provider}
                onChange={(e) =>
                  setDraft({ ...draft, ai: { ...draft.ai, provider: e.target.value as 'gemini' | 'ollama' } })
                }
                className="vsmart-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
              >
                <option value="gemini">Gemini Cloud Brain (Streaming + Tools + Vision)</option>
                <option value="ollama">Local Ollama Server</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium vsmart-text-muted">Reasoning Speed vs Depth</span>
              <select
                value={draft.ai.thinkingDepth}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    ai: { ...draft.ai, thinkingDepth: e.target.value as 'low' | 'medium' | 'high' },
                  })
                }
                className="vsmart-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
              >
                <option value="low">Low Latency (Recommended for Voice)</option>
                <option value="medium">Balanced Multi-Step Reasoning</option>
                <option value="high">Deep Reasoning (Complex Code &amp; Analysis)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium vsmart-text-muted">Local Ollama URL</span>
              <input
                type="text"
                value={draft.ai.ollamaUrl}
                onChange={(e) => setDraft({ ...draft, ai: { ...draft.ai, ollamaUrl: e.target.value } })}
                className="vsmart-input w-full px-3 py-2 text-xs font-mono rounded-xl"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium vsmart-text-muted">Ollama Model</span>
              {ollamaInfo?.models && ollamaInfo.models.length > 0 ? (
                <select
                  value={draft.ai.ollamaModel}
                  onChange={(e) => setDraft({ ...draft, ai: { ...draft.ai, ollamaModel: e.target.value } })}
                  className="vsmart-input w-full px-3 py-2 text-xs font-mono rounded-xl cursor-pointer"
                >
                  {ollamaInfo.models.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name} ({m.sizeFormatted})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={draft.ai.ollamaModel}
                  onChange={(e) => setDraft({ ...draft, ai: { ...draft.ai, ollamaModel: e.target.value } })}
                  className="vsmart-input w-full px-3 py-2 text-xs font-mono rounded-xl"
                />
              )}
            </label>
          </div>

          {ollamaInfo && (
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  Ollama Connectivity: {ollamaInfo.reachable ? 'Connected' : 'Not Reachable'}
                </span>
                {hardware && (
                  <span className="font-mono tabular-nums vsmart-text-muted">
                    Host RAM: {hardware.totalRamGb} GB ({hardware.freeRamGb} GB free) · {hardware.cpuCores} cores
                  </span>
                )}
              </div>
              {ollamaInfo.error && <p className="text-amber-300">{ollamaInfo.error}</p>}
              {hardware && (
                <div className="pt-2 border-t border-[var(--vsmart-line)] space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-200 font-semibold">
                    <Cpu className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" />
                    <span>Hardware Model Recommendations</span>
                  </div>
                  {hardware.recommendedModels.map((rec) => (
                    <p key={rec.name} className="vsmart-text-muted">
                      <span className="font-mono text-white">{rec.name}</span> — {rec.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Section 2: Voice Recognition & VAD */}
        <section className="p-5 rounded-2xl holo-neon-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">02. Voice Activity Detection &amp; Multilingual STT</h2>
            <span className="text-xs font-mono vsmart-text-muted">
              Active preset:{' '}
              <span className="text-[var(--vsmart-accent)] font-semibold">
                {VOICE_PRESETS.find((p) => p.id === (draft.voice.voicePreset ?? 'standard'))?.label ?? 'Custom'}
              </span>
            </span>
          </div>

          {/* Acoustic & Accent Presets */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium vsmart-text-muted">Acoustic &amp; Accent Preset</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {VOICE_PRESETS.map((preset) => {
                const isSelected = draft.voice.voicePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        voice: applyVoicePreset(draft.voice, preset.id),
                      })
                    }
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--vsmart-accent)]/12 border-[var(--vsmart-accent)]/70 text-white shadow-[0_0_20px_-8px_var(--vsmart-shadow-a)]'
                        : 'bg-white/[0.025] border-[var(--vsmart-line)] text-slate-300 hover:bg-white/[0.05] hover:border-[var(--vsmart-border)]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">{preset.label}</div>
                    <p className="text-[11px] vsmart-text-muted mt-1 leading-relaxed">
                      {preset.description}
                    </p>
                    <div className="mt-2 text-[11px] font-mono tabular-nums text-[var(--vsmart-accent)]">
                      VAD {preset.patch.vadSensitivity.toFixed(3)} · {preset.patch.silenceTimeoutMs}ms · {preset.patch.highPassCutoffHz}Hz
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Recognition Language</span>
              <select
                value={draft.voice.language}
                onChange={(e) => {
                  const nextVoice: VoiceSettings = {
                    ...draft.voice,
                    language: e.target.value as AppSettings['voice']['language'],
                  };
                  nextVoice.voicePreset = detectMatchingPreset(nextVoice);
                  setDraft({ ...draft, voice: nextVoice });
                }}
                className="vsmart-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
              >
                <option value="auto">Auto (Indian English / Hinglish / Hindi / Marathi)</option>
                <option value="en-IN">Indian English (en-IN)</option>
                <option value="hi-IN">Hindi (hi-IN)</option>
                <option value="mr-IN">Marathi (mr-IN)</option>
                <option value="hinglish">Hinglish Conversational</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium vsmart-text-muted">Silence Wait Before Submit</span>
                <span className="font-mono tabular-nums text-white">{draft.voice.silenceTimeoutMs} ms</span>
              </div>
              <input
                type="range"
                min={600}
                max={2400}
                step={50}
                value={draft.voice.silenceTimeoutMs}
                onChange={(e) => {
                  const nextVoice: VoiceSettings = {
                    ...draft.voice,
                    silenceTimeoutMs: Number(e.target.value),
                  };
                  nextVoice.voicePreset = detectMatchingPreset(nextVoice);
                  setDraft({ ...draft, voice: nextVoice });
                }}
                className="w-full accent-[var(--vsmart-accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium vsmart-text-muted">Mic VAD Sensitivity Threshold</span>
                <span className="font-mono tabular-nums text-white">{draft.voice.vadSensitivity.toFixed(3)}</span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.18}
                step={0.002}
                value={draft.voice.vadSensitivity}
                onChange={(e) => {
                  const nextVoice: VoiceSettings = {
                    ...draft.voice,
                    vadSensitivity: Number(e.target.value),
                  };
                  nextVoice.voicePreset = detectMatchingPreset(nextVoice);
                  setDraft({ ...draft, voice: nextVoice });
                }}
                className="w-full accent-[var(--vsmart-accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium vsmart-text-muted">High-Pass Noise Filter Cutoff</span>
                <span className="font-mono tabular-nums text-white">{draft.voice.highPassCutoffHz ?? 85} Hz</span>
              </div>
              <input
                type="range"
                min={60}
                max={160}
                step={5}
                value={draft.voice.highPassCutoffHz ?? 85}
                onChange={(e) => {
                  const nextVoice: VoiceSettings = {
                    ...draft.voice,
                    highPassCutoffHz: Number(e.target.value),
                  };
                  nextVoice.voicePreset = detectMatchingPreset(nextVoice);
                  setDraft({ ...draft, voice: nextVoice });
                }}
                className="w-full accent-[var(--vsmart-accent)]"
              />
            </label>

            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-medium vsmart-text-muted">Wake Word Phrase</span>
              <input
                type="text"
                value={draft.voice.wakeWordPhrase}
                onChange={(e) =>
                  setDraft({ ...draft, voice: { ...draft.voice, wakeWordPhrase: e.target.value } })
                }
                className="vsmart-input w-full px-3 py-2 text-xs rounded-xl"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {[
              {
                key: 'wakeWordEnabled' as const,
                label: 'Enable Hands-Free Wake Word Standby',
              },
              {
                key: 'bargeInEnabled' as const,
                label: 'Interrupt TTS Immediately When I Speak (Barge-in)',
              },
              {
                key: 'noiseSuppression' as const,
                label: 'Enable High-Pass Filter & Noise Suppression',
              },
              {
                key: 'highAccuracyStt' as const,
                label: 'High-Accuracy Server Audio Transcription on Speech End',
              },
              {
                key: 'privacyMuted' as const,
                label: 'Privacy Mute (Disable Microphone Capture)',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)]/60 text-xs text-slate-200 cursor-pointer transition-colors"
              >
                <input
                  type="checkbox"
                  checked={draft.voice[item.key]}
                  onChange={(e) => {
                    const nextVoice: VoiceSettings = {
                      ...draft.voice,
                      [item.key]: e.target.checked,
                    };
                    if (item.key === 'noiseSuppression' || item.key === 'highAccuracyStt') {
                      nextVoice.voicePreset = detectMatchingPreset(nextVoice);
                    }
                    setDraft({ ...draft, voice: nextVoice });
                  }}
                  className="accent-[var(--vsmart-accent)]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </section>

        {/* Section 3: Natural TTS */}
        <section className="p-5 rounded-2xl holo-neon-card space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-white">03. Natural Voice Response (TTS)</h2>
            <button
              type="button"
              onClick={() => onTestTTS(draft.tts)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold vsmart-text-accent hover:text-white cursor-pointer transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Test Voice</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium vsmart-text-muted">TTS Engine</span>
              <select
                value={draft.tts.engine}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    tts: { ...draft.tts, engine: e.target.value as 'gemini' | 'browser' },
                  })
                }
                className="vsmart-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
              >
                <option value="gemini">Gemini Indian Studio Vocal (Streaming PCM/WAV)</option>
                <option value="browser">Instant Browser Indian Voice (en-IN / hi-IN)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium vsmart-text-muted">Studio Voice Persona</span>
              <select
                value={draft.tts.voiceName}
                onChange={(e) => setDraft({ ...draft, tts: { ...draft.tts, voiceName: e.target.value } })}
                className="vsmart-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
              >
                {STUDIO_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="settings-speech-rate" className="font-medium vsmart-text-muted">Speaking Rate</label>
                <span className="font-mono tabular-nums text-white">{draft.tts.speechRate.toFixed(2)}x</span>
              </div>
              <input
                id="settings-speech-rate"
                type="range"
                min={0.75}
                max={1.45}
                step={0.05}
                value={draft.tts.speechRate}
                onChange={(e) =>
                  setDraft({ ...draft, tts: { ...draft.tts, speechRate: Number(e.target.value) } })
                }
                className="w-full accent-[var(--vsmart-accent)]"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.tts.autoSpeak}
              onChange={(e) => setDraft({ ...draft, tts: { ...draft.tts, autoSpeak: e.target.checked } })}
              className="accent-[var(--vsmart-accent)]"
            />
            <span>Start speaking automatically as responses stream in</span>
          </label>
        </section>

        {/* Section 4: Desktop & System Tray */}
        <section className="p-5 rounded-2xl holo-neon-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">04. Desktop &amp; System Tray</h2>
              <p className="text-xs text-slate-400 mt-1">
                Keep VSmart AI active in the background with Show and Quit tray menu actions when running in Electron Desktop mode.
              </p>
            </div>
            {typeof window !== 'undefined' &&
              (window as unknown as { vsmartDesktop?: { isElectron?: boolean; hideToTray?: () => Promise<unknown> } })
                .vsmartDesktop?.isElectron && (
                <button
                  type="button"
                  onClick={() => {
                    const desktop = (window as unknown as { vsmartDesktop?: { hideToTray?: () => Promise<unknown> } })
                      .vsmartDesktop;
                    void desktop?.hideToTray?.();
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Minimize to Tray Now
                </button>
              )}
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.desktop?.minimizeToTray ?? false}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  desktop: { ...draft.desktop, minimizeToTray: e.target.checked },
                })
              }
              className="accent-[var(--vsmart-accent)]"
            />
            <span>Minimize to system tray on window close (keeps wake word and background tasks active)</span>
          </label>
        </section>

        {/* Section 5: Commercial License, 1-Laptop Hardware Lock & .EXE Distribution */}
        <section className="p-5 rounded-2xl holo-neon-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
                <span>05. Commercial License, 1-Laptop Lock &amp; .EXE Distribution</span>
              </h2>
              <p className="text-xs vsmart-text-muted mt-1">
                Bind each paid License Key strictly to 1 laptop hardware ID, connect to your live website backend, or test the buyer activation screen.
              </p>
            </div>
            {onOpenLicensePreview && (
              <button
                type="button"
                onClick={onOpenLicensePreview}
                className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer shrink-0"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Preview Lock Screen</span>
              </button>
            )}
          </div>

          {licenseStatus && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] space-y-1">
                <div className="text-[11px] vsmart-text-muted flex items-center gap-1.5">
                  <Laptop className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
                  <span>This Laptop Hardware ID</span>
                </div>
                <div className="font-mono text-[11px] vsmart-text-accent break-all">
                  {licenseStatus.machineId}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] space-y-1">
                <div className="text-[11px] vsmart-text-muted">Activation Status</div>
                <div
                  className={`font-semibold ${
                    licenseStatus.activated ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {licenseStatus.activated
                    ? `Active (${licenseStatus.license?.plan?.toUpperCase() ?? 'PRO'})`
                    : 'Not Activated Yet'}
                </div>
                {licenseStatus.license?.maskedKey && (
                  <div className="font-mono text-[10px] vsmart-text-muted">
                    {licenseStatus.license.maskedKey}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] space-y-1">
                <div className="text-[11px] vsmart-text-muted">License Server Mode</div>
                <div className="font-semibold text-white">
                  {licenseStatus.provider === 'vtech_wp'
                    ? 'VTechEasy WordPress (Live)'
                    : licenseStatus.mode === 'remote'
                      ? 'Live Website Backend'
                      : 'Local Test Authority'}
                </div>
                <div className="text-[10px] vsmart-text-muted">
                  {licenseStatus.licenseRequired
                    ? 'Startup Gate Enforced (.exe)'
                    : 'Unlocked in Web Preview'}
                </div>
              </div>
            </div>
          )}

          {/* Activate or Deactivate This Laptop */}
          <div className="p-3.5 rounded-xl bg-white/[0.025] border border-[var(--vsmart-line)] space-y-3">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
              <span>Activate / Transfer License on This Laptop</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="email"
                value={licenseEmailInput}
                onChange={(e) => setLicenseEmailInput(e.target.value)}
                placeholder="VTechEasy Email (e.g. you@gmail.com)"
                className="vsmart-input w-full sm:w-auto sm:flex-1 min-w-0 sm:min-w-[190px] px-3 py-2 text-xs rounded-xl"
              />
              <input
                type="text"
                value={licenseKeyInput}
                onChange={(e) => setLicenseKeyInput(e.target.value.toUpperCase())}
                placeholder="D94D-E66D-99D8-C74C"
                className="vsmart-input w-full sm:w-auto sm:flex-1 min-w-0 sm:min-w-[200px] px-3 py-2 text-xs font-mono uppercase rounded-xl"
              />
              <button
                type="button"
                disabled={!licenseKeyInput.trim() || licenseBusy}
                onClick={() => void handleActivateLicenseFromSettings()}
                className="holo-gloss-btn vsmart-btn-primary px-4 py-2 text-xs font-semibold rounded-xl text-white transition-all cursor-pointer disabled:opacity-45"
              >
                Activate Laptop
              </button>
              {licenseStatus?.activated && (
                <button
                  type="button"
                  disabled={licenseBusy}
                  onClick={() => void handleDeactivateLaptop()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 hover:bg-rose-500/25 transition-colors cursor-pointer disabled:opacity-45"
                >
                  <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Deactivate Laptop</span>
                </button>
              )}
            </div>
          </div>

          {/* Local Test Key Generator (mirrors your live site payment webhook) */}
          {licenseStatus?.mode === 'local' && (
            <div className="p-3.5 rounded-xl bg-white/[0.025] border border-[var(--vsmart-line)] space-y-3">
              <div>
                <div className="text-xs font-semibold text-white">
                  Test License Key Generator (Simulates Live Website Payment Webhook)
                </div>
                <p className="text-[11px] vsmart-text-muted mt-0.5">
                  Generate a real cryptographically random <code className="text-[var(--vsmart-accent)]">VSMART-XXXX-XXXX-XXXX</code> key to test 1-laptop activation right now.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="email"
                  value={demoCustomerEmail}
                  onChange={(e) => setDemoCustomerEmail(e.target.value)}
                  placeholder="buyer@example.com"
                  className="vsmart-input w-full sm:w-auto sm:flex-1 min-w-0 sm:min-w-[190px] px-3 py-2 text-xs rounded-xl"
                />
                <select
                  value={demoPlan}
                  onChange={(e) => setDemoPlan(e.target.value as 'standard' | 'pro' | 'lifetime')}
                  className="vsmart-input px-3 py-2 text-xs rounded-xl cursor-pointer"
                >
                  <option value="standard">Standard (1 Year)</option>
                  <option value="pro">Pro (1 Year)</option>
                  <option value="lifetime">Lifetime</option>
                </select>
                <button
                  type="button"
                  disabled={!demoCustomerEmail.trim() || licenseBusy}
                  onClick={() => void handleIssueDemoKey()}
                  className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Generate Key</span>
                </button>
              </div>

              {issuedDemoKey && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-xs">
                  <span className="font-mono font-bold text-emerald-200">{issuedDemoKey}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard) {
                        void navigator.clipboard.writeText(issuedDemoKey);
                        setCopiedKey(true);
                        window.setTimeout(() => setCopiedKey(false), 1500);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-emerald-200 hover:text-white cursor-pointer"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {licenseFeedback && (
            <div
              role="status"
              className={`px-3.5 py-2 rounded-xl text-xs border ${
                licenseFeedback.ok
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-950/45 border-rose-500/45 text-rose-200'
              }`}
            >
              {licenseFeedback.text}
            </div>
          )}
        </section>

        {/* Section 6: Software Auto-Updater & First-Run Setup Wizard */}
        <section className="p-5 rounded-2xl holo-neon-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
                <span>06. Software Updates &amp; Setup Wizard</span>
              </h2>
              <p className="text-xs vsmart-text-muted mt-1">
                Check for the latest VSmart Desktop (.exe) release or re-run the guided 3-step buyer onboarding wizard anytime.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenOnboarding && (
                <button
                  type="button"
                  onClick={onOpenOnboarding}
                  className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
                  <span>Launch Setup Wizard</span>
                </button>
              )}
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={() => void handleCheckUpdates()}
                className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{checkingUpdate ? 'Checking...' : 'Check for Updates'}</span>
              </button>
            </div>
          </div>

          {desktopUpdate?.supported && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                desktopUpdate.phase === 'available' || desktopUpdate.phase === 'downloaded'
                  ? 'bg-[var(--vsmart-accent)]/10 border-[var(--vsmart-border)] text-white'
                  : desktopUpdate.phase === 'error'
                    ? 'bg-rose-950/35 border-rose-500/40 text-rose-100'
                    : 'bg-white/[0.03] border-[var(--vsmart-line)] text-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  Installed: v{desktopUpdate.currentVersion}
                  {desktopUpdate.latestVersion ? ` · Latest: v${desktopUpdate.latestVersion}` : ''}
                </span>
                {desktopUpdate.phase === 'available' && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadDesktopUpdate()}
                    className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-white font-semibold transition-all cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download v{desktopUpdate.latestVersion}
                  </button>
                )}
                {desktopUpdate.phase === 'downloaded' && (
                  <button
                    type="button"
                    onClick={() => void handleInstallDesktopUpdate()}
                    className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-white font-semibold transition-all cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    Restart &amp; Install
                  </button>
                )}
              </div>
              <p className="text-slate-300">{desktopUpdate.message}</p>
              {desktopUpdate.phase === 'downloading' && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10 border border-[var(--vsmart-line)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--vsmart-accent)] via-[var(--vsmart-accent-2)] to-[var(--vsmart-accent-3)] transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, desktopUpdate.progressPercent ?? 0))}%` }}
                  />
                </div>
              )}
              {desktopUpdate.releaseNotes && (
                <p className="text-[11px] vsmart-text-muted whitespace-pre-wrap border-t border-[var(--vsmart-line)] pt-2">
                  {desktopUpdate.releaseNotes}
                </p>
              )}
            </div>
          )}

          {updateStatus && !desktopUpdate?.supported && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                updateStatus.updateAvailable
                  ? 'bg-[var(--vsmart-accent)]/10 border-[var(--vsmart-border)] text-white'
                  : 'bg-white/[0.03] border-[var(--vsmart-line)] text-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  Installed: v{updateStatus.currentVersion} · Latest: v{updateStatus.latestVersion}
                </span>
                {updateStatus.updateAvailable && updateStatus.downloadUrl && (
                  <a
                    href={updateStatus.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-white font-semibold transition-all"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download v{updateStatus.latestVersion}
                  </a>
                )}
              </div>
              <p className="text-slate-300">{updateStatus.message}</p>
              {updateStatus.releaseNotes && (
                <p className="text-[11px] vsmart-text-muted whitespace-pre-wrap border-t border-[var(--vsmart-line)] pt-2">
                  {updateStatus.releaseNotes}
                </p>
              )}
            </div>
          )}
        </section>

        <BackupRestoreSection />
      </form>
    </div>
  );
}
