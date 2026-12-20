import { useEffect, useMemo, useState } from 'react';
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
  Minimize2,
  Monitor,
  Play,
  RefreshCw,
  ShieldAlert,
  Square,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AppChoiceOption,
  ChatMessage,
  PendingConfirmation,
} from '../../shared/types.ts';
import type { ActiveManagedServerSummary } from './LiveActionMonitor.tsx';

export type LiveStageScreen = 'code' | 'terminal' | 'preview';

export interface LiveCodeFileEntry {
  key: string;
  projectName?: string;
  path: string;
  content: string;
  lineCount: number;
  action: 'created' | 'patched' | 'opened' | 'writing';
  editorName?: string;
  timestamp: string;
}

export interface LiveTerminalEntry {
  id: string;
  title: string;
  command: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  durationMs?: number;
  status: 'waiting_permission' | 'running' | 'verified' | 'failed' | 'cancelled';
  timestamp: string;
  confirmation?: PendingConfirmation;
  messageId?: string;
  url?: string;
  port?: number;
  pid?: number;
}

export interface LiveWorkspaceSnapshot {
  projectName?: string;
  editorName?: string;
  files: LiveCodeFileEntry[];
  terminalEntries: LiveTerminalEntry[];
  previewUrl?: string;
  liveServerUrl?: string;
  liveServerPort?: number;
  liveServerPid?: number | null;
  pendingConfirmation?: { messageId: string; confirmation: PendingConfirmation };
  appChoice?: {
    category: string;
    prompt: string;
    options: AppChoiceOption[];
  };
  suggestedScreen: LiveStageScreen;
  activeStatus: 'idle' | 'writing' | 'waiting_permission' | 'running' | 'live' | 'failed';
  activeLabel: string;
  bgHiddenCount: number;
  hasImportantVisuals: boolean;
}

const BACKGROUND_ONLY_TOOLS = new Set([
  'get_task_context',
  'update_task_context',
  'inspect_environment',
  'list_files',
  'list_project_files',
  'search_codebase',
  'save_memory',
  'get_system_status',
  'get_daily_briefing',
  'list_reminders',
]);

