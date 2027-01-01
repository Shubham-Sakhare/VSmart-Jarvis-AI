import React, { useMemo } from 'react';
import {
  Activity,
  AppWindow,
  CheckCircle2,
  Code2,
  ExternalLink,
  FileCode2,
  FolderOpen,
  Globe,
  Loader2,
  Maximize2,
  Play,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  AppChoiceOption,
  ChatMessage,
  LiveActionEvent,
  PendingConfirmation,
} from '../../shared/types.ts';

export interface ActiveManagedServerSummary {
  projectName: string;
  url: string;
  port: number;
  pid: number | null;
  command: string;
  logs?: string[];
}

export interface LiveActionMonitorProps {
  messages: ChatMessage[];
  preferredEditorName?: string;
  preferredBrowserName?: string;
  activeServers?: ActiveManagedServerSummary[];
  onApproveConfirmation?: (messageId: string, confirmation: PendingConfirmation) => void;
  onDenyConfirmation?: (messageId: string, confirmation: PendingConfirmation) => void;
  onOpenUrl?: (url: string) => void;
  onStopServer?: (target: string | number) => void;
  onOpenFileInStudio?: (projectName: string, filePath?: string) => void;
  onSelectAppChoice?: (category: string, option: AppChoiceOption) => void;
  onOpenFullStage?: () => void;
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function asNumber(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function deriveLiveActionEvents(messages: ChatMessage[]): LiveActionEvent[] {
  const events: LiveActionEvent[] = [];

  for (const msg of messages) {
    if (msg.pendingConfirmation) {
      const conf = msg.pendingConfirmation;
      const isCmd =
        conf.toolName === 'run_system_command' ||
        conf.toolName === 'start_local_server' ||
        conf.toolName === 'stop_local_server' ||
        conf.toolName === 'run_approved_dev_command';
      const cmdPreview =
        asString(conf.args.command) ||
        (conf.toolName === 'start_local_server'
          ? `node-static-server "${asString(conf.args.projectName) ?? 'latest project'}"${
              asNumber(conf.args.port) ? ` --port ${asNumber(conf.args.port)}` : ''
            }`
          : conf.toolName === 'stop_local_server'
            ? `stop-local-server "${asString(conf.args.target) ?? 'latest'}"`
            : undefined);

      events.push({
        id: `conf_${conf.id}`,
        kind: isCmd ? 'cmd_requested' : 'tool_step',
        title:
          conf.toolName === 'start_local_server'
            ? 'Permission: Start Local Server'
            : conf.toolName === 'stop_local_server'
              ? 'Permission: Stop Local Server'
              : conf.toolName === 'run_system_command'
                ? 'Permission: Run CMD Command'
                : `Permission: ${conf.toolName.replace(/_/g, ' ')}`,
        subtitle: conf.impact || conf.reason,
        status: 'waiting_permission',
        timestamp: conf.createdAt || msg.timestamp,
        projectName: asString(conf.args.projectName),
        command: cmdPreview,
        port: asNumber(conf.args.port),
        confirmation: conf,
        messageId: msg.id,
      });
    }

    if (!msg.toolCalls || msg.toolCalls.length === 0) continue;

    for (const tc of msg.toolCalls) {
      const data = tc.data ?? {};
      const status: LiveActionEvent['status'] =
        tc.status === 'running'
          ? 'running'
          : tc.status === 'awaiting_confirmation'
            ? 'waiting_permission'
            : tc.status === 'cancelled'
              ? 'cancelled'
              : tc.status === 'completed'
                ? 'verified'
                : 'failed';

      if (tc.toolName === 'scaffold_project' || tc.toolName === 'write_file') {
        const writtenFiles = Array.isArray(data.writtenFiles)
          ? data.writtenFiles.map(String)
          : [];
        const filePath =
          asString(data.path) ||
          asString(tc.args.filePath) ||
          writtenFiles[0];
        events.push({
          id: tc.id,
          kind: 'file_created',
          title:
            writtenFiles.length > 1
              ? `Created ${writtenFiles.length} files`
              : `Created ${filePath ?? 'file'}`,
          subtitle: writtenFiles.length > 1 ? writtenFiles.slice(0, 4).join(', ') : tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          projectName: asString(data.projectName) || asString(tc.args.projectName),
          filePath,
          url: asString(data.previewUrl),
        });
        continue;
      }

      if (tc.toolName === 'patch_project_file') {
        events.push({
          id: tc.id,
          kind: 'file_patched',
          title: `Updated ${asString(data.path) || asString(tc.args.filePath) || 'file'}`,
          subtitle: tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          projectName: asString(data.projectName) || asString(tc.args.projectName),
          filePath: asString(data.path) || asString(tc.args.filePath),
        });
        continue;
      }

      if (tc.toolName === 'delete_file') {
        events.push({
          id: tc.id,
          kind: 'file_deleted',
          title: `Deleted ${asString(tc.args.filePath) || 'file'}`,
          subtitle: tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
        });
        continue;
      }

      if (tc.toolName === 'open_file_in_editor' || tc.toolName === 'open_project_in_editor') {
        events.push({
          id: tc.id,
          kind: 'editor_opened',
          title: `Opened in ${asString(data.editorName) || asString(tc.args.editorId) || 'Code Editor'}`,
          subtitle: tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          projectName: asString(data.projectName) || asString(tc.args.projectName),
          filePath: asString(data.filePath) || asString(tc.args.filePath),
          editorId: asString(data.editorId),
          editorName: asString(data.editorName),
        });
        continue;
      }

      if (tc.toolName === 'start_local_server') {
        events.push({
          id: tc.id,
          kind: tc.status === 'completed' ? 'server_live' : 'cmd_running',
          title:
            tc.status === 'completed'
              ? `Local Server LIVE (${asString(data.url) || 'localhost'})`
              : tc.status === 'awaiting_confirmation'
                ? 'Local Server awaiting permission'
                : tc.status === 'cancelled'
                  ? 'Local Server cancelled'
                  : 'Local Server start failed',
          subtitle: tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          projectName: asString(data.projectName) || asString(tc.args.projectName),
          command: asString(data.command) || asString(tc.args.command),
          stdout: asString(data.stdout),
          stderr: asString(data.stderr),
          url: asString(data.url),
          port: asNumber(data.port) ?? asNumber(tc.args.port),
          pid: asNumber(data.pid),
        });
        continue;
      }

      if (tc.toolName === 'stop_local_server') {
        events.push({
          id: tc.id,
          kind: 'server_stopped',
          title: 'Local Server Stopped',
          subtitle: tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          projectName: asString(data.projectName),
          port: asNumber(data.port),
        });
        continue;
      }

      if (tc.toolName === 'run_system_command' || tc.toolName === 'run_approved_dev_command') {
        events.push({
          id: tc.id,
          kind: status === 'running' ? 'cmd_running' : 'cmd_done',
          title: `CMD: ${asString(data.command) || asString(tc.args.command) || asString(tc.args.presetCommand) || tc.toolName}`,
          subtitle: tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          projectName: asString(tc.args.projectName),
          command: asString(data.command) || asString(tc.args.command),
          stdout: asString(data.stdout),
          stderr: asString(data.stderr),
          exitCode: asNumber(data.exitCode),
        });
        continue;
      }

      if (tc.toolName === 'choose_app_for_task') {
        const rawOptions = Array.isArray(data.options)
          ? (data.options as AppChoiceOption[])
          : [];
        const selectedApp = data.selectedApp as { appId?: string; appName?: string } | undefined;
        events.push({
          id: tc.id,
          kind: 'app_choice',
          title:
            data.status === 'needs_app_choice'
              ? 'Choose Your Default App'
              : `App Selected: ${selectedApp?.appName ?? asString(data.category) ?? 'app'}`,
          subtitle: asString(data.prompt) || tc.summary,
          status: data.status === 'needs_app_choice' ? 'waiting_permission' : status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          appChoice: {
            category: asString(data.category) || asString(tc.args.category) || 'custom',
            prompt: asString(data.prompt),
            options: rawOptions,
            selectedAppId: selectedApp?.appId,
          },
        });
        continue;
      }

      if (tc.toolName === 'open_project_preview' || tc.toolName === 'check_local_server') {
        events.push({
          id: tc.id,
          kind: tc.toolName === 'open_project_preview' ? 'browser_opened' : 'tool_step',
          title:
            tc.toolName === 'open_project_preview'
              ? `Preview: ${asString(data.projectName) || 'Project'}`
              : `Probe ${asString(data.url) || `localhost:${asNumber(data.port) ?? 3000}`}`,
          subtitle: tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          projectName: asString(data.projectName),
          url: asString(data.previewUrl) || asString(data.url),
          port: asNumber(data.port),
        });
        continue;
      }

      if (
        tc.toolName === 'run_project_code' ||
        tc.toolName === 'run_project_tests' ||
        tc.toolName === 'verify_project'
      ) {
        events.push({
          id: tc.id,
          kind: 'cmd_done',
          title: tc.toolName.replace(/_/g, ' '),
          subtitle: tc.summary,
          status,
          timestamp: tc.timestamp,
          durationMs: tc.durationMs,
          projectName: asString(data.projectName) || asString(tc.args.projectName),
          stdout: asString(data.stdout) || asString(data.syntaxOutput),
          stderr: asString(data.stderr),
          exitCode: asNumber(data.exitCode),
        });
      }
    }
  }

  return events.reverse();
}

function StatusBadge({ status }: { status: LiveActionEvent['status'] }) {
  if (status === 'waiting_permission') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/45 whitespace-nowrap">
        <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
        Permission
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--vsmart-accent)]/18 vsmart-text-accent border border-[var(--vsmart-border)]/70 whitespace-nowrap">
        <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
        Running
      </span>
    );
  }
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/45 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        Verified
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-500/20 text-slate-300 border border-slate-400/35 whitespace-nowrap">
        Cancelled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-200 border border-rose-400/45 whitespace-nowrap">
      <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
      Failed
    </span>
  );
}

