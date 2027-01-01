import { useEffect, useState } from 'react';
import {
  ChevronRight,
  FileCode2,
  Folder,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import type { RoutineItem, ToolCatalogEntry, WorkspaceFileEntry } from '../../shared/types.ts';

interface AutomationViewProps {
  routines: RoutineItem[];
  onRefreshRoutines: () => void;
  onRunRoutine: (routine: RoutineItem) => void;
  onSendCommand: (cmd: string) => void;
}

const ROUTINE_TOOL_PRESETS = [
  { label: 'Check live system telemetry', toolName: 'get_system_status', args: {} },
  { label: 'Compile daily agenda briefing', toolName: 'get_daily_briefing', args: {} },
  { label: 'Inspect demo API project errors', toolName: 'inspect_project_errors', args: { projectPath: 'Projects/vsmart-demo-api' } },
  { label: 'List Downloads folder', toolName: 'list_files', args: { directory: 'Downloads' } },
  { label: 'List active tasks', toolName: 'manage_task', args: { action: 'list' } },
  { label: 'Open GitHub', toolName: 'desktop_action', args: { action: 'open_app', target: 'GitHub' } },
  { label: 'Open YouTube', toolName: 'desktop_action', args: { action: 'open_app', target: 'YouTube' } },
];

export function AutomationView({
  routines,
  onRefreshRoutines,
  onRunRoutine,
  onSendCommand,
}: AutomationViewProps) {
  const [currentDir, setCurrentDir] = useState('.');
  const [files, setFiles] = useState<WorkspaceFileEntry[]>([]);
  const [catalog, setCatalog] = useState<ToolCatalogEntry[]>([]);
  const [selectedFileContent, setSelectedFileContent] = useState<{ path: string; content: string } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [showBuilder, setShowBuilder] = useState(false);
  const [routineName, setRoutineName] = useState('');
  const [routineDesc, setRoutineDesc] = useState('');
  const [routineTriggers, setRoutineTriggers] = useState('');
  const [selectedStepIndices, setSelectedStepIndices] = useState<number[]>([0, 4]);
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [savingRoutine, setSavingRoutine] = useState(false);

  const loadFiles = async (dir: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/workspace/files?dir=${encodeURIComponent(dir)}`);
      if (res.ok) {
        const data = (await res.json()) as { currentDir: string; entries: WorkspaceFileEntry[] };
        setCurrentDir(data.currentDir);
        setFiles(data.entries);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFiles('.');
    fetch('/api/tools/catalog')
      .then((r) => r.json())
      .then((list: ToolCatalogEntry[]) => setCatalog(list))
      .catch(() => {});
  }, []);

  const handleOpenEntry = async (entry: WorkspaceFileEntry) => {
    if (entry.type === 'directory') {
      void loadFiles(entry.path);
      setSelectedFileContent(null);
      return;
    }

    const res = await fetch('/api/tools/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toolName: 'read_document', args: { filePath: entry.path } }),
    });
    const data = (await res.json()) as { ok: boolean; data?: { content?: string }; summary?: string };
    setSelectedFileContent({
      path: entry.path,
      content: data.ok ? (data.data?.content ?? '') : (data.summary ?? 'Unable to read file.'),
    });
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await fetch('/api/workspace/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          contentBase64: base64,
          folder: currentDir === '.' ? 'Downloads' : currentDir,
        }),
      });
      await loadFiles(currentDir);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const togglePresetStep = (idx: number) => {
    setSelectedStepIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleCreateRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuilderError(null);
    const triggers = routineTriggers
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const steps = selectedStepIndices.map((i) => ROUTINE_TOOL_PRESETS[i]).filter(Boolean);

    if (!routineName.trim() || !routineDesc.trim() || triggers.length === 0 || steps.length === 0) {
      setBuilderError('Enter a name, description, at least one voice trigger phrase, and at least one step.');
      return;
    }

    setSavingRoutine(true);
    try {
      const res = await fetch('/api/routines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: routineName.trim(),
          description: routineDesc.trim(),
          triggerPhrases: triggers,
          steps,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setBuilderError(err.error ?? 'Failed to save routine.');
        return;
      }
      setRoutineName('');
      setRoutineDesc('');
      setRoutineTriggers('');
      setSelectedStepIndices([0, 4]);
      setShowBuilder(false);
      onRefreshRoutines();
    } finally {
      setSavingRoutine(false);
    }
  };

  const handleDeleteRoutine = async (id: string) => {
    await fetch(`/api/routines/${id}`, { method: 'DELETE' });
    onRefreshRoutines();
  };

  const filteredTools =
    categoryFilter === 'all' ? catalog : catalog.filter((t) => t.category === categoryFilter);

  const parentDir =
    currentDir === '.' ? null : currentDir.includes('/') ? currentDir.split('/').slice(0, -1).join('/') : '.';

  return (
    <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-6">
      <div className="max-w-6xl mx-auto space-y-5 pb-10">
        {/* Header */}
        <div className="rounded-2xl holo-neon-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white font-display tracking-tight">Automation, Routines &amp; Workspace</h1>
            <p className="text-sm vsmart-text-muted mt-1">
              Voice-triggered multi-step routines, sandboxed file intelligence, and allowlisted tool policies.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowBuilder((v) => !v)}
              className="vsmart-btn-soft inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
              <span>{showBuilder ? 'Close Builder' : 'New Routine'}</span>
            </button>

            <label className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl text-white transition-all cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{uploading ? 'Uploading...' : 'Upload Document'}</span>
              <input type="file" className="hidden" onChange={handleUpload} />
            </label>
          </div>
        </div>

        {/* Custom Routine Builder */}
        {showBuilder && (
          <form
            onSubmit={handleCreateRoutine}
            className="rounded-2xl holo-neon-card p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold text-white">Create Voice-Triggered Routine</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs vsmart-text-muted">Routine Name</span>
                <input
                  type="text"
                  value={routineName}
                  onChange={(e) => setRoutineName(e.target.value)}
                  placeholder="e.g. Evening Wrap-Up"
                  className="vsmart-input w-full px-3 py-2 text-xs rounded-xl"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs vsmart-text-muted">Voice Trigger Phrases (comma-separated)</span>
                <input
                  type="text"
                  value={routineTriggers}
                  onChange={(e) => setRoutineTriggers(e.target.value)}
                  placeholder="evening wrap up, din khatam karo"
                  className="vsmart-input w-full px-3 py-2 text-xs rounded-xl"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs vsmart-text-muted">Description</span>
                <input
                  type="text"
                  value={routineDesc}
                  onChange={(e) => setRoutineDesc(e.target.value)}
                  placeholder="Summarizes open tasks and system stats"
                  className="vsmart-input w-full px-3 py-2 text-xs rounded-xl"
                />
              </label>
            </div>

            <div className="space-y-2">
              <span className="block text-xs vsmart-text-muted">Allowlisted Actions to Chain</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {ROUTINE_TOOL_PRESETS.map((step, idx) => {
                  const selected = selectedStepIndices.includes(idx);
                  return (
                    <button
                      key={step.label}
                      type="button"
                      onClick={() => togglePresetStep(idx)}
                      className={`text-left px-3 py-2.5 rounded-xl border text-xs transition-all cursor-pointer ${
                        selected
                          ? 'bg-[var(--vsmart-accent)]/14 border-[var(--vsmart-accent)]/65 text-white'
                          : 'bg-white/[0.025] border-[var(--vsmart-line)] text-slate-300 hover:bg-white/[0.06] hover:border-[var(--vsmart-border)]'
                      }`}
                    >
                      <span className="block font-semibold">{step.label}</span>
                      <span className="block font-mono text-[11px] vsmart-text-muted mt-0.5">{step.toolName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {builderError && <p className="text-xs text-rose-300">{builderError}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingRoutine}
                className="holo-gloss-btn vsmart-btn-primary px-4 py-2 text-xs font-semibold rounded-xl text-white transition-all cursor-pointer disabled:opacity-50"
              >
                {savingRoutine ? 'Saving...' : 'Save Routine'}
              </button>
            </div>
          </form>
        )}

        {/* Saved Multi-Step Routines */}
        <section className="rounded-2xl holo-neon-card overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[var(--vsmart-line)]">
            <div>
              <h2 className="text-sm font-semibold text-white">Voice-Triggered Routines</h2>
              <p className="text-xs vsmart-text-muted mt-0.5">
                Execute multi-step workflows instantly by voice, Command Palette (Ctrl+K), or one click.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs vsmart-text-muted">{routines.length} routines</span>
          </div>

          <div className="divide-y divide-[var(--vsmart-line)]">
            {routines.map((routine) => (
              <div
                key={routine.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-white/[0.025] transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-white">{routine.name}</span>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[var(--vsmart-accent)]">{routine.steps.length} steps</span>
                    {routine.lastRunAt && (
                      <>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums vsmart-text-muted">
                          Last run {new Date(routine.lastRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-300/90">{routine.description}</p>
                  <p className="text-[11px] font-mono vsmart-text-muted">
                    Triggers: {routine.triggerPhrases.join(' · ')}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRunRoutine(routine)}
                    className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Run in Console</span>
                  </button>
                  {!routine.builtIn && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteRoutine(routine.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 rounded-lg cursor-pointer transition-colors"
                      aria-label="Delete routine"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Workspace File Explorer + Live File Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl holo-neon-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vsmart-line)]">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <span>Workspace</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                <span className="font-mono text-[var(--vsmart-accent)]">{currentDir}</span>
              </div>
              <div className="flex items-center gap-2">
                {parentDir !== null && (
                  <button
                    type="button"
                    onClick={() => void loadFiles(parentDir)}
                    className="text-xs text-slate-200 hover:text-white px-2.5 py-1 rounded-lg bg-white/[0.06] border border-[var(--vsmart-line)] cursor-pointer transition-colors"
                  >
                    Up
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadFiles(currentDir)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg cursor-pointer transition-colors"
                  aria-label="Refresh files"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[var(--vsmart-line)] max-h-80 overflow-y-auto">
              {loading ? (
                <p className="p-4 text-xs vsmart-text-muted">Loading workspace...</p>
              ) : files.length === 0 ? (
                <p className="p-4 text-xs vsmart-text-muted">This directory is empty.</p>
              ) : (
                files.map((entry) => (
                  <div
                    key={entry.path}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-white/[0.03] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => void handleOpenEntry(entry)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {entry.type === 'directory' ? (
                        <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <FileCode2 className="w-4 h-4 text-[var(--vsmart-accent)] shrink-0" />
                      )}
                      <span className="text-xs text-slate-100 truncate">{entry.name}</span>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-[11px] vsmart-text-muted">
                        {entry.type === 'directory' ? 'Folder' : `${entry.sizeBytes} B`}
                      </span>
                      {entry.type === 'file' && (
                        <button
                          type="button"
                          onClick={() => onSendCommand(`Read ${entry.path} and summarize the key points.`)}
                          className="text-xs font-semibold vsmart-text-accent hover:text-white cursor-pointer transition-colors"
                        >
                          Ask AI
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl holo-neon-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vsmart-line)]">
              <span className="text-xs font-semibold text-white">
                {selectedFileContent ? selectedFileContent.path : 'Document Preview'}
              </span>
              {selectedFileContent && (
                <button
                  type="button"
                  onClick={() =>
                    onSendCommand(`Analyze ${selectedFileContent.path} and suggest improvements or summary.`)
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold vsmart-text-accent hover:text-white cursor-pointer transition-colors"
                >
                  <Play className="w-3 h-3" />
                  <span>Analyze in Console</span>
                </button>
              )}
            </div>

            <div className="p-4 flex-1 max-h-80 overflow-y-auto">
              {selectedFileContent ? (
                <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {selectedFileContent.content}
                </pre>
              ) : (
                <p className="text-xs vsmart-text-muted">
                  Select any document or source file from the workspace explorer to inspect its extracted contents.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Allowlisted Tool Registry Table */}
        <section className="rounded-2xl holo-neon-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-[var(--vsmart-line)]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Allowlisted Tool Registry</h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-line)]">
              {['all', 'system', 'files', 'developer', 'productivity', 'web', 'memory', 'desktop'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg capitalize transition-all cursor-pointer whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'holo-gloss-btn vsmart-chip-active text-white'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--vsmart-line)] text-xs vsmart-text-muted">
                  <th className="py-2.5 px-4 font-semibold">Tool</th>
                  <th className="py-2.5 px-4 font-semibold">Category</th>
                  <th className="py-2.5 px-4 font-semibold">Description</th>
                  <th className="py-2.5 px-4 font-semibold">Security Gate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vsmart-line)] text-xs">
                {filteredTools.map((tool) => (
                  <tr key={tool.name} className="hover:bg-white/[0.025] transition-colors">
                    <td className="py-2.5 px-4 font-mono text-white whitespace-nowrap">{tool.name}</td>
                    <td className="py-2.5 px-4 vsmart-text-muted capitalize whitespace-nowrap">{tool.category}</td>
                    <td className="py-2.5 px-4 text-slate-200">{tool.description}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-medium">
                      {tool.requiresConfirmation ? (
                        <span className="text-amber-300">Confirmation required</span>
                      ) : tool.desktopOnly ? (
                        <span className="text-[var(--vsmart-accent)]">Electron IPC bridge</span>
                      ) : (
                        <span className="text-emerald-300">Schema validated</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Electron Desktop Runtime Info */}
        <section className="rounded-2xl holo-neon-card p-5 flex items-start gap-3">
          <Terminal className="w-4 h-4 text-[var(--vsmart-accent)] mt-0.5 shrink-0" />
          <div className="space-y-1 text-xs">
            <h3 className="font-semibold text-white">Electron Desktop Runtime &amp; System Tray Bridge</h3>
            <p className="vsmart-text-muted leading-relaxed">
              Native OS automation (opening Chrome/VS Code, locking screen, system volume, and OS-wide screen capture) and persistent background System Tray support (with <span className="font-mono text-slate-200">Show</span> and <span className="font-mono text-slate-200">Quit</span> menu actions) are implemented in{' '}
              <span className="font-mono text-slate-200">electron/main.ts</span>,{' '}
              <span className="font-mono text-slate-200">electron/trayManager.ts</span>, and{' '}
              <span className="font-mono text-slate-200">electron/preload.ts</span> with{' '}
              <span className="font-mono text-slate-200">contextIsolation: true</span> and{' '}
              <span className="font-mono text-slate-200">nodeIntegration: false</span>.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
