import { useEffect } from 'react';

interface GlobalShortcutsOptions {
  miniBarOpen: boolean;
  setMiniBarMode: (enabled: boolean) => void;
  paletteOpen: boolean;
  setPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isSpeaking: boolean;
  isStreaming: boolean;
  onInterrupt: () => void;
  onToggleVoice: () => void | Promise<void>;
  onTypingActivity: () => void;
}

/**
 * Registers global desktop/browser hotkeys:
 * - Ctrl/Cmd+Shift+Space: Toggle Floating Mini Bar
 * - Ctrl/Cmd+K: Toggle Command Palette
 * - Alt+V: Toggle Voice Assistant
 * - Escape: Close overlays or interrupt speech/streaming
 * Also notifies the voice engine on regular typing to suppress keyboard-noise VAD triggers.
 */
export function useGlobalShortcuts({
  miniBarOpen,
  setMiniBarMode,
  paletteOpen,
  setPaletteOpen,
  isSpeaking,
  isStreaming,
  onInterrupt,
  onToggleVoice,
  onTypingActivity,
}: GlobalShortcutsOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'Space') {
        e.preventDefault();
        setMiniBarMode(!miniBarOpen);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void onToggleVoice();
        return;
      }
      if (e.key === 'Escape') {
        if (miniBarOpen) {
          setMiniBarMode(false);
        } else if (paletteOpen) {
          setPaletteOpen(false);
        } else if (isSpeaking || isStreaming) {
          onInterrupt();
        }
        return;
      }

      // Hard-suppress VAD/mic false triggers whenever the user types on the keyboard
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const isTypingKey =
          e.key.length === 1 ||
          e.key === 'Backspace' ||
          e.key === 'Delete' ||
          e.key === 'Enter' ||
          e.key === 'Spacebar' ||
          e.key === 'Tab';
        if (isTypingKey) {
          onTypingActivity();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    miniBarOpen,
    setMiniBarMode,
    paletteOpen,
    setPaletteOpen,
    isSpeaking,
    isStreaming,
    onInterrupt,
    onToggleVoice,
    onTypingActivity,
  ]);
}
