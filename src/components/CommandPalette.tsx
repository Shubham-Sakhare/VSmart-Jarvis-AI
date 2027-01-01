import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import type { RoutineItem } from '../../shared/types.ts';

export interface PaletteCommand {
  id: string;
  title: string;
  subtitle: string;
  group: 'Routines' | 'Actions' | 'Voice Presets' | 'Navigation';
  shortcut?: string;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  routines: RoutineItem[];
  onRunRoutine: (routine: RoutineItem) => void;
  extraCommands: PaletteCommand[];
}

export function CommandPalette({
  open,
  onClose,
  routines,
  onRunRoutine,
  extraCommands,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const allCommands = useMemo<PaletteCommand[]>(() => {
    const routineCommands: PaletteCommand[] = routines.map((r) => ({
      id: `cmd_${r.id}`,
      title: r.name,
      subtitle: `${r.steps.length} step${r.steps.length === 1 ? '' : 's'} · ${r.description}`,
      group: 'Routines',
      onRun: () => onRunRoutine(r),
    }));
    return [...routineCommands, ...extraCommands];
  }, [routines, extraCommands, onRunRoutine]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCommands;
    return allCommands.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q)
    );
  }, [allCommands, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (selectedIndex >= filtered.length) {
      setSelectedIndex(0);
    }
  }, [filtered.length, selectedIndex]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
      );
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      const target = filtered[selectedIndex];
      onClose();
      target.onRun();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="vsmart-modal-backdrop fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        className="vsmart-popover w-full max-w-xl rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--vsmart-line)] bg-white/[0.02]">
          <Search className="w-4 h-4 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search routines, quick actions, voice presets, or tabs..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-400/75 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors cursor-pointer"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs vsmart-text-muted">
              No matching commands found.
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onClose();
                    cmd.onRun();
                  }}
                  className={`relative w-full flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl text-left transition-all cursor-pointer border ${
                    active
                      ? 'bg-[var(--vsmart-accent)]/12 border-[var(--vsmart-border)]/65 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'border-transparent text-slate-300 hover:bg-white/[0.05]'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[var(--vsmart-accent)]"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-100 truncate">{cmd.title}</span>
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span className="text-[11px] vsmart-text-muted whitespace-nowrap shrink-0">{cmd.group}</span>
                    </div>
                    <p className="text-[11.5px] text-slate-400 truncate mt-0.5">{cmd.subtitle}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums text-slate-400">
                    {cmd.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] text-slate-200">
                        {cmd.shortcut}
                      </kbd>
                    )}
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--vsmart-line)] bg-white/[0.02] flex items-center justify-between text-[11px] vsmart-text-muted font-mono tabular-nums">
          <span>Arrows to navigate · Enter to run</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
