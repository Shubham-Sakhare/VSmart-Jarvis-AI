import { useEffect, useState } from 'react';
import {
  Bug,
  Clipboard,
  ClipboardCheck,
  Clock,
  Languages,
  Mail,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';

interface ClipboardSnippet {
  id: string;
  text: string;
  savedAt: string;
}

interface ClipboardAssistantModalProps {
  open: boolean;
  onClose: () => void;
  onRunPrompt: (prompt: string) => void;
}

const HISTORY_KEY = 'vsmart_clipboard_history_v1';

function loadHistory(): ClipboardSnippet[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ClipboardSnippet[];
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function ClipboardAssistantModal({
  open,
  onClose,
  onRunPrompt,
}: ClipboardAssistantModalProps) {
  const [text, setText] = useState('');
  const [history, setHistory] = useState<ClipboardSnippet[]>(() => loadHistory());
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const pushToHistory = (snippetText: string) => {
    const clean = snippetText.trim();
    if (!clean) return;
    setHistory((prev) => {
      const deduped = prev.filter((item) => item.text !== clean);
      const next: ClipboardSnippet[] = [
        { id: `clip_${Date.now()}`, text: clean.slice(0, 4000), savedAt: new Date().toISOString() },
        ...deduped,
      ].slice(0, 12);
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  };

  const handleReadClipboard = async () => {
    setStatusNote(null);
    if (!navigator.clipboard?.readText) {
      setStatusNote('ब्राउज़र क्लिपबोर्ड डायरेक्ट रीड की अनुमति नहीं दे रहा — नीचे बॉक्स में सीधे Ctrl+V करें।');
      return;
    }
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setStatusNote('क्लिपबोर्ड अभी खाली है। पहले कोई टेक्स्ट या एरर कॉपी करें।');
        return;
      }
      setText(clip);
      pushToHistory(clip);
      setStatusNote('क्लिपबोर्ड से टेक्स्ट लोड हो गया!');
    } catch {
      setStatusNote('क्लिपबोर्ड परमिशन नहीं मिली — नीचे बॉक्स में सीधे Ctrl+V करके पेस्ट करें।');
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const runAction = (instruction: string) => {
    const clean = text.trim();
    if (!clean) {
      setStatusNote('पहले कोई टेक्स्ट पेस्ट या Read Clipboard करें।');
      return;
    }
    pushToHistory(clean);
    onRunPrompt(`${instruction}\n\n---\n${clean.slice(0, 8000)}`);
    onClose();
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      window.localStorage.removeItem(HISTORY_KEY);
    } catch {
      // Ignore
    }
  };

  if (!open) return null;

  return (
    <div
      className="vsmart-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Smart Clipboard Assistant"
      onClick={onClose}
    >
      <div
        className="vsmart-popover w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[var(--vsmart-line)] bg-white/[0.025]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--vsmart-accent)]/16 border border-[var(--vsmart-border)]/65 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5 text-[var(--vsmart-accent)]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white tracking-tight">
                Smart Clipboard Assistant
              </h2>
              <p className="text-xs vsmart-text-muted truncate">
                कॉपी किया गया कोई भी टेक्स्ट, ईमेल या कोड एरर यहाँ लाएँ और 1-क्लिक में हल पाएँ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleReadClipboard()}
              className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Clipboard className="w-3.5 h-3.5" />
              Read Clipboard
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Clipboard Assistant"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {statusNote && (
            <div className="px-3.5 py-2 rounded-xl bg-[var(--vsmart-accent)]/12 border border-[var(--vsmart-border)]/50 text-xs vsmart-text-accent">
              {statusNote}
            </div>
          )}

          <div>
            <label
              htmlFor="vsmart-clipboard-textarea"
              className="block text-xs font-medium vsmart-text-muted mb-1.5"
            >
              Copied Text / Error Log / Email (Ctrl+V to Paste)
            </label>
            <textarea
              id="vsmart-clipboard-textarea"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder="यहाँ कोई भी कॉपी किया टेक्स्ट, कोड एरर, या मैसेज पेस्ट करें..."
              className="vsmart-input w-full p-3.5 rounded-xl text-sm resize-y font-mono"
            />
          </div>

          {/* 1-Click AI Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() =>
                runAction('नीचे दिए गए टेक्स्ट का छोटा और स्पष्ट सारांश हिंदी में बुलेट पॉइंट्स में बताओ:')
              }
              className="vsmart-btn-soft flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[var(--vsmart-accent)] shrink-0" />
              <span>Summarize in Hindi</span>
            </button>

            <button
              type="button"
              onClick={() =>
                runAction('नीचे दिए गए टेक्स्ट या कॉन्सेप्ट को बहुत आसान भाषा में समझाओ:')
              }
              className="vsmart-btn-soft flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Wand2 className="w-4 h-4 text-[var(--vsmart-accent-2)] shrink-0" />
              <span>Explain Simply</span>
            </button>

            <button
              type="button"
              onClick={() =>
                runAction(
                  'नीचे दिए गए कोड या एरर का कारण बताओ और सही फिक्स (fixed code) सीधे दो:'
                )
              }
              className="vsmart-btn-soft flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Bug className="w-4 h-4 text-fuchsia-300 shrink-0" />
              <span>Fix Code / Error</span>
            </button>

            <button
              type="button"
              onClick={() =>
                runAction(
                  'नीचे दिए गए टेक्स्ट को अगर इंग्लिश में है तो प्राकृतिक हिंदी में, और हिंदी में है तो प्रोफेशनल इंग्लिश में ट्रांसलेट करो:'
                )
              }
              className="vsmart-btn-soft flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Languages className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Translate (EN ↔ HI)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                runAction(
                  'नीचे दिए गए मैसेज/ईमेल के लिए एक प्रोफेशनल और विनम्र जवाब (reply) तैयार करो:'
                )
              }
              className="vsmart-btn-soft flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer sm:col-span-2 lg:col-span-2"
            >
              <Mail className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Write Professional Reply</span>
            </button>
          </div>

          {/* Local Session Clipboard History */}
          {history.length > 0 && (
            <div className="pt-3 border-t border-[var(--vsmart-line)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" />
                  Recent Clipboard Snippets ({history.length})
                </span>
                <button
                  type="button"
                  onClick={clearHistory}
                  className="inline-flex items-center gap-1 text-[11px] vsmart-text-muted hover:text-rose-300 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setText(item.text)}
                    className="p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] text-left transition cursor-pointer"
                  >
                    <p className="text-xs text-slate-200 line-clamp-2">{item.text}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
