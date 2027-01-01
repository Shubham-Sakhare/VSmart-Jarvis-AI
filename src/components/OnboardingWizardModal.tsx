import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Keyboard,
  Laptop,
  Mail,
  Mic,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { AppSettings, LanguageMode } from '../../shared/types.ts';
import type { ClientLicenseStatus } from './LicenseGateModal.tsx';
import { STUDIO_VOICE_OPTIONS } from '../services/ttsEngine.ts';

interface OnboardingWizardModalProps {
  open: boolean;
  settings: AppSettings;
  licenseStatus: ClientLicenseStatus | null;
  gmailConnected: boolean;
  gmailUserEmail: string | null;
  gmailSigningIn: boolean;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onTestVoice: (voiceName: string) => void;
  onSignInGmail: () => void;
  onComplete: () => void;
  onClose: () => void;
}

const LANGUAGES: Array<{ value: LanguageMode; label: string; hint: string }> = [
  { value: 'hi-IN', label: 'हिंदी (India)', hint: 'प्राकृतिक हिंदी और हिंग्लिश बातचीत' },
  { value: 'hinglish', label: 'Hinglish', hint: 'Hindi + English mixed daily commands' },
  { value: 'en-IN', label: 'English (India)', hint: 'Clear Indian English assistant' },
  { value: 'mr-IN', label: 'मराठी (India)', hint: 'Marathi & English support' },
];

