import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Save, Trash2 } from 'lucide-react';

interface GeminiKeyStatusClient {
  configured: boolean;
  source: 'user_env' | 'admin_fallback' | 'none';
  maskedKey: string | null;
  storageTarget: 'user_data' | 'workspace_env';
}

/**
 * Local Gemini API key setup card saved inside AppData/.env (or workspace .env in dev).
 * Applies live without requiring an app restart and never displays the raw stored key.
 */
export function GeminiApiKeySection() {
  const [status, setStatus] = useState<GeminiKeyStatusClient | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/config/gemini-key');
      if (res.ok) {
        setStatus((await res.json()) as GeminiKeyStatusClient);
      }
    } catch {
      // Non-fatal; user can still enter a key manually
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSave = async () => {
    const trimmed = apiKeyInput.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/config/gemini-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: trimmed }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        status?: GeminiKeyStatusClient;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.status) {
        setFeedback({ ok: false, text: data.error || 'Could not save Gemini API key.' });
        return;
      }
      setStatus(data.status);
      setApiKeyInput('');
      setShowKey(false);
      setFeedback({ ok: true, text: 'Gemini API key saved locally and active immediately.' });
    } catch {
      setFeedback({ ok: false, text: 'Network error while saving API key.' });
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/config/gemini-key', { method: 'DELETE' });
      const data = (await res.json()) as { ok?: boolean; status?: GeminiKeyStatusClient };
      if (res.ok && data.status) {
        setStatus(data.status);
        setFeedback({ ok: true, text: 'Saved Gemini API key removed from this PC.' });
      } else {
        setFeedback({ ok: false, text: 'Could not remove saved API key.' });
      }
    } catch {
      setFeedback({ ok: false, text: 'Network error while removing API key.' });
    } finally {
      setBusy(false);
    }
  };

  const isConfigured = Boolean(status?.configured);

  return (
    <section className="p-5 rounded-2xl holo-neon-card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
            <span>Gemini AI API Key</span>
          </h2>
          <p className="text-xs vsmart-text-muted mt-1 leading-relaxed">
            Apni Gemini API key yahan enter karke Save karein — yeh sirf is PC ke local{' '}
            <code className="text-[var(--vsmart-accent-text)]">
              {status?.storageTarget === 'user_data' ? 'AppData/.env' : '.env'}
            </code>{' '}
            me save hoti hai aur turant apply ho jaati hai (restart ki zaroorat nahi).
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
            isConfigured
              ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
              : 'bg-amber-500/15 border-amber-400/45 text-amber-200'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${
              isConfigured ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]' : 'bg-amber-400'
            }`}
          />
          {isConfigured ? 'Configured' : 'Not Set'}
        </span>
      </div>

      {isConfigured && status?.maskedKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="text-slate-300">Active Key:</span>
            <code className="font-mono text-white truncate">{status.maskedKey}</code>
          </div>
          {status.source === 'user_env' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleClear()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/12 border border-rose-400/35 text-[11px] font-medium text-rose-200 hover:bg-rose-500/24 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>Remove</span>
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="settings-gemini-api-key" className="sr-only">
            Gemini API Key
          </label>
          <input
            id="settings-gemini-api-key"
            type={showKey ? 'text' : 'password'}
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder={isConfigured ? 'Paste a new key to replace current...' : 'AIza...'}
            autoComplete="off"
            spellCheck={false}
            className="vsmart-input w-full pl-3.5 pr-10 py-2 rounded-xl text-xs font-mono"
          />
          <button
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
          >
            {showKey ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        </div>
        <button
          type="button"
          disabled={busy || !apiKeyInput.trim()}
          onClick={() => void handleSave()}
          className="holo-gloss-btn vsmart-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Saving...' : 'Save API Key'}</span>
        </button>
      </div>

      {feedback && (
        <output
          className={`block px-3.5 py-2 rounded-xl text-xs border ${
            feedback.ok
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/45 border-rose-500/45 text-rose-200'
          }`}
        >
          {feedback.text}
        </output>
      )}
    </section>
  );
}
