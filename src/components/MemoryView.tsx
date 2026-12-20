import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { MemoryItem } from '../../shared/types.ts';

interface MemoryViewProps {
  memories: MemoryItem[];
  onRefresh: () => Promise<void>;
}

const CATEGORIES: Array<MemoryItem['category']> = ['profile', 'preference', 'project', 'instruction', 'app'];

export function MemoryView({ memories, onRefresh }: MemoryViewProps) {
  const [filter, setFilter] = useState<string>('all');
  const [category, setCategory] = useState<MemoryItem['category']>('instruction');
  const [keyInput, setKeyInput] = useState('');
  const [valueInput, setValueInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim() || !valueInput.trim()) return;
    setSaving(true);
    try {
      await fetch('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, key: keyInput.trim(), value: valueInput.trim() }),
      });
      setKeyInput('');
      setValueInput('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editValue.trim()) return;
    await fetch(`/api/memories/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: editValue.trim() }),
    });
    setEditingId(null);
    await onRefresh();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/memories/${id}`, { method: 'DELETE' });
    await onRefresh();
  };

  const visible = filter === 'all' ? memories : memories.filter((m) => m.category === filter);

  return (
    <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-6">
      <div className="max-w-4xl mx-auto space-y-5 pb-10">
        <div className="rounded-2xl holo-neon-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-white font-display tracking-tight">Persistent Assistant Memory</h1>
              <p className="text-sm vsmart-text-muted mt-1 leading-relaxed">
                Approved user preferences, active projects, and standing instructions. Temporary chat turns are never auto-saved here; duplicate keys are automatically merged.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums vsmart-text-accent shrink-0 pt-1">
              {memories.length} total
            </span>
          </div>
        </div>

        {/* Add Memory Form */}
        <form onSubmit={handleCreate} className="p-4 sm:p-5 rounded-2xl holo-neon-card space-y-3">
          <p className="text-xs font-semibold vsmart-text-accent tracking-wide">Add Approved Memory</p>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryItem['category'])}
              className="vsmart-input sm:col-span-3 px-3 py-2 text-xs rounded-xl cursor-pointer"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="capitalize">
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Label (e.g. Preferred Name)"
              className="vsmart-input sm:col-span-4 px-3 py-2 text-xs rounded-xl"
            />
            <input
              type="text"
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
              placeholder="Value (e.g. Call me Shubham)"
              className="vsmart-input sm:col-span-4 px-3 py-2 text-xs rounded-xl"
            />
            <button
              type="submit"
              disabled={saving || !keyInput.trim() || !valueInput.trim()}
              className="holo-gloss-btn vsmart-btn-primary sm:col-span-1 inline-flex items-center justify-center px-3 py-2 rounded-xl text-white disabled:opacity-40 cursor-pointer"
              aria-label="Save memory"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-line)]">
            {['all', ...CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg capitalize transition-all cursor-pointer ${
                  filter === cat
                    ? 'holo-gloss-btn vsmart-chip-active text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <span className="text-xs font-mono tabular-nums vsmart-text-muted">{visible.length} stored</span>
        </div>

        {/* Memory Rows */}
        <div className="divide-y divide-[var(--vsmart-line)] rounded-2xl holo-neon-card overflow-hidden">
          {visible.length === 0 ? (
            <p className="p-8 text-xs vsmart-text-muted text-center">
              No memories in this category. Add one above or tell VSmart &ldquo;Remember that...&rdquo;.
            </p>
          ) : (
            visible.map((m) => (
              <div
                key={m.id}
                className="p-4 flex items-start justify-between gap-4 hover:bg-white/[0.025] transition-colors"
              >
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs vsmart-text-muted">
                    <span className="font-semibold text-white">{m.key}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize text-[var(--vsmart-accent)]">{m.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(m.updatedAt).toLocaleDateString()}
                    </span>
                  </div>

                  {editingId === m.id ? (
                    <div className="flex items-center gap-2 pt-1.5">
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        className="vsmart-input flex-1 px-3 py-1.5 text-xs rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(m.id)}
                        className="p-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer transition-colors"
                        aria-label="Save edit"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1.5 rounded-lg bg-white/[0.06] border border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.12] cursor-pointer transition-colors"
                        aria-label="Cancel edit"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-200 leading-relaxed">{m.value}</p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(m.id);
                      setEditValue(m.value);
                    }}
                    className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors cursor-pointer"
                    aria-label="Edit memory"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(m.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 rounded-lg transition-colors cursor-pointer"
                    aria-label="Delete memory"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