export function OnboardingWizardModal({
  open,
  settings,
  licenseStatus,
  gmailConnected,
  gmailUserEmail,
  gmailSigningIn,
  onSaveSettings,
  onTestVoice,
  onSignInGmail,
  onComplete,
  onClose,
}: OnboardingWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [assistantName, setAssistantName] = useState(settings.assistant?.name || 'VSmart');
  const [language, setLanguage] = useState<LanguageMode>(settings.voice.language);
  const [voiceName, setVoiceName] = useState(settings.tts.voiceName || 'KoreExpressive');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleFinish = async () => {
    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        assistant: {
          ...settings.assistant,
          name: assistantName.trim() || 'VSmart',
        },
        voice: {
          ...settings.voice,
          language,
        },
        tts: {
          ...settings.tts,
          voiceName,
        },
      });
      onComplete();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center vsmart-modal-backdrop p-4"
      role="dialog"
      aria-modal="true"
      aria-label="VSmart AI First-Run Setup Wizard"
    >
      <div className="w-full max-w-2xl rounded-2xl vsmart-popover overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[var(--vsmart-line)] bg-white/[0.03]">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/favicon_b8874ef5.png"
              alt="VSmart AI Logo"
              className="w-10 h-10 rounded-full object-contain drop-shadow-[0_0_12px_var(--vsmart-shadow-a)]"
            />
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">
                Welcome to VSmart AI Setup
              </h2>
              <p className="text-xs vsmart-text-muted">
                Step {step} of 3 · Quick 30-second personalization
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Skip setup wizard"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progress Strip */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 1, label: '1. Device & Name' },
              { id: 2, label: '2. Voice & Language' },
              { id: 3, label: '3. Gmail & Shortcuts' },
            ].map((s) => (
              <div
                key={s.id}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium text-center border transition ${
                  step === s.id
                    ? 'vsmart-chip-active text-slate-950 font-semibold border-white/30'
                    : step > s.id
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : 'bg-white/[0.03] border-[var(--vsmart-line)] text-slate-400'
                }`}
              >
                {s.label}
              </div>
            ))}
          </div>
        </div>

        {/* Step Body */}
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 min-h-[240px] sm:min-h-[290px] overflow-y-auto">
          {step === 1 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] flex items-start gap-3">
                <Laptop className="w-5 h-5 vsmart-text-accent mt-0.5 shrink-0" />
                <div className="text-xs space-y-1 min-w-0">
                  <div className="font-semibold text-white">
                    {licenseStatus?.activated
                      ? 'License Activated on This Laptop'
                      : 'Device Ready for VSmart AI'}
                  </div>
                  <div className="text-slate-300">
                    Hardware ID:{' '}
                    <span className="font-mono vsmart-text-accent break-all">
                      {licenseStatus?.machineId || 'Detecting...'}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    Installed apps discovery, sandboxed workspace, and offline protection are ready.
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="wizard-assistant-name"
                  className="block text-xs font-semibold text-slate-200"
                >
                  अपने AI असिस्टेंट का नाम चुनें (Assistant Name)
                </label>
                <input
                  id="wizard-assistant-name"
                  type="text"
                  value={assistantName}
                  onChange={(e) => setAssistantName(e.target.value)}
                  maxLength={32}
                  placeholder="VSmart / JARVIS"
                  className="w-full px-3.5 py-2.5 rounded-xl vsmart-input text-sm"
                />
                <p className="text-[11px] vsmart-text-muted">
                  आप इसे कभी भी होम स्क्रीन या Settings से बदल सकते हैं।
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 vsmart-text-accent" />
                  <span>Primary Spoken Language</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang.value}
                      type="button"
                      onClick={() => setLanguage(lang.value)}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        language === lang.value
                          ? 'bg-[var(--vsmart-accent)]/15 border-[var(--vsmart-accent)]/60 text-white shadow-[0_0_18px_-8px_var(--vsmart-shadow-a)]'
                          : 'bg-white/[0.03] border-[var(--vsmart-line)] text-slate-300 hover:border-[var(--vsmart-border)] hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{lang.label}</div>
                      <div className="text-[11px] vsmart-text-muted mt-0.5">{lang.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 vsmart-text-accent" />
                    <span>Assistant Voice Style</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onTestVoice(voiceName)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium vsmart-btn-soft cursor-pointer transition"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Test Voice
                  </button>
                </div>
                <select
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl vsmart-input text-sm cursor-pointer"
                >
                  {STUDIO_VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {/* Gmail Connection Card */}
              <div className="p-4 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <Mail className="w-5 h-5 vsmart-text-accent mt-0.5 shrink-0" />
                  <div className="text-xs min-w-0">
                    <div className="font-semibold text-white">
                      {gmailConnected ? 'Gmail Connected' : 'Connect Your Personal Gmail (Optional)'}
                    </div>
                    <div className="text-slate-300 mt-0.5 truncate">
                      {gmailConnected
                        ? `Signed in as ${gmailUserEmail}`
                        : 'Read inbox, summarize emails, and draft replies securely with Google Sign-In.'}
                    </div>
                  </div>
                </div>
                {gmailConnected ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    Connected
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={gmailSigningIn}
                    onClick={onSignInGmail}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-slate-900 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
                  >
                    {gmailSigningIn ? 'Connecting...' : 'Sign in with Google'}
                  </button>
                )}
              </div>

              {/* Power Desktop Shortcuts */}
              <div className="p-4 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] space-y-2.5">
                <div className="text-xs font-semibold vsmart-text-accent flex items-center gap-1.5">
                  <Keyboard className="w-4 h-4 vsmart-text-accent" />
                  <span>Quick Desktop Shortcuts</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.05]">
                    <span>Floating Mini Bar</span>
                    <kbd className="px-2 py-0.5 rounded bg-black/35 border border-[var(--vsmart-line)] vsmart-text-accent font-mono text-[11px]">
                      Ctrl+Shift+Space
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.05]">
                    <span>Voice Listening</span>
                    <kbd className="px-2 py-0.5 rounded bg-black/35 border border-[var(--vsmart-line)] vsmart-text-accent font-mono text-[11px]">
                      Alt+V
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.05]">
                    <span>Command Palette</span>
                    <kbd className="px-2 py-0.5 rounded bg-black/35 border border-[var(--vsmart-line)] vsmart-text-accent font-mono text-[11px]">
                      Ctrl+K
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.05]">
                    <span>PDF / Doc Upload</span>
                    <span className="vsmart-text-accent text-[11px] font-medium">Attach in Chat</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-emerald-300/90">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>All personal files, Gmail tokens, and memories remain private on your device.</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="px-6 py-4 border-t border-[var(--vsmart-line)] bg-black/25 flex items-center justify-between">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium vsmart-btn-soft cursor-pointer transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-slate-400 hover:text-white cursor-pointer transition"
              >
                Skip for now
              </button>
            )}
          </div>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold vsmart-btn-primary text-white cursor-pointer transition"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold vsmart-btn-primary text-white cursor-pointer transition disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Finish Setup'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
