import { useRef, useState } from 'react';
import { Database, Download, Upload } from 'lucide-react';

interface BackupFeedback {
  ok: boolean;
  text: string;
}

/**
 * 1-click JSON export & merge-import for user memories, reminders, notes, tasks, routines, and sessions.
 * Never exports signing keys, API credentials, or license tokens.
 */
export function BackupRestoreSection() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<BackupFeedback | null>(null);

  const handleExport = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/backup/export');
      if (!res.ok) {
        setFeedback({ ok: false, text: 'Could not export backup data.' });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vsmart-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({ ok: true, text: 'Backup downloaded cleanly.' });
    } catch {
      setFeedback({ ok: false, text: 'Failed to download backup file.' });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    setFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const res = await fetch('/api/backup/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...parsed, mode: 'merge' }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        counts?: Record<string, number>;
      };
      if (!res.ok || !json.ok) {
        setFeedback({ ok: false, text: json.error || 'Backup import failed.' });
        return;
      }
      const totalAdded = Object.values(json.counts ?? {}).reduce((sum, n) => sum + Number(n || 0), 0);
      setFeedback({
        ok: true,
        text: `Restore complete (merged ${totalAdded} new item${totalAdded === 1 ? '' : 's'}).`,
      });
    } catch {
      setFeedback({ ok: false, text: 'Invalid JSON backup file.' });
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <section className="vsmart-card rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-[var(--vsmart-line)] flex items-center justify-center shrink-0">
            <Database className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Data Backup &amp; Restore</h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Export or merge-restore memories, reminders, notes, tasks, routines, and chat sessions.
              No API keys or license secrets are included.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExport()}
            aria-label="Export VSmart data backup as JSON"
            className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Backup</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Import VSmart JSON backup file"
            className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            aria-label="Choose backup JSON file"
            className="hidden"
            onChange={(e) => void handleImportFile(e.target.files?.[0] ?? null)}
          />
        </div>
      </div>

      {feedback && (
        <output
          className={`block rounded-xl border px-3 py-2 text-xs ${
            feedback.ok
              ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-400/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {feedback.text}
        </output>
      )}
    </section>
  );
}
