import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ClipboardCheck,
  LayoutGrid,
  Maximize2,
  Mic,
  MicOff,
  Send,
  Square,
  X,
} from 'lucide-react';
import type { AssistantStatus } from '../../shared/types.ts';

interface FloatingMiniBarProps {
  open: boolean;
  assistantName: string;
  status: AssistantStatus;
  voiceActive: boolean;
  privacyMuted: boolean;
  isStreaming: boolean;
  interimTranscript: string;
  latestReply: string;
  onToggleVoice: () => void;
  onSendCommand: (text: string) => void;
  onCancelStreaming: () => void;
  onOpenApps: () => void;
  onTakeScreenshot: () => void;
  onOpenClipboard: () => void;
  onExpandFull: () => void;
  onClose: () => void;
}

export function FloatingMiniBar({
  open,
  assistantName,
  status,
  voiceActive,
  privacyMuted,
  isStreaming,
  interimTranscript,
  latestReply,
  onToggleVoice,
  onSendCommand,
  onCancelStreaming,
  onOpenApps,
  onTakeScreenshot,
  onOpenClipboard,
  onExpandFull,
  onClose,
}: FloatingMiniBarProps) {
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  const isListening = voiceActive && !privacyMuted && (status === 'listening' || status === 'wake_armed');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    onSendCommand(trimmed);
    setInput('');
  };

  return (
    <div
      className="fixed top-[max(0.75rem,env(safe-area-inset-top))] sm:top-4 left-1/2 -translate-x-1/2 z-50 w-[min(700px,calc(100vw-1rem))] sm:w-[min(700px,calc(100vw-1.5rem))]"
      role="region"
      aria-label="VSmart Floating Mini Voice Bar"
    >
      <div className="rounded-2xl vsmart-popover p-2.5 sm:p-3 space-y-2">
        <form onSubmit={handleSubmit} className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2">
          {/* Live Voice Trigger */}
          <button
            type="button"
            onClick={onToggleVoice}
            disabled={privacyMuted}
            title={voiceActive ? 'Stop Listening (Alt+V)' : 'Start Listening (Alt+V)'}
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-50 vsmart-btn-primary text-white ${
              isListening ? 'shadow-[0_0_22px_var(--vsmart-shadow-a)] animate-pulse' : ''
            }`}
            aria-label={voiceActive ? 'Stop voice listening' : 'Start voice listening'}
          >
            {privacyMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Quick Command Input */}
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              interimTranscript
                ? `सुन रहा हूँ: ${interimTranscript}`
                : `${assistantName} से कुछ भी पूछें या कमांड दें... (Ctrl+Shift+Space)`
            }
            className="flex-1 min-w-0 px-3 py-2 rounded-xl vsmart-input text-sm"
          />

          {/* Quick Desktop Actions */}
          <button
            type="button"
            onClick={onOpenApps}
            title="Installed System Apps"
            aria-label="Open Installed System Apps"
            className="p-2 rounded-xl vsmart-btn-soft transition cursor-pointer shrink-0"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTakeScreenshot}
            title="Take Screenshot"
            aria-label="Take Screenshot"
            className="p-2 rounded-xl vsmart-btn-soft transition cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenClipboard}
            title="Smart Clipboard Assistant"
            aria-label="Open Smart Clipboard Assistant"
            className="p-2 rounded-xl vsmart-btn-soft transition cursor-pointer shrink-0"
          >
            <ClipboardCheck className="w-4 h-4" />
          </button>

          {isStreaming ? (
            <button
              type="button"
              onClick={onCancelStreaming}
              aria-label="Stop response"
              className="p-2 rounded-xl bg-rose-500/25 border border-rose-400/50 text-rose-100 hover:bg-rose-500/35 transition cursor-pointer shrink-0"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send quick command"
              className="p-2 rounded-xl vsmart-btn-primary text-white transition cursor-pointer shrink-0 disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onExpandFull}
            title="Expand full VSmart dashboard"
            aria-label="Expand full window"
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close Mini Bar"
            aria-label="Close Mini Bar"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        {/* Live Status / Compact Reply Line */}
        {(interimTranscript || latestReply) && (
          <div className="flex items-center justify-between gap-3 px-2 text-xs vsmart-text-accent truncate">
            <span className="truncate">
              {interimTranscript
                ? `आप: “${interimTranscript}”`
                : `${assistantName}: ${latestReply}`}
            </span>
            <span className="text-[10px] vsmart-text-muted font-mono shrink-0">
              Ctrl+Shift+Space
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