function EventIcon({ kind }: { kind: LiveActionEvent['kind'] }) {
  switch (kind) {
    case 'file_created':
    case 'file_patched':
      return <FileCode2 className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />;
    case 'file_deleted':
      return <Trash2 className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />;
    case 'editor_opened':
      return <Code2 className="w-3.5 h-3.5 text-[var(--vsmart-accent-2)] shrink-0" aria-hidden="true" />;
    case 'cmd_requested':
    case 'cmd_running':
    case 'cmd_done':
      return <Terminal className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />;
    case 'server_live':
      return <Globe className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />;
    case 'server_stopped':
      return <Square className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />;
    case 'browser_opened':
      return <ExternalLink className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />;
    case 'app_choice':
      return <AppWindow className="w-3.5 h-3.5 text-violet-300 shrink-0" aria-hidden="true" />;
    default:
      return <Activity className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />;
  }
}

export function LiveActionMonitor({
  messages,
  preferredEditorName,
  preferredBrowserName,
  activeServers = [],
  onApproveConfirmation,
  onDenyConfirmation,
  onOpenUrl,
  onStopServer,
  onOpenFileInStudio,
  onSelectAppChoice,
  onOpenFullStage,
}: LiveActionMonitorProps) {
  const events = useMemo(() => deriveLiveActionEvents(messages), [messages]);
  const latestServerEvent = useMemo(
    () => events.find((e) => e.kind === 'server_live' && e.status === 'verified' && e.url),
    [events]
  );

  const displayServers: ActiveManagedServerSummary[] =
    activeServers.length > 0
      ? activeServers
      : latestServerEvent?.url
        ? [
            {
              projectName: latestServerEvent.projectName || 'Project',
              url: latestServerEvent.url,
              port: latestServerEvent.port ?? 0,
              pid: latestServerEvent.pid ?? null,
              command: latestServerEvent.command || 'node-static-server',
            },
          ]
        : [];

  return (
    <div
      data-testid="live-action-monitor"
      className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto pr-0.5"
    >
      {/* Active Chosen Software Strip */}
      <div className="holo-chamfer-wrap shrink-0">
        <section className="holo-chamfer-panel px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <Activity className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
              Live Execution Screen
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono tabular-nums vsmart-text-muted">
                {events.length} action{events.length === 1 ? '' : 's'}
              </span>
              {onOpenFullStage && (
                <button
                  type="button"
                  onClick={onOpenFullStage}
                  className="vsmart-btn-soft inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer transition-all"
                  title="Open full Live Workspace screen"
                >
                  <Maximize2 className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Full Screen</span>
                </button>
              )}
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px] vsmart-text-muted">
            <span className="inline-flex items-center gap-1">
              <Code2 className="w-3 h-3 text-[var(--vsmart-accent)]" aria-hidden="true" />
              Editor: <strong className="font-medium text-slate-100">{preferredEditorName || 'Auto / Ask Once'}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Globe className="w-3 h-3 text-[var(--vsmart-accent-2)]" aria-hidden="true" />
              Browser: <strong className="font-medium text-slate-100">{preferredBrowserName || 'Default'}</strong>
            </span>
          </div>
        </section>
      </div>

      {/* Active Live Local Servers */}
      {displayServers.map((srv) => (
        <div
          key={`${srv.projectName}-${srv.port || srv.url}`}
          className="rounded-xl bg-emerald-950/45 border border-emerald-400/50 px-3 py-2.5 shrink-0"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-emerald-200 flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                LIVE: {srv.projectName}
              </p>
              <p className="text-[10px] font-mono text-emerald-100/90 truncate mt-0.5">
                {srv.url}
                {srv.pid ? ` · PID ${srv.pid}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {onOpenUrl && (
                <button
                  type="button"
                  onClick={() => onOpenUrl(srv.url)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 border border-emerald-400/50 cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  Open
                </button>
              )}
              {onStopServer && (
                <button
                  type="button"
                  onClick={() => onStopServer(srv.projectName || srv.port)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/40 cursor-pointer transition-colors"
                  title="Stop local server"
                >
                  <Square className="w-3 h-3" aria-hidden="true" />
                  Stop
                </button>
              )}
            </div>
          </div>
          <p className="mt-1.5 text-[10px] font-mono text-emerald-200/75 truncate">
            $ {srv.command}
          </p>
        </div>
      ))}

      {/* Empty State */}
      {events.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 rounded-2xl bg-white/[0.025] border border-dashed border-[var(--vsmart-line)]">
          <Terminal className="w-7 h-7 text-[var(--vsmart-accent)]/75 mb-2" aria-hidden="true" />
          <p className="text-xs font-semibold text-white">
            Live actions yahan dikhengi
          </p>
          <p className="text-[11px] vsmart-text-muted mt-1 max-w-[230px]">
            CMD permission, terminal output, files created, editor open, local server URL & app choices sab real-time yahan aayega.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {events.map((ev) => (
            <div
              key={ev.id}
              className={`rounded-xl border px-3 py-2.5 text-xs ${
                ev.status === 'waiting_permission'
                  ? 'bg-amber-950/35 border-amber-400/50'
                  : ev.status === 'failed'
                    ? 'bg-rose-950/35 border-rose-400/45'
                    : ev.status === 'verified'
                      ? 'bg-[var(--vsmart-surface-soft)] border-[var(--vsmart-border)]/55'
                      : 'bg-[var(--vsmart-surface-soft)] border-[var(--vsmart-line)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-1.5 min-w-0">
                  <EventIcon kind={ev.kind} />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-100 leading-snug break-words">
                      {ev.title}
                    </p>
                    {ev.subtitle && (
                      <p className="text-[10.5px] text-slate-300/90 mt-0.5 leading-snug break-words">
                        {ev.subtitle}
                      </p>
                    )}
                  </div>
                </div>
                <StatusBadge status={ev.status} />
              </div>

              {/* Command & Terminal Output Viewer */}
              {(ev.command || ev.stdout || ev.stderr) && (
                <div className="mt-2 rounded-lg bg-black/50 border border-[var(--vsmart-line)] p-2 font-mono text-[10px] leading-relaxed overflow-x-auto">
                  {ev.command && (
                    <div className="text-[var(--vsmart-accent)] whitespace-pre-wrap break-all">
                      $ {ev.command}
                    </div>
                  )}
                  {ev.stdout && (
                    <pre className="text-emerald-200/90 whitespace-pre-wrap break-words mt-1 max-h-32 overflow-y-auto">
                      {ev.stdout}
                    </pre>
                  )}
                  {ev.stderr && (
                    <pre className="text-rose-300 whitespace-pre-wrap break-words mt-1 max-h-24 overflow-y-auto">
                      {ev.stderr}
                    </pre>
                  )}
                  {(typeof ev.exitCode === 'number' || typeof ev.durationMs === 'number') && (
                    <div className="mt-1 pt-1 border-t border-[var(--vsmart-line)] flex items-center gap-3 text-[9.5px] text-slate-400">
                      {typeof ev.exitCode === 'number' && <span>exit {ev.exitCode}</span>}
                      {typeof ev.durationMs === 'number' && <span>{ev.durationMs}ms</span>}
                    </div>
                  )}
                </div>
              )}

              {/* Permission Gate Buttons */}
              {ev.confirmation && ev.messageId && (
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onApproveConfirmation?.(ev.messageId!, ev.confirmation!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 border border-emerald-400/55 cursor-pointer transition-colors"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    Approve & Run
                  </button>
                  <button
                    type="button"
                    onClick={() => onDenyConfirmation?.(ev.messageId!, ev.confirmation!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800/90 hover:bg-rose-900/50 text-slate-200 border border-slate-600/60 cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Multi-App Software Choice Buttons */}
              {ev.appChoice && ev.appChoice.options.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ev.appChoice.options.map((opt) => {
                    const isPicked = ev.appChoice?.selectedAppId === opt.appId;
                    return (
                      <button
                        key={opt.appId}
                        type="button"
                        onClick={() => onSelectAppChoice?.(ev.appChoice!.category, opt)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-all ${
                          isPicked
                            ? 'holo-gloss-btn vsmart-chip-active text-white'
                            : 'vsmart-btn-soft'
                        }`}
                      >
                        <AppWindow className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{opt.appName}</span>
                        {opt.badge && (
                          <span className="text-[9px] opacity-75">({opt.badge})</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* File & URL Action Buttons */}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ev.projectName && onOpenFileInStudio && (
                  <button
                    type="button"
                    onClick={() => onOpenFileInStudio(ev.projectName!, ev.filePath)}
                    className="vsmart-btn-soft inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer transition-all"
                  >
                    <FolderOpen className="w-3 h-3" aria-hidden="true" />
                    Open in Code Studio
                  </button>
                )}
                {ev.url && onOpenUrl && (
                  <button
                    type="button"
                    onClick={() => onOpenUrl(ev.url!)}
                    className="vsmart-btn-soft inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer transition-all"
                  >
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    Open in Browser
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
