import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';

export interface ClientLicenseStatus {
  activated: boolean;
  licenseRequired: boolean;
  mode: 'remote' | 'local';
  provider?: 'vtech_wp' | 'vsmart_api' | 'local';
  remoteServerUrlConfigured: boolean;
  machineId: string;
  deviceName: string;
  buyUrl?: string;
  license: {
    maskedKey: string;
    customerEmail: string;
    customerName: string;
    plan: string;
    machineId: string;
    deviceName: string;
    activatedAt: string;
    expiresAt: string | null;
    lastVerifiedAt: string;
  } | null;
  reason?: string;
}

interface LicenseGateModalProps {
  status: ClientLicenseStatus;
  isPreviewMode?: boolean;
  onActivated: (nextStatus: ClientLicenseStatus) => void;
  onClosePreview?: () => void;
}

type DesktopLicenseBridge = {
  vsmartDesktop?: {
    isElectron?: boolean;
    activateLicense?: (
      licenseKey: string,
      email?: string
    ) => Promise<{ ok: boolean; status?: ClientLicenseStatus; error?: string }>;
    openExternalUrl?: (url: string) => Promise<{ ok: boolean }>;
  };
};

export function LicenseGateModal({
  status,
  isPreviewMode = false,
  onActivated,
  onClosePreview,
}: LicenseGateModalProps) {
  const [email, setEmail] = useState(status.license?.customerEmail ?? '');
  const [licenseKey, setLicenseKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(status.reason ?? null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const emailRequired = status.provider === 'vtech_wp' || status.mode === 'remote';
  const effectiveBuyUrl = status.buyUrl || 'https://vtecheasy.great-site.net/products/39';

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = licenseKey.trim().toUpperCase();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedKey || submitting) return;
    if (emailRequired && !trimmedEmail) {
      setErrorMsg('कृपया वही Email ID दर्ज करें जिससे आपने VTechEasy पर यह प्रोडक्ट खरीदा था।');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const electronWin =
        typeof window !== 'undefined' ? (window as unknown as DesktopLicenseBridge) : undefined;

      let data: { ok?: boolean; status?: ClientLicenseStatus; error?: string };
      if (electronWin?.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.activateLicense) {
        data = await electronWin.vsmartDesktop.activateLicense(
          trimmedKey,
          trimmedEmail || undefined
        );
      } else {
        const res = await fetch('/api/license/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            licenseKey: trimmedKey,
            ...(trimmedEmail ? { email: trimmedEmail } : {}),
          }),
        });
        data = (await res.json()) as {
          ok?: boolean;
          status?: ClientLicenseStatus;
          error?: string;
        };
      }

      if (data.ok && data.status) {
        setSuccessMsg('License Activated! यह लैपटॉप VTechEasy से सफलतापूर्वक वेरीफाई हो गया है।');
        window.setTimeout(() => {
          onActivated(data.status!);
        }, 700);
      } else {
        setErrorMsg(data.error || 'License activation failed.');
      }
    } catch {
      setErrorMsg('VTechEasy activation server से कनेक्ट नहीं हो पाया। कृपया इंटरनेट चेक करें।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenBuyLink = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const electronWin =
      typeof window !== 'undefined' ? (window as unknown as DesktopLicenseBridge) : undefined;
    if (electronWin?.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.openExternalUrl) {
      e.preventDefault();
      void electronWin.vsmartDesktop.openExternalUrl(effectiveBuyUrl);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vsmart-license-gate-title"
      className="fixed inset-0 z-50 vsmart-cosmic-bg/95 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-3xl vsmart-popover p-4 sm:p-8 space-y-4 sm:space-y-5 relative shadow-2xl overflow-y-auto max-h-[calc(100dvh-1.5rem)]">
        {isPreviewMode && onClosePreview && (
          <button
            type="button"
            onClick={onClosePreview}
            className="absolute top-4 right-4 inline-flex items-center gap-1 px-2.5 py-1 rounded-full vsmart-btn-soft text-[11px] font-semibold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exit Preview</span>
          </button>
        )}

        <div className="flex flex-col items-center text-center gap-3">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-[var(--vsmart-accent)]/35 blur-lg"
            />
            <img
              src="/assets/aistudio/favicon_b8874ef5.png"
              alt="VSmart AI Logo"
              referrerPolicy="no-referrer"
              className="relative w-16 h-16 rounded-full object-contain"
            />
          </div>

          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--vsmart-accent)]/12 border border-[var(--vsmart-line)] text-[11px] font-semibold vsmart-text-accent mb-2">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>VTechEasy · 1-Laptop License Activation</span>
            </div>
            <h1 id="vsmart-license-gate-title" className="text-xl sm:text-2xl font-bold text-white font-display">
              Activate VSmart AI
            </h1>
            <p className="text-xs sm:text-sm vsmart-text-muted mt-1 leading-relaxed">
              अपना <strong className="text-white">Registered Email</strong> और खरीदी हुई{' '}
              <strong className="text-white">License Key</strong> दर्ज करें। यह की सुरक्षित रूप से सिर्फ इसी लैपटॉप से लिंक होगी।
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Laptop className="w-4 h-4 vsmart-text-accent shrink-0" aria-hidden="true" />
            <span className="text-slate-400 shrink-0">Laptop ID:</span>
            <span className="font-mono vsmart-text-accent truncate">{status.machineId}</span>
          </div>
          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[var(--vsmart-accent)]/12 vsmart-text-accent shrink-0">
            1 Device Lock
          </span>
        </div>

        <form onSubmit={(e) => void handleActivate(e)} className="space-y-3.5">
          <div>
            <label htmlFor="vsmart-license-email" className="block text-xs font-semibold text-slate-200 mb-1.5">
              Registered Email {emailRequired ? '(Required)' : '(Optional in local test)'}
            </label>
            <div className="flex items-center gap-2 rounded-xl vsmart-input px-3.5 py-2.5 focus-within:border-[var(--vsmart-accent)]">
              <Mail className="w-4 h-4 vsmart-text-accent shrink-0" aria-hidden="true" />
              <input
                id="vsmart-license-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required={emailRequired}
                className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="vsmart-license-input" className="block text-xs font-semibold text-slate-200 mb-1.5">
              License Key
            </label>
            <div className="flex items-center gap-2 rounded-xl vsmart-input px-3.5 py-2.5 focus-within:border-[var(--vsmart-accent)]">
              <KeyRound className="w-4 h-4 vsmart-text-accent shrink-0" aria-hidden="true" />
              <input
                id="vsmart-license-input"
                type="text"
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                placeholder="D94D-E66D-99D8-C74C"
                autoComplete="off"
                spellCheck={false}
                className="flex-1 min-w-0 bg-transparent font-mono text-sm tracking-wider text-white placeholder:text-slate-500 focus:outline-none uppercase"
              />
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs text-rose-200 bg-rose-950/55 border border-rose-500/45 rounded-xl px-3.5 py-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-center gap-2 text-xs text-emerald-200 bg-emerald-950/45 border border-emerald-400/45 rounded-xl px-3.5 py-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!licenseKey.trim() || (emailRequired && !email.trim()) || submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full vsmart-btn-primary text-white text-sm font-bold transition-all cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{submitting ? 'Verifying with VTechEasy...' : 'Activate This Laptop'}</span>
          </button>
        </form>

        <div className="pt-2 border-t border-[var(--vsmart-line)] flex flex-wrap items-center justify-between gap-2 text-[11px] vsmart-text-muted">
          <span>एक License Key एक समय पर सिर्फ 1 लैपटॉप पर काम करती है।</span>
          <a
            href={effectiveBuyUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpenBuyLink}
            className="inline-flex items-center gap-1 vsmart-text-accent hover:text-white font-semibold"
          >
            <span>Buy License on VTechEasy</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
