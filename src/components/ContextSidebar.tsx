import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  FileText,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Volume2,
  Wrench,
} from 'lucide-react';
import type {
  ChatSession,
  ReminderItem,
  RoutineItem,
  SystemBriefing,
  TaskItem,
  ToolCallRecord,
  WorkspaceFileEntry,
} from '../../shared/types.ts';

interface ContextSidebarProps {
  briefing: SystemBriefing | null;
  routines: RoutineItem[];
  sessions: ChatSession[];
  activeSessionId: string;
  toolHistory: ToolCallRecord[];
  reminders: ReminderItem[];
  tasks: TaskItem[];
  workspaceFiles: WorkspaceFileEntry[];
  screenPreview: string | null;
  screenAnalysis: string | null;
  analyzingScreen: boolean;
  onRefreshBriefing: () => void;
  onSpeakBriefing: () => void;
  onRunRoutine: (routine: RoutineItem) => void;
  onSelectSession: (session: ChatSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onCaptureAndAnalyzeScreen: () => void;
  onToggleReminder: (id: string, completed: boolean) => void;
  onDeleteReminder: (id: string) => void;
  onAddReminder: (title: string) => void;
  onToggleTask: (id: string, status: TaskItem['status']) => void;
  onAskAboutFile: (filePath: string) => void;
}

export function ContextSidebar({
  briefing,
  routines,
  sessions,
  activeSessionId,
  toolHistory,
  reminders,
  tasks,
  workspaceFiles,
  screenPreview,
  screenAnalysis,
  analyzingScreen,
  onRefreshBriefing,
  onSpeakBriefing,
  onRunRoutine,
  onSelectSession,
  onDeleteSession,
  onCaptureAndAnalyzeScreen,
  onToggleReminder,
  onDeleteReminder,
  onAddReminder,
  onToggleTask,
  onAskAboutFile,
}: ContextSidebarProps) {
  const [panel, setPanel] = useState<'briefing' | 'activity' | 'screen' | 'reminders'>('briefing');
  const [newReminder, setNewReminder] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReminder.trim()) return;
    onAddReminder(newReminder.trim());
    setNewReminder('');
  };

  return (
    <aside className="vsmart-sidebar-bg w-full lg:w-[360px] xl:w-[390px] border-t lg:border-t-0 lg:border-l border-[var(--vsmart-line)] flex flex-col shrink-0 min-h-0 backdrop-blur-xl">
      {/* Segmented Panel Switcher */}
      <div className="p-3 border-b border-[var(--vsmart-line)]">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-line)]">
          {(
            [
              ['briefing', 'Briefing'],
              ['activity', 'Activity'],
              ['screen', 'Screen'],
              ['reminders', 'Tasks'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPanel(id)}
              className={`px-2 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                panel === id
                  ? 'holo-gloss-btn vsmart-chip-active text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {panel === 'briefing' && (
          <div className="space-y-5">
            {/* Live System Health */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">Live Host Telemetry</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onSpeakBriefing}
                    className="inline-flex items-center gap-1 text-xs vsmart-text-accent hover:text-white cursor-pointer whitespace-nowrap transition-colors"
                    title="Speak daily briefing aloud"
                  >
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Speak</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRefreshBriefing}
                    className="p-1 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg cursor-pointer transition-colors"
                    aria-label="Refresh telemetry"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {briefing ? (
                <div className="p-3.5 rounded-2xl holo-neon-card space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="vsmart-text-muted">Memory Usage</span>
                    <span className="font-mono tabular-nums text-white">
                      {briefing.telemetry.usedRamGb} / {briefing.telemetry.totalRamGb} GB ({briefing.telemetry.ramUsedPercent}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        briefing.telemetry.ramUsedPercent > 85
                          ? 'bg-rose-400'
                          : briefing.telemetry.ramUsedPercent > 65
                            ? 'bg-amber-400'
                            : 'bg-[var(--vsmart-accent)]'
                      }`}
                      style={{ width: `${Math.min(100, briefing.telemetry.ramUsedPercent)}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-2 text-xs border-t border-[var(--vsmart-line)]">
                    <div>
                      <span className="vsmart-text-muted block text-[11px]">CPU Cores / Load</span>
                      <span className="font-mono tabular-nums text-slate-100">
                        {briefing.telemetry.cpuCores} cores · {briefing.telemetry.loadAvg1m}
                      </span>
                    </div>
                    <div>
                      <span className="vsmart-text-muted block text-[11px]">Host Uptime</span>
                      <span className="font-mono tabular-nums text-slate-100">
                        {briefing.telemetry.uptimeFormatted}
                      </span>
                    </div>
                    <div>
                      <span className="vsmart-text-muted block text-[11px]">Open Agenda</span>
                      <span className="font-mono tabular-nums text-slate-100">
                        {briefing.openTasks} tasks · {briefing.pendingReminders} reminders
                      </span>
                    </div>
                    <div>
                      <span className="vsmart-text-muted block text-[11px]">Workspace Files</span>
                      <span className="font-mono tabular-nums text-slate-100">
                        {briefing.telemetry.workspaceFileCount} files
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl holo-neon-card text-xs vsmart-text-muted">
                  Loading live host metrics...
                </div>
              )}
            </div>

            {/* One-Click JARVIS Routines */}
            <div className="pt-4 border-t border-[var(--vsmart-line)] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Quick Routines</span>
                <span className="font-mono tabular-nums vsmart-text-muted">{routines.length} armed</span>
              </div>
              <div className="divide-y divide-[var(--vsmart-line)] rounded-2xl holo-neon-card overflow-hidden">
                {routines.slice(0, 5).map((routine) => (
                  <div key={routine.id} className="flex items-center justify-between gap-2.5 px-3 py-2.5 hover:bg-white/[0.025] transition-colors">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100 truncate">{routine.name}</p>
                      <p className="text-[11px] vsmart-text-muted truncate mt-0.5">
                        {routine.steps.length} steps · say &ldquo;{routine.triggerPhrases[0]}&rdquo;
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRunRoutine(routine)}
                      className="vsmart-btn-soft inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      <span>Run</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Saved Sessions */}
            <div className="pt-4 border-t border-[var(--vsmart-line)] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Saved Sessions</span>
                <span className="font-mono tabular-nums vsmart-text-muted">{sessions.length}</span>
              </div>
              {sessions.length === 0 ? (
                <p className="text-xs vsmart-text-muted">
                  Conversations save automatically so you can resume any session after reload.
                </p>
              ) : (
                <div className="divide-y divide-[var(--vsmart-line)] rounded-2xl holo-neon-card overflow-hidden">
                  {sessions.slice(0, 5).map((sess) => {
                    const isCurrent = sess.id === activeSessionId;
                    return (
                      <div key={sess.id} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-white/[0.025] transition-colors">
                        <button
                          type="button"
                          onClick={() => onSelectSession(sess)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p
                            className={`text-xs truncate ${
                              isCurrent ? 'text-[var(--vsmart-accent)] font-semibold' : 'text-slate-200 hover:text-white'
                            }`}
                          >
                            {sess.title}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums vsmart-text-muted">
                            {sess.messages.length} msgs · {new Date(sess.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(sess.id)}
                          className="text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 p-1 rounded-lg cursor-pointer shrink-0 transition-colors"
                          aria-label="Delete session"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {panel === 'activity' && (
          <>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">Verified Executions</span>
              <span className="font-mono tabular-nums vsmart-text-muted">{toolHistory.length} total</span>
            </div>

            {toolHistory.length === 0 ? (
              <div className="p-4 rounded-2xl holo-neon-card text-xs vsmart-text-muted leading-relaxed">
                Tool executions appear here in real time with verified status and latency metrics.
              </div>
            ) : (
              <div className="divide-y divide-[var(--vsmart-line)] rounded-2xl holo-neon-card overflow-hidden">
                {toolHistory.map((item) => (
                  <div key={item.id} className="p-3 space-y-1 hover:bg-white/[0.025] transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {item.status === 'completed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : item.status === 'awaiting_confirmation' ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        ) : (
                          <Wrench className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" />
                        )}
                        <span className="font-mono text-xs text-white truncate">{item.toolName}</span>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] vsmart-text-muted shrink-0">
                        {typeof item.durationMs === 'number' ? `${item.durationMs}ms` : item.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300/85 leading-snug">{item.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {panel === 'screen' && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-white">On-Demand Visual Intelligence</span>
                <button
                  type="button"
                  onClick={onCaptureAndAnalyzeScreen}
                  disabled={analyzingScreen}
                  className="vsmart-btn-soft inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-50"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>{analyzingScreen ? 'Analyzing...' : 'Scan Screen'}</span>
                </button>
              </div>
              <p className="text-xs vsmart-text-muted mb-3">
                Captures a single frame only when clicked. Extracts visible text via OCR and identifies UI errors or controls.
              </p>

              {screenPreview ? (
                <div className="space-y-2.5">
                  <img
                    src={screenPreview}
                    alt="Captured screen preview"
                    className="w-full rounded-xl border border-[var(--vsmart-line)] object-cover max-h-44"
                  />
                  {screenAnalysis && (
                    <div className="p-3 rounded-2xl holo-neon-card text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {screenAnalysis}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-5 rounded-2xl bg-white/[0.02] border border-dashed border-[var(--vsmart-line)] text-xs vsmart-text-muted text-center">
                  No screen captured yet.
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[var(--vsmart-line)]">
              <p className="text-xs font-semibold text-white mb-2">Quick Workspace Documents</p>
              <div className="divide-y divide-[var(--vsmart-line)] rounded-2xl holo-neon-card overflow-hidden">
                {workspaceFiles.slice(0, 6).map((f) => (
                  <div key={f.path} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-white/[0.025] transition-colors">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" />
                      <span className="text-xs text-slate-200 truncate">{f.path}</span>
                    </div>
                    {f.type === 'file' && (
                      <button
                        type="button"
                        onClick={() => onAskAboutFile(f.path)}
                        className="text-[11px] font-semibold vsmart-text-accent hover:text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        Summarize
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {panel === 'reminders' && (
          <div className="space-y-4">
            <form onSubmit={handleAdd} className="flex items-center gap-2">
              <input
                type="text"
                value={newReminder}
                onChange={(e) => setNewReminder(e.target.value)}
                placeholder="Add quick reminder..."
                className="vsmart-input flex-1 min-w-0 px-3 py-2 text-xs rounded-xl"
              />
              <button
                type="submit"
                className="holo-gloss-btn vsmart-btn-primary p-2 rounded-xl text-white cursor-pointer shrink-0"
                aria-label="Add reminder"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div>
              <p className="text-xs font-semibold text-white mb-2">Reminders</p>
              <div className="divide-y divide-[var(--vsmart-line)] rounded-2xl holo-neon-card overflow-hidden">
                {reminders.length === 0 ? (
                  <p className="p-3.5 text-xs vsmart-text-muted">No reminders yet.</p>
                ) : (
                  reminders.map((r) => (
                    <div key={r.id} className="flex items-start justify-between gap-2 p-2.5 hover:bg-white/[0.025] transition-colors">
                      <button
                        type="button"
                        onClick={() => onToggleReminder(r.id, !r.completed)}
                        className="flex items-start gap-2 text-left min-w-0 cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            r.completed
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                              : 'border-[var(--vsmart-border)]/70'
                          }`}
                        >
                          {r.completed && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={`text-xs leading-snug ${
                            r.completed ? 'line-through text-slate-500' : 'text-slate-100'
                          }`}
                        >
                          {r.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReminder(r.id)}
                        className="text-slate-400 hover:text-rose-300 p-0.5 cursor-pointer shrink-0 transition-colors"
                        aria-label="Delete reminder"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-white mb-2">Tasks</p>
              <div className="divide-y divide-[var(--vsmart-line)] rounded-2xl holo-neon-card overflow-hidden">
                {tasks.length === 0 ? (
                  <p className="p-3.5 text-xs vsmart-text-muted">No tasks queued.</p>
                ) : (
                  tasks.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 p-2.5 hover:bg-white/[0.025] transition-colors">
                      <button
                        type="button"
                        onClick={() => onToggleTask(t.id, t.status === 'done' ? 'todo' : 'done')}
                        className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            t.status === 'done'
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                              : 'border-[var(--vsmart-border)]/70'
                          }`}
                        >
                          {t.status === 'done' && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={`text-xs truncate ${
                            t.status === 'done' ? 'line-through text-slate-500' : 'text-slate-100'
                          }`}
                        >
                          {t.title}
                        </span>
                      </button>
                      <span className="text-[11px] font-mono vsmart-text-muted shrink-0">{t.priority}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