function asStr(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function asNum(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function extractLiveWorkspaceSnapshot(
  messages: ChatMessage[],
  activeServers: ActiveManagedServerSummary[] = []
): LiveWorkspaceSnapshot {
  const fileMap = new Map<string, LiveCodeFileEntry>();
  const terminalEntries: LiveTerminalEntry[] = [];
  let projectName: string | undefined;
  let editorName: string | undefined;
  let previewUrl: string | undefined;
  let liveServerUrl: string | undefined;
  let liveServerPort: number | undefined;
  let liveServerPid: number | null | undefined;
  let pendingConfirmation: LiveWorkspaceSnapshot['pendingConfirmation'];
  let appChoice: LiveWorkspaceSnapshot['appChoice'];
  let bgHiddenCount = 0;
  let lastVisualKind: LiveStageScreen | null = null;
  let activeStatus: LiveWorkspaceSnapshot['activeStatus'] = 'idle';
  let activeLabel = 'Waiting for visual task';

  for (const msg of messages) {
    if (msg.pendingConfirmation) {
      const conf = msg.pendingConfirmation;
      pendingConfirmation = { messageId: msg.id, confirmation: conf };
      const isServerOrCmd =
        conf.toolName === 'start_local_server' ||
        conf.toolName === 'stop_local_server' ||
        conf.toolName === 'run_system_command' ||
        conf.toolName === 'run_approved_dev_command';
      const cmdPreview =
        asStr(conf.args.command) ||
        (conf.toolName === 'start_local_server'
          ? `node-static-server "Projects/${asStr(conf.args.projectName) ?? 'latest'}"${
              asNum(conf.args.port) ? ` --port ${asNum(conf.args.port)}` : ''
            }`
          : conf.toolName === 'stop_local_server'
            ? `stop-local-server "${asStr(conf.args.target) ?? 'latest'}"`
            : `${conf.toolName}`);

      terminalEntries.push({
        id: `conf_${conf.id}`,
        title:
          conf.toolName === 'start_local_server'
            ? 'Permission Required: Start Local Server'
            : conf.toolName === 'stop_local_server'
              ? 'Permission Required: Stop Local Server'
              : conf.toolName === 'run_system_command'
                ? 'Permission Required: Run Command'
                : `Permission Required: ${conf.toolName.replace(/_/g, ' ')}`,
        command: cmdPreview,
        stdout: isServerOrCmd ? conf.impact : conf.reason,
        status: 'waiting_permission',
        timestamp: conf.createdAt || msg.timestamp,
        confirmation: conf,
        messageId: msg.id,
        port: asNum(conf.args.port),
      });
      if (asStr(conf.args.projectName)) projectName = asStr(conf.args.projectName);
      lastVisualKind = 'terminal';
      activeStatus = 'waiting_permission';
      activeLabel =
        conf.toolName === 'start_local_server'
          ? 'Waiting permission to start local server'
          : 'Waiting for your command approval';
    }

    if (!msg.toolCalls || msg.toolCalls.length === 0) continue;

    for (const tc of msg.toolCalls) {
      if (BACKGROUND_ONLY_TOOLS.has(tc.toolName)) {
        bgHiddenCount += 1;
        continue;
      }

      const data = tc.data ?? {};
      const tcProj = asStr(data.projectName) || asStr(tc.args.projectName);
      if (tcProj) projectName = tcProj;

      if (tc.toolName === 'scaffold_project') {
        const previews = Array.isArray(data.filePreviews)
          ? (data.filePreviews as Array<{ path?: string; content?: string; lineCount?: number }>)
          : [];
        const writtenFiles = Array.isArray(data.writtenFiles)
          ? data.writtenFiles.map(String)
          : [];

        if (previews.length > 0) {
          for (const fp of previews) {
            const p = asStr(fp.path);
            if (!p) continue;
            const content = typeof fp.content === 'string' ? fp.content : '';
            const key = `${tcProj ?? 'ws'}:${p}`;
            fileMap.set(key, {
              key,
              projectName: tcProj,
              path: p,
              content,
              lineCount: asNum(fp.lineCount) ?? Math.max(1, content.split(/\r?\n/).length),
              action: tc.status === 'running' ? 'writing' : 'created',
              timestamp: tc.timestamp,
            });
          }
        } else if (writtenFiles.length > 0) {
          for (const p of writtenFiles) {
            const key = `${tcProj ?? 'ws'}:${p}`;
            if (!fileMap.has(key)) {
              fileMap.set(key, {
                key,
                projectName: tcProj,
                path: p,
                content: `// Created ${p} in ${tcProj ?? 'workspace'}`,
                lineCount: 1,
                action: tc.status === 'running' ? 'writing' : 'created',
                timestamp: tc.timestamp,
              });
            }
          }
        } else if (tc.status === 'running') {
          const argFiles = Array.isArray(tc.args.files)
            ? (tc.args.files as Array<{ path?: string; content?: string }>)
            : [];
          for (const f of argFiles.slice(0, 6)) {
            const p = asStr(f.path);
            if (!p) continue;
            const content = typeof f.content === 'string' ? f.content : '';
            const key = `${tcProj ?? 'ws'}:${p}`;
            fileMap.set(key, {
              key,
              projectName: tcProj,
              path: p,
              content,
              lineCount: Math.max(1, content.split(/\r?\n/).length),
              action: 'writing',
              timestamp: tc.timestamp,
            });
          }
        }

        const pUrl = asStr(data.previewUrl);
        if (pUrl) previewUrl = pUrl;
        lastVisualKind = 'code';
        activeStatus = tc.status === 'running' ? 'writing' : tc.status === 'failed' ? 'failed' : 'live';
        activeLabel =
          tc.status === 'running'
            ? `Creating files in ${tcProj ?? 'project'}...`
            : `Created ${writtenFiles.length || fileMap.size} file(s) in ${tcProj ?? 'project'}`;
        continue;
      }

      if (tc.toolName === 'write_file' || tc.toolName === 'patch_project_file') {
        const p = asStr(data.filePath) || asStr(data.path) || asStr(tc.args.filePath);
        if (p) {
          const content =
            asStr(data.contentPreview) ??
            asStr(tc.args.content) ??
            asStr(tc.args.replacementText) ??
            `// Updated ${p}`;
          const key = `${tcProj ?? 'ws'}:${p}`;
          fileMap.set(key, {
            key,
            projectName: tcProj,
            path: p,
            content,
            lineCount: asNum(data.lineCount) ?? Math.max(1, content.split(/\r?\n/).length),
            action:
              tc.status === 'running'
                ? 'writing'
                : tc.toolName === 'patch_project_file'
                  ? 'patched'
                  : 'created',
            timestamp: tc.timestamp,
          });
        }
        lastVisualKind = 'code';
        activeStatus = tc.status === 'running' ? 'writing' : tc.status === 'failed' ? 'failed' : 'live';
        activeLabel =
          tc.status === 'running'
            ? `Writing ${p ?? 'file'}...`
            : `Updated ${p ?? 'file'}`;
        continue;
      }

      if (tc.toolName === 'open_file_in_editor' || tc.toolName === 'open_project_in_editor') {
        const edName = asStr(data.editorName) || asStr(tc.args.editorId);
        if (edName) editorName = edName;
        const p = asStr(data.filePath) || asStr(tc.args.filePath);
        if (p) {
          const key = `${tcProj ?? 'ws'}:${p}`;
          const existing = fileMap.get(key);
          const content = asStr(data.contentPreview) ?? existing?.content ?? `// Opened ${p} in ${edName ?? 'editor'}`;
          fileMap.set(key, {
            key,
            projectName: tcProj,
            path: p,
            content,
            lineCount: asNum(data.lineCount) ?? existing?.lineCount ?? Math.max(1, content.split(/\r?\n/).length),
            action: 'opened',
            editorName: edName,
            timestamp: tc.timestamp,
          });
        }
        lastVisualKind = 'code';
        activeStatus = tc.status === 'running' ? 'running' : tc.status === 'failed' ? 'failed' : 'live';
        activeLabel = `Opened ${p ?? tcProj ?? 'project'} in ${edName ?? 'Editor'}`;
        continue;
      }

      if (
        tc.toolName === 'start_local_server' ||
        tc.toolName === 'stop_local_server' ||
        tc.toolName === 'run_system_command' ||
        tc.toolName === 'run_approved_dev_command' ||
        tc.toolName === 'run_project_code' ||
        tc.toolName === 'run_project_tests' ||
        tc.toolName === 'verify_project'
      ) {
        const status: LiveTerminalEntry['status'] =
          tc.status === 'running'
            ? 'running'
            : tc.status === 'awaiting_confirmation'
              ? 'waiting_permission'
              : tc.status === 'cancelled'
                ? 'cancelled'
                : tc.status === 'completed'
                  ? 'verified'
                  : 'failed';
        const url = asStr(data.url);
        const port = asNum(data.port);
        const pid = asNum(data.pid);

        if (tc.toolName === 'start_local_server' && tc.status === 'completed' && url) {
          liveServerUrl = url;
          liveServerPort = port;
          liveServerPid = pid ?? null;
          previewUrl = url;
          lastVisualKind = 'preview';
          activeStatus = 'live';
          activeLabel = `Server LIVE at ${url}`;
        } else if (tc.toolName === 'stop_local_server' && tc.status === 'completed') {
          liveServerUrl = undefined;
          liveServerPort = undefined;
          liveServerPid = undefined;
          lastVisualKind = 'terminal';
          activeStatus = 'idle';
          activeLabel = 'Local server stopped';
        } else {
          lastVisualKind = 'terminal';
          activeStatus =
            status === 'running'
              ? 'running'
              : status === 'waiting_permission'
                ? 'waiting_permission'
                : status === 'failed'
                  ? 'failed'
                  : 'live';
          activeLabel =
            status === 'running'
              ? `Running ${tc.toolName.replace(/_/g, ' ')}...`
              : status === 'waiting_permission'
                ? 'Waiting for command permission'
                : tc.summary.slice(0, 72);
        }

        terminalEntries.push({
          id: tc.id,
          title: tc.toolName.replace(/_/g, ' '),
          command:
            asStr(data.command) ||
            asStr(tc.args.command) ||
            asStr(tc.args.presetCommand) ||
            tc.toolName,
          stdout: asStr(data.stdout) || asStr(data.syntaxOutput) || (status === 'running' ? 'Executing...' : undefined),
          stderr: asStr(data.stderr),
          exitCode: asNum(data.exitCode),
          durationMs: tc.durationMs,
          status,
          timestamp: tc.timestamp,
          url,
          port,
          pid,
        });
        continue;
      }

      if (tc.toolName === 'open_project_preview') {
        const pUrl = asStr(data.previewUrl) || asStr(data.url);
        if (pUrl) {
          previewUrl = pUrl;
          lastVisualKind = 'preview';
          activeStatus = 'live';
          activeLabel = `Live preview ready for ${tcProj ?? 'project'}`;
        }
        continue;
      }

      if (tc.toolName === 'choose_app_for_task') {
        if (data.status === 'needs_app_choice' && Array.isArray(data.options)) {
          appChoice = {
            category: asStr(data.category) || 'code_editor',
            prompt:
              asStr(data.prompt) ||
              'Multiple apps match this task — choose your preferred app once:',
            options: data.options as AppChoiceOption[],
          };
          activeStatus = 'waiting_permission';
          activeLabel = 'Choose preferred app';
        } else {
          bgHiddenCount += 1;
        }
        continue;
      }
    }
  }

  // Merge active server registry if running
  if (activeServers.length > 0 && !liveServerUrl) {
    const first = activeServers[0];
    liveServerUrl = first.url;
    liveServerPort = first.port;
    liveServerPid = first.pid;
    if (!previewUrl) previewUrl = first.url;
    if (!projectName) projectName = first.projectName;
  }

  const files = Array.from(fileMap.values());
  const suggestedScreen: LiveStageScreen =
    lastVisualKind ??
    (files.length > 0 ? 'code' : terminalEntries.length > 0 ? 'terminal' : previewUrl ? 'preview' : 'code');

  const hasImportantVisuals =
    files.length > 0 ||
    terminalEntries.length > 0 ||
    Boolean(previewUrl) ||
    Boolean(pendingConfirmation) ||
    Boolean(appChoice);

  return {
    projectName,
    editorName,
    files,
    terminalEntries: terminalEntries.slice().reverse(),
    previewUrl,
    liveServerUrl,
    liveServerPort,
    liveServerPid,
    pendingConfirmation,
    appChoice,
    suggestedScreen,
    activeStatus,
    activeLabel,
    bgHiddenCount,
    hasImportantVisuals,
  };
}

function useFastTypewriter(fullText: string, animate: boolean, fileKey: string): string {
  const isBrowser = typeof window !== 'undefined';
  const [shown, setShown] = useState<string>(() => (animate && isBrowser ? '' : fullText));

  useEffect(() => {
    if (!animate || !isBrowser || !fullText) {
      setShown(fullText);
      return;
    }

    let cursor = 0;
    const total = fullText.length;
    // Fast visual typing: completes in ~0.45s - 0.9s max regardless of file size
    const chunkSize = Math.max(24, Math.ceil(total / 26));
    setShown(fullText.slice(0, chunkSize));
    cursor = chunkSize;

    const timer = window.setInterval(() => {
      cursor += chunkSize;
      if (cursor >= total) {
        setShown(fullText);
        window.clearInterval(timer);
      } else {
        setShown(fullText.slice(0, cursor));
      }
    }, 20);

    return () => window.clearInterval(timer);
  }, [animate, fileKey, fullText, isBrowser]);

  return shown;
}

export interface LiveExecutionStageProps {
  messages: ChatMessage[];
  preferredEditorName?: string;
  preferredBrowserName?: string;
  activeServers?: ActiveManagedServerSummary[];
  expanded?: boolean;
  onToggleExpand?: () => void;
  onClose?: () => void;
  onApproveConfirmation?: (messageId: string, confirmation: PendingConfirmation) => void;
  onDenyConfirmation?: (messageId: string, confirmation: PendingConfirmation) => void;
  onOpenUrl?: (url: string) => void;
  onStopServer?: (target: string | number) => void;
  onOpenProjectInStudio?: (projectName: string) => void;
  onOpenProjectInEditorChooser?: (projectName: string, hasHtmlPreview?: boolean) => void;
  onSelectAppChoice?: (category: string, option: AppChoiceOption) => void;
}

export function LiveExecutionStage({
  messages,
  preferredEditorName,
  preferredBrowserName,
  activeServers = [],
  expanded = false,
  onToggleExpand,
  onClose,
  onApproveConfirmation,
  onDenyConfirmation,
  onOpenUrl,
  onStopServer,
  onOpenProjectInStudio,
  onOpenProjectInEditorChooser,
  onSelectAppChoice,
}: LiveExecutionStageProps) {
  const snapshot = useMemo(
    () => extractLiveWorkspaceSnapshot(messages, activeServers),
    [messages, activeServers]
  );

  const [activeScreen, setActiveScreen] = useState<LiveStageScreen>(snapshot.suggestedScreen);
  const [selectedFileKey, setSelectedFileKey] = useState<string | null>(null);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [seenFileSignatures, setSeenFileSignatures] = useState<Record<string, number>>({});

  // Auto-switch screen when an important visual phase happens
  useEffect(() => {
    setActiveScreen(snapshot.suggestedScreen);
  }, [
    snapshot.suggestedScreen,
    snapshot.pendingConfirmation?.confirmation.id,
    snapshot.liveServerUrl,
    snapshot.files.length,
    snapshot.terminalEntries.length,
  ]);

  // Auto-focus latest written/created file
  useEffect(() => {
    if (snapshot.files.length === 0) return;
    const latest = snapshot.files[snapshot.files.length - 1];
    setSelectedFileKey((prev) => (prev && snapshot.files.some((f) => f.key === prev) ? prev : latest.key));
  }, [snapshot.files]);

  const activeFile = useMemo(() => {
    if (snapshot.files.length === 0) return null;
    return (
      snapshot.files.find((f) => f.key === selectedFileKey) ??
      snapshot.files[snapshot.files.length - 1]
    );
  }, [selectedFileKey, snapshot.files]);

  const activeSig = activeFile ? `${activeFile.key}:${activeFile.content.length}` : '';
  const shouldAnimateTyping = Boolean(
    activeFile &&
      (activeFile.action === 'created' ||
        activeFile.action === 'patched' ||
        activeFile.action === 'writing') &&
      !seenFileSignatures[activeSig]
  );

  useEffect(() => {
    if (!activeSig) return;
    const id = typeof window !== 'undefined'
      ? window.setTimeout(() => {
          setSeenFileSignatures((prev) => (prev[activeSig] ? prev : { ...prev, [activeSig]: 1 }));
        }, 900)
      : undefined;
    return () => {
      if (id !== undefined && typeof window !== 'undefined') window.clearTimeout(id);
    };
  }, [activeSig]);

  const typedCode = useFastTypewriter(
    activeFile?.content ?? '',
    shouldAnimateTyping,
    activeSig
  );
  const codeLines = useMemo(() => typedCode.split(/\r?\n/), [typedCode]);
  const effectivePreviewUrl = snapshot.liveServerUrl || snapshot.previewUrl;

  const statusPillClass =
    snapshot.activeStatus === 'waiting_permission'
      ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
      : snapshot.activeStatus === 'writing' || snapshot.activeStatus === 'running'
        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
        : snapshot.activeStatus === 'failed'
          ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
          : snapshot.activeStatus === 'live'
            ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
            : 'bg-slate-700/40 text-slate-200 border-slate-500/40';

  return (
    <section
      data-testid="live-execution-stage"
      className={`vsmart-popover flex flex-col rounded-2xl overflow-hidden ${
        expanded ? 'fixed inset-3 z-50' : 'w-full h-full min-h-[380px]'
      }`}
    >
      {/* Top Window Bar */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white/[0.03] border-b border-[var(--vsmart-line)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white truncate">
                Live Workspace{snapshot.projectName ? ` — ${snapshot.projectName}` : ''}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${statusPillClass}`}
              >
                {(snapshot.activeStatus === 'writing' || snapshot.activeStatus === 'running') && (
                  <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" aria-hidden="true" />
                )}
                {snapshot.activeStatus === 'waiting_permission' && (
                  <ShieldAlert className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                )}
                {snapshot.activeStatus === 'live' && (
                  <CheckCircle2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                )}
                <span>{snapshot.activeLabel}</span>
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5 truncate">
              <span>Editor: {snapshot.editorName || preferredEditorName || 'Auto'}</span>
              <span aria-hidden="true">·</span>
              <span>Browser: {preferredBrowserName || 'Default'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {snapshot.projectName && onOpenProjectInEditorChooser && (
            <button
              type="button"
              onClick={() =>
                onOpenProjectInEditorChooser(snapshot.projectName!, Boolean(effectivePreviewUrl))
              }
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 border border-amber-400/45 cursor-pointer transition-colors"
            >
              <Monitor className="w-3 h-3" aria-hidden="true" />
              <span>VS Code / Editor</span>
            </button>
          )}
          {snapshot.projectName && onOpenProjectInStudio && (
            <button
              type="button"
              onClick={() => onOpenProjectInStudio(snapshot.projectName!)}
              className="vsmart-btn-soft hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-all"
            >
              <Code2 className="w-3 h-3" aria-hidden="true" />
              <span>Code Studio</span>
            </button>
          )}
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-700/80 border border-slate-600/50 cursor-pointer"
              title={expanded ? 'Exit full screen' : 'Expand live screen'}
              aria-label={expanded ? 'Minimize live workspace' : 'Expand live workspace'}
            >
              {expanded ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white bg-slate-800/70 hover:bg-rose-900/60 border border-slate-600/50 cursor-pointer"
              title="Minimize live screen"
              aria-label="Close live workspace"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Multi-App Software Choice Banner (asks once & locks in) */}
      {snapshot.appChoice && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-violet-950/50 border-b border-violet-400/40">
          <div className="flex items-center gap-2 text-xs text-violet-100">
            <AppWindow className="w-4 h-4 text-violet-300 shrink-0" aria-hidden="true" />
            <span>{snapshot.appChoice.prompt}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {snapshot.appChoice.options.map((opt) => (
              <button
                key={opt.appId}
                type="button"
                onClick={() => onSelectAppChoice?.(snapshot.appChoice!.category, opt)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-violet-500/25 hover:bg-violet-500/45 text-white border border-violet-300/55 cursor-pointer transition-colors"
              >
                <span>{opt.appName}</span>
                {opt.badge && <span className="text-[9px] text-violet-200/80">({opt.badge})</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Prominent Permission Gate Banner when waiting for CMD / Server Approval */}
      {snapshot.pendingConfirmation && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-amber-950/45 border-b border-amber-400/50">
          <div className="flex items-center gap-2 min-w-0 text-xs text-amber-100">
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="truncate font-semibold">
              {snapshot.pendingConfirmation.confirmation.impact}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onApproveConfirmation?.(
                  snapshot.pendingConfirmation!.messageId,
                  snapshot.pendingConfirmation!.confirmation
                )
              }
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/30 hover:bg-emerald-500/45 text-emerald-100 border border-emerald-400/60 cursor-pointer transition-colors"
            >
              <Play className="w-3 h-3" aria-hidden="true" />
              Approve &amp; Run
            </button>
            <button
              type="button"
              onClick={() =>
                onDenyConfirmation?.(
                  snapshot.pendingConfirmation!.messageId,
                  snapshot.pendingConfirmation!.confirmation
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-rose-900/50 text-slate-200 border border-slate-600/60 cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Screen Switcher Tabs */}
      <nav
        aria-label="Live execution screens"
        className="shrink-0 flex items-center gap-1 px-3 py-1.5 bg-black/20 border-b border-[var(--vsmart-line)]"
      >
        <button
          type="button"
          onClick={() => setActiveScreen('code')}
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
            activeScreen === 'code'
              ? 'holo-gloss-btn vsmart-chip-active text-white'
              : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Code &amp; Files ({snapshot.files.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveScreen('terminal')}
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
            activeScreen === 'terminal'
              ? 'bg-amber-500/20 text-amber-100 border border-amber-400/55 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Terminal &amp; CMD ({snapshot.terminalEntries.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveScreen('preview')}
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
            activeScreen === 'preview'
              ? 'bg-emerald-500/20 text-emerald-100 border border-emerald-400/55 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            Live Preview
            {snapshot.liveServerUrl ? ' ●' : ''}
          </span>
        </button>
      </nav>

      {/* Main Screen Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {activeScreen === 'code' && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col sm:flex-row">
            {/* Left File Explorer */}
            <aside className="sm:w-52 shrink-0 bg-black/25 border-b sm:border-b-0 sm:border-r border-[var(--vsmart-line)] overflow-y-auto p-2">
              <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider vsmart-text-muted">
                <span className="inline-flex items-center gap-1">
                  <FolderOpen className="w-3 h-3 text-[var(--vsmart-accent)]" aria-hidden="true" />
                  Explorer
                </span>
                <span>{snapshot.files.length}</span>
              </div>
              {snapshot.files.length === 0 ? (
                <p className="px-2 py-3 text-[11px] text-slate-500">
                  Jab files banengi ya code likha jayega, yahan live dikhega.
                </p>
              ) : (
                <ul className="mt-1 space-y-0.5">
                  {snapshot.files.map((file) => {
                    const isActive = activeFile?.key === file.key;
                    return (
                      <li key={file.key}>
                        <button
                          type="button"
                          onClick={() => setSelectedFileKey(file.key)}
                          className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-left text-[11px] cursor-pointer transition-all ${
                            isActive
                              ? 'bg-[var(--vsmart-accent)]/16 text-white border border-[var(--vsmart-border)]/65'
                              : 'text-slate-300 hover:bg-white/[0.05] border border-transparent'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0 truncate font-mono">
                            <FileCode2 className="w-3 h-3 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
                            <span className="truncate">{file.path}</span>
                          </span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                              file.action === 'writing'
                                ? 'bg-cyan-500/25 text-cyan-200 animate-pulse'
                                : file.action === 'patched'
                                  ? 'bg-amber-500/20 text-amber-200'
                                  : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {file.action === 'writing' ? '...' : `${file.lineCount}L`}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>

            {/* Right Code Editor Pane */}
            <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-black/35">
              {activeFile ? (
                <>
                  <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 bg-white/[0.03] border-b border-[var(--vsmart-line)] text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold vsmart-text-accent truncate">
                        {activeFile.path}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {activeFile.action === 'writing'
                          ? 'Typing live...'
                          : activeFile.action === 'patched'
                            ? 'Patched'
                            : activeFile.action === 'opened'
                              ? `Opened${activeFile.editorName ? ` in ${activeFile.editorName}` : ''}`
                              : 'Created'}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {codeLines.length} lines
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed">
                    {codeLines.map((line, idx) => (
                      <div key={`${activeFile.key}-${idx}`} className="flex gap-3 hover:bg-cyan-500/5">
                        <span className="w-8 text-right select-none text-slate-600 shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-slate-100 whitespace-pre break-all">
                          {line || ' '}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                  <Activity className="w-8 h-8 text-cyan-400/60 mb-2" aria-hidden="true" />
                  <p className="text-sm font-semibold text-slate-200">
                    Code Screen Ready
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs">
                    Boliye &quot;VS Code mai calculator website banao aur run karo&quot; — files create hote hi code live yahan dikhega.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeScreen === 'terminal' && (
          <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3 bg-black/35 space-y-2.5 font-mono text-[11px]">
            {snapshot.terminalEntries.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 font-sans">
                <Terminal className="w-8 h-8 text-amber-400/60 mb-2" aria-hidden="true" />
                <p className="text-sm font-semibold text-white">Terminal Ready</p>
                <p className="text-xs vsmart-text-muted mt-1 max-w-xs">
                  CMD commands, permission prompts, server startup logs, aur test output live yahan aayega.
                </p>
              </div>
            ) : (
              snapshot.terminalEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-xl border p-3 ${
                    entry.status === 'waiting_permission'
                      ? 'bg-amber-950/35 border-amber-400/55'
                      : entry.status === 'failed'
                        ? 'bg-rose-950/35 border-rose-400/50'
                        : entry.status === 'verified'
                          ? 'bg-emerald-950/25 border-emerald-400/35'
                          : 'bg-[var(--vsmart-surface-soft)] border-[var(--vsmart-line)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5 font-sans">
                    <span className="text-xs font-semibold text-slate-100">{entry.title}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        entry.status === 'waiting_permission'
                          ? 'bg-amber-500/20 text-amber-200'
                          : entry.status === 'running'
                            ? 'bg-cyan-500/20 text-cyan-200'
                            : entry.status === 'verified'
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : entry.status === 'cancelled'
                                ? 'bg-slate-600/30 text-slate-300'
                                : 'bg-rose-500/20 text-rose-200'
                      }`}
                    >
                      {entry.status === 'running' && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                      {entry.status === 'failed' && <XCircle className="w-2.5 h-2.5" />}
                      {entry.status === 'verified' && <CheckCircle2 className="w-2.5 h-2.5" />}
                      {entry.status === 'waiting_permission' ? 'Permission' : entry.status}
                    </span>
                  </div>
                  <div className="text-cyan-300 whitespace-pre-wrap break-all">
                    $ {entry.command}
                  </div>
                  {entry.stdout && (
                    <pre className="mt-1.5 text-emerald-200/90 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                      {entry.stdout}
                    </pre>
                  )}
                  {entry.stderr && (
                    <pre className="mt-1.5 text-rose-300 whitespace-pre-wrap break-words max-h-32 overflow-y-auto">
                      {entry.stderr}
                    </pre>
                  )}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 font-sans">
                    <div className="flex items-center gap-3">
                      {typeof entry.exitCode === 'number' && <span>exit {entry.exitCode}</span>}
                      {typeof entry.durationMs === 'number' && <span>{entry.durationMs}ms</span>}
                      {entry.pid && <span>PID {entry.pid}</span>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {entry.confirmation && entry.messageId && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onApproveConfirmation?.(entry.messageId!, entry.confirmation!)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 border border-emerald-400/50 font-semibold cursor-pointer"
                          >
                            <Play className="w-3 h-3" aria-hidden="true" />
                            Approve &amp; Run
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDenyConfirmation?.(entry.messageId!, entry.confirmation!)
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-900/50 text-slate-200 border border-slate-600/60 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      {entry.url && onOpenUrl && (
                        <button
                          type="button"
                          onClick={() => onOpenUrl(entry.url!)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-100 border border-sky-400/45 font-semibold cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          Open {entry.url}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeScreen === 'preview' && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-black/30">
            {effectivePreviewUrl ? (
              <>
                <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 bg-white/[0.03] border-b border-[var(--vsmart-line)]">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        snapshot.liveServerUrl ? 'bg-emerald-400 animate-pulse' : 'bg-cyan-400'
                      }`}
                    />
                    <span className="font-mono text-[11px] text-emerald-100 truncate">
                      {effectivePreviewUrl}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewNonce((n) => n + 1)}
                      className="p-1 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-600/60 cursor-pointer"
                      title="Reload preview"
                      aria-label="Reload preview"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    </button>
                    {onOpenUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenUrl(effectivePreviewUrl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 border border-emerald-400/50 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        Browser
                      </button>
                    )}
                    {snapshot.liveServerUrl && onStopServer && (
                      <button
                        type="button"
                        onClick={() =>
                          onStopServer(snapshot.projectName || snapshot.liveServerPort || '')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/45 cursor-pointer"
                      >
                        <Square className="w-3 h-3" aria-hidden="true" />
                        Stop
                      </button>
                    )}
                  </div>
                </div>
                <iframe
                  key={`${effectivePreviewUrl}-${previewNonce}`}
                  src={effectivePreviewUrl}
                  title="Live Project Preview"
                  sandbox="allow-scripts allow-forms allow-same-origin"
                  className="flex-1 w-full bg-white border-0"
                />
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                <Globe className="w-8 h-8 text-emerald-400/60 mb-2" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-200">Live App Preview</p>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  Project banne ya local server start hone ke baad live chalne wali app yahin embed hogi.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
