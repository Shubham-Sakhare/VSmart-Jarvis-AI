import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileDiff,
  FilePlus,
  FlaskConical,
  FolderPlus,
  Globe,
  History,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Upload,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type { AssistantStatus } from '../../shared/types.ts';

interface ProjectSummary {
  name: string;
  relPath: string;
  fileCount: number;
  hasHtmlPreview: boolean;
  hasTests: boolean;
  entryScript: string | null;
  modifiedAt: string;
}

interface ProjectFileNode {
  name: string;
  path: string;
  workspacePath: string;
  sizeBytes: number;
  extension: string;
  modifiedAt: string;
}

interface ProjectRunResult {
  ok: boolean;
  mode: 'node' | 'tsx' | 'syntax_check' | 'tests';
  entryFile?: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  checks?: Array<{ file: string; ok: boolean; error?: string }>;
  testFiles?: string[];
}

interface CodeSearchMatch {
  file: string;
  line: number;
  snippet: string;
}

interface AuditFinding {
  file: string;
  line: number;
  severity: 'error' | 'warning' | 'info';
  category: 'syntax' | 'security' | 'logic' | 'asset' | 'quality';
  message: string;
}

interface CodebaseAuditReport {
  projectName: string;
  ok: boolean;
  totalFiles: number;
  totalLines: number;
  errorCount: number;
  warningCount: number;
  languages: Record<string, number>;
  findings: AuditFinding[];
  durationMs: number;
}

interface ProjectSnapshotMeta {
  id: string;
  projectName: string;
  label: string;
  createdAt: string;
  fileCount: number;
}

interface FileDiffSummary {
  path: string;
  status: 'added' | 'removed' | 'modified' | 'unchanged';
  beforeLines: number;
  afterLines: number;
  diffLines: Array<{ type: 'ctx' | 'add' | 'del'; text: string }>;
}

interface PreviewRuntimeError {
  id: string;
  level: string;
  message: string;
  source: string;
  line: number;
  timestamp: string;
}

interface CodeStudioViewProps {
  initialProjectName?: string | null;
  refreshTick: number;
  isAiStreaming: boolean;
  voiceActive?: boolean;
  privacyMuted?: boolean;
  status?: AssistantStatus;
  interimTranscript?: string;
  latestAssistantReply?: string;
  onToggleVoice?: () => void;
  onCancelStreaming?: () => void;
  onProjectSelected?: (name: string) => void;
  onOpenInBrowser?: (projectName: string) => void;
  onOpenInEditorChooser?: (projectName: string, hasHtmlPreview: boolean) => void;
  onAskAiToBuild: (prompt: string) => void;
}

const MAX_IMPORT_FILE_BYTES = 200_000;

export function CodeStudioView({
  initialProjectName,
  refreshTick,
  isAiStreaming,
  voiceActive = false,
  privacyMuted = false,
  status = 'standby',
  interimTranscript = '',
  latestAssistantReply = '',
  onToggleVoice,
  onCancelStreaming,
  onProjectSelected,
  onOpenInBrowser,
  onOpenInEditorChooser,
  onAskAiToBuild,
}: CodeStudioViewProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [files, setFiles] = useState<ProjectFileNode[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [editorContent, setEditorContent] = useState<string>('');
  const [savedContent, setSavedContent] = useState<string>('');
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [importing, setImporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<string | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  // Left pane: Files vs Codebase Search
  const [leftTab, setLeftTab] = useState<'files' | 'search'>('files');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<CodeSearchMatch[]>([]);

  // Right pane: Live Preview vs Console & Tests vs Deep Audit vs Snapshot History/Diff
  const [rightPane, setRightPane] = useState<'preview' | 'console' | 'audit' | 'history'>('preview');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewNonce, setPreviewNonce] = useState<number>(Date.now());
  const [previewErrors, setPreviewErrors] = useState<PreviewRuntimeError[]>([]);
  const [dismissedPreviewAlert, setDismissedPreviewAlert] = useState(false);

  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<ProjectRunResult | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<CodebaseAuditReport | null>(null);

  // Snapshots, Diff & 1-Click Undo
  const [snapshots, setSnapshots] = useState<ProjectSnapshotMeta[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [activeDiffSnapshotId, setActiveDiffSnapshotId] = useState<string | null>(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [diffFiles, setDiffFiles] = useState<FileDiffSummary[]>([]);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const [showNewProjectForm, setShowNewProjectForm] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectTemplate, setNewProjectTemplate] = useState<'web' | 'node_ts'>('web');
  const [creatingProject, setCreatingProject] = useState(false);

  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showVoiceReplyStrip, setShowVoiceReplyStrip] = useState(true);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const activeProjectMeta = projects.find((p) => p.name === selectedProject) ?? null;
  const isDirty = editorContent !== savedContent;
  const editorLineCount = editorContent ? editorContent.split('\n').length : 0;
  const isListeningLive =
    voiceActive && !privacyMuted && (status === 'listening' || status === 'wake_armed');

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const fetchSnapshots = useCallback(async (projectName: string) => {
    if (!projectName) {
      setSnapshots([]);
      return;
    }
    setLoadingSnapshots(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/snapshots`);
      if (!res.ok) return;
      const data = (await res.json()) as { snapshots?: ProjectSnapshotMeta[] };
      setSnapshots(data.snapshots ?? []);
    } finally {
      setLoadingSnapshots(false);
    }
  }, []);

  const fetchProjects = useCallback(
    async (preferProject?: string | null) => {
      setLoadingProjects(true);
      try {
        const res = await fetch('/api/projects');
        if (!res.ok) return;
        const data = (await res.json()) as { projects: ProjectSummary[] };
        const list = data.projects ?? [];
        setProjects(list);

        if (preferProject && list.some((p) => p.name === preferProject)) {
          setSelectedProject(preferProject);
          onProjectSelected?.(preferProject);
        } else {
          setSelectedProject((prev) => {
            const next =
              prev && list.some((p) => p.name === prev) ? prev : (list[0]?.name ?? '');
            if (next) onProjectSelected?.(next);
            return next;
          });
        }
      } finally {
        setLoadingProjects(false);
      }
    },
    [onProjectSelected]
  );

  const fetchFileContent = useCallback(async (projectName: string, filePath: string) => {
    setLoadingFile(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/file?path=${encodeURIComponent(filePath)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as { content: string };
      setEditorContent(data.content);
      setSavedContent(data.content);
    } finally {
      setLoadingFile(false);
    }
  }, []);

  const fetchProjectFiles = useCallback(
    async (projectName: string, preferFile?: string) => {
      if (!projectName) {
        setFiles([]);
        setSelectedFile('');
        setEditorContent('');
        setSavedContent('');
        return;
      }
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/files`);
      if (!res.ok) return;
      const data = (await res.json()) as { project: ProjectSummary; files: ProjectFileNode[] };
      const nextFiles = data.files ?? [];
      setFiles(nextFiles);

      if (data.project.hasHtmlPreview) {
        setPreviewErrors([]);
        setDismissedPreviewAlert(false);
        setPreviewNonce(Date.now());
      }

      const nextTarget =
        preferFile && nextFiles.some((f) => f.path === preferFile)
          ? preferFile
          : nextFiles.find((f) => f.path === 'index.html')?.path ||
            nextFiles.find((f) => /\.(ts|js|mjs)$/i.test(f.path))?.path ||
            nextFiles[0]?.path ||
            '';

      setSelectedFile(nextTarget);
      if (nextTarget) {
        await fetchFileContent(projectName, nextTarget);
      } else {
        setEditorContent('');
        setSavedContent('');
      }
    },
    [fetchFileContent]
  );

  useEffect(() => {
    void fetchProjects(initialProjectName);
  }, [fetchProjects, initialProjectName, refreshTick]);

  useEffect(() => {
    if (selectedProject) {
      void fetchProjectFiles(selectedProject);
      void fetchSnapshots(selectedProject);
      setActiveDiffSnapshotId(null);
      setDiffFiles([]);
    }
  }, [selectedProject, fetchProjectFiles, fetchSnapshots, refreshTick]);

  // Show voice reply strip automatically when a new assistant reply arrives
  useEffect(() => {
    if (latestAssistantReply || interimTranscript) {
      setShowVoiceReplyStrip(true);
    }
  }, [latestAssistantReply, interimTranscript]);

  // Secure postMessage listener for Live Preview Runtime Error Catcher
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current?.contentWindow || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const raw = event.data as Record<string, unknown> | null;
      if (!raw || typeof raw !== 'object' || raw.type !== 'vsmart_preview_error') {
        return;
      }

      const message = typeof raw.message === 'string' ? raw.message.trim().slice(0, 400) : '';
      if (!message) return;

      const level = typeof raw.level === 'string' ? raw.level.slice(0, 24) : 'error';
      const source = typeof raw.source === 'string' ? raw.source.slice(0, 120) : '';
      const line = typeof raw.line === 'number' && Number.isFinite(raw.line) ? Math.max(0, Math.floor(raw.line)) : 0;

      setDismissedPreviewAlert(false);
      setPreviewErrors((prev) => {
        const duplicate = prev.some((e) => e.message === message && e.line === line);
        if (duplicate) return prev;
        const next: PreviewRuntimeError = {
          id: `pe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          level,
          message,
          source,
          line,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        };
        return [next, ...prev].slice(0, 20);
      });
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const handleSaveFile = useCallback(async () => {
    if (!selectedProject || !selectedFile || savingFile) return;
    setSavingFile(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(selectedProject)}/file`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: selectedFile, content: editorContent }),
      });
      if (res.ok) {
        setSavedContent(editorContent);
        setPreviewErrors([]);
        setDismissedPreviewAlert(false);
        setPreviewNonce(Date.now());
        flashNotice(`Saved ${selectedFile} (snapshot created)`);
        void fetchSnapshots(selectedProject);
      } else {
        const err = (await res.json()) as { error?: string };
        flashNotice(err.error ?? 'Save failed');
      }
    } finally {
      setSavingFile(false);
    }
  }, [selectedProject, selectedFile, editorContent, savingFile, fetchSnapshots]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveFile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveFile]);

  const handleRunProject = async (mode: 'run' | 'syntax_check' | 'tests') => {
    if (!selectedProject || running) return;
    if (isDirty) {
      await handleSaveFile();
    }
    setRunning(true);
    setRightPane('console');
    try {
      const entryFile =
        mode === 'run' && /\.(ts|js|mjs|cjs)$/i.test(selectedFile) ? selectedFile : undefined;
      const res = await fetch(`/api/projects/${encodeURIComponent(selectedProject)}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, entryFile }),
      });
      const result = (await res.json()) as ProjectRunResult;
      setRunResult(result);
    } finally {
      setRunning(false);
    }
  };

  const handleRunDeepAudit = async () => {
    if (!selectedProject || auditing) return;
    if (isDirty) {
      await handleSaveFile();
    }
    setAuditing(true);
    setRightPane('audit');
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(selectedProject)}/audit`, {
        method: 'POST',
      });
      if (res.ok) {
        const report = (await res.json()) as CodebaseAuditReport;
        setAuditReport(report);
      }
    } finally {
      setAuditing(false);
    }
  };

  const handleViewDiff = async (snapshotId: string) => {
    if (!selectedProject) return;
    if (activeDiffSnapshotId === snapshotId) {
      setActiveDiffSnapshotId(null);
      setDiffFiles([]);
      return;
    }
    setActiveDiffSnapshotId(snapshotId);
    setLoadingDiff(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProject)}/snapshots/${encodeURIComponent(snapshotId)}/diff`
      );
      if (res.ok) {
        const data = (await res.json()) as { diffs?: FileDiffSummary[] };
        setDiffFiles(data.diffs ?? []);
      }
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleRestoreSnapshot = async (snapshotId: string) => {
    if (!selectedProject || restoringId) return;
    setRestoringId(snapshotId);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProject)}/snapshots/${encodeURIComponent(snapshotId)}/restore`,
        { method: 'POST' }
      );
      const data = (await res.json()) as { ok?: boolean; restoredFiles?: number; error?: string };
      setConfirmRestoreId(null);
      if (res.ok && data.ok) {
        setActiveDiffSnapshotId(null);
        setDiffFiles([]);
        setPreviewErrors([]);
        setDismissedPreviewAlert(false);
        await fetchProjectFiles(selectedProject, selectedFile);
        await fetchSnapshots(selectedProject);
        flashNotice(`Restored ${data.restoredFiles ?? 0} files (backup saved)`);
      } else {
        flashNotice(data.error ?? 'Restore failed');
      }
    } finally {
      setRestoringId(null);
    }
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || importing) return;
    setImporting(true);
    try {
      const selected = Array.from(fileList).slice(0, 25);

      // Single JSON bundle exported from VSmart?
      if (selected.length === 1 && selected[0].name.toLowerCase().endsWith('.json')) {
        const rawText = await selected[0].text();
        try {
          const parsed = JSON.parse(rawText) as {
            projectName?: unknown;
            files?: Array<{ path?: unknown; content?: unknown }>;
          };
          if (
            typeof parsed.projectName === 'string' &&
            Array.isArray(parsed.files) &&
            parsed.files.length > 0 &&
            parsed.files.every((f) => typeof f.path === 'string' && typeof f.content === 'string')
          ) {
            const res = await fetch('/api/projects/import', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectName: parsed.projectName,
                files: parsed.files.slice(0, 25),
              }),
            });
            const data = (await res.json()) as { projectName?: string; error?: string };
            if (res.ok && data.projectName) {
              await fetchProjects(data.projectName);
              await fetchProjectFiles(data.projectName);
              await fetchSnapshots(data.projectName);
              flashNotice(`Imported bundle "${data.projectName}"`);
              return;
            }
            flashNotice(data.error ?? 'Bundle import failed');
            return;
          }
        } catch {
          // Fall through to importing as a regular JSON code file
        }
      }

      const payloadFiles: Array<{ path: string; content: string }> = [];
      let skippedLarge = 0;
      for (const file of selected) {
        if (file.size > MAX_IMPORT_FILE_BYTES) {
          skippedLarge++;
          continue;
        }
        const text = await file.text();
        payloadFiles.push({ path: file.name, content: text });
      }

      if (payloadFiles.length === 0) {
        flashNotice('No valid text/code files under 200KB selected');
        return;
      }

      const targetProject = selectedProject || `imported-${Date.now().toString(36).slice(-4)}`;
      const res = await fetch('/api/projects/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectName: targetProject, files: payloadFiles }),
      });
      const data = (await res.json()) as { projectName?: string; error?: string };
      if (res.ok && data.projectName) {
        await fetchProjects(data.projectName);
        await fetchProjectFiles(data.projectName, payloadFiles[0].path);
        await fetchSnapshots(data.projectName);
        flashNotice(
          `Imported ${payloadFiles.length} file${payloadFiles.length === 1 ? '' : 's'}${skippedLarge > 0 ? ` (${skippedLarge} large skipped)` : ''}`
        );
      } else {
        flashNotice(data.error ?? 'Import failed');
      }
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleSearchCodebase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !searchQuery.trim() || searching) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(selectedProject)}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery.trim() }),
      });
      if (res.ok) {
        const data = (await res.json()) as { matches: CodeSearchMatch[] };
        setSearchMatches(data.matches ?? []);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleDeleteFile = async (filePath: string) => {
    if (!selectedProject) return;
    const res = await fetch(
      `/api/projects/${encodeURIComponent(selectedProject)}/file?path=${encodeURIComponent(filePath)}`,
      { method: 'DELETE' }
    );
    setConfirmDeleteFile(null);
    if (res.ok) {
      flashNotice(`Deleted ${filePath} (undo in History)`);
      await fetchProjectFiles(selectedProject);
      void fetchSnapshots(selectedProject);
    }
  };

  const handleDeleteProject = async () => {
    if (!selectedProject || deletingProject) return;
    const targetName = selectedProject;
    setDeletingProject(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(targetName)}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      setConfirmDeleteProject(false);
      if (res.ok && data.ok !== false) {
        setSelectedProject('');
        setFiles([]);
        setSelectedFile('');
        setEditorContent('');
        setSavedContent('');
        setRunResult(null);
        setAuditReport(null);
        setSearchMatches([]);
        setPreviewErrors([]);
        onProjectSelected?.('');
        await fetchProjects('');
        flashNotice(`Project "${targetName}" deleted`);
      } else {
        flashNotice(data.error || `Failed to delete "${targetName}"`);
      }
    } finally {
      setDeletingProject(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim() || creatingProject) return;
    setCreatingProject(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newProjectName.trim(), template: newProjectTemplate }),
      });
      const data = (await res.json()) as { projectName?: string; error?: string };
      if (res.ok && data.projectName) {
        setNewProjectName('');
        setShowNewProjectForm(false);
        await fetchProjects(data.projectName);
        flashNotice(`Project "${data.projectName}" ready`);
      } else {
        flashNotice(data.error ?? 'Could not create project');
      }
    } finally {
      setCreatingProject(false);
    }
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newFilePath.trim()) return;
    const cleanPath = newFilePath.trim();
    const res = await fetch(`/api/projects/${encodeURIComponent(selectedProject)}/file`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: cleanPath, content: '' }),
    });
    if (res.ok) {
      setNewFilePath('');
      setShowNewFileInput(false);
      await fetchProjectFiles(selectedProject, cleanPath);
      void fetchSnapshots(selectedProject);
      flashNotice(`Created ${cleanPath}`);
    } else {
      const err = (await res.json()) as { error?: string };
      flashNotice(err.error ?? 'Could not create file');
    }
  };

  const dispatchAiCodebasePrompt = (instruction: string) => {
    if (!instruction.trim() || isAiStreaming) return;
    const fullPrompt = selectedProject
      ? `[Code Studio · Active Project: Projects/${selectedProject}${selectedFile ? ` · Open File: ${selectedFile}` : ''}] ${instruction.trim()}`
      : instruction.trim();
    onAskAiToBuild(fullPrompt);
  };

  const handleAutoFixPreviewErrors = () => {
    if (previewErrors.length === 0 || isAiStreaming) return;
    const summary = previewErrors
      .slice(0, 6)
      .map((err) => `- [${err.level}] ${err.message}${err.line ? ` (line ${err.line})` : ''}`)
      .join('\n');
    dispatchAiCodebasePrompt(
      `Live Preview में ये runtime JS errors आए हैं, इन्हें patch_project_file से फिक्स करो और audit_codebase से वेरिफाई करो:\n${summary}`
    );
  };

  const handleAiBuildSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || isAiStreaming) return;
    dispatchAiCodebasePrompt(aiPrompt.trim());
    setAiPrompt('');
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${editorContent.slice(0, start)}  ${editorContent.slice(end)}`;
      setEditorContent(updated);
      window.requestAnimationFrame(() => {
        target.selectionStart = start + 2;
        target.selectionEnd = start + 2;
      });
    }
  };

  const handleCopyCode = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(editorContent).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  const previewUrl =
    selectedProject && activeProjectMeta?.hasHtmlPreview
      ? `/api/projects/${encodeURIComponent(selectedProject)}/preview/index.html?v=${previewNonce}`
      : null;

  const exportUrl = selectedProject
    ? `/api/projects/${encodeURIComponent(selectedProject)}/export?format=${activeProjectMeta?.hasHtmlPreview ? 'html' : 'json'}`
    : null;

  const exportZipUrl = selectedProject
    ? `/api/projects/${encodeURIComponent(selectedProject)}/export?format=zip`
    : null;

  const latestPreviewError = previewErrors[0] ?? null;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-4 sm:px-6 py-3.5 gap-3">
      {/* Hidden multi-file / bundle importer */}
      <input
        ref={importInputRef}
        type="file"
        multiple
        accept=".html,.htm,.css,.js,.mjs,.cjs,.ts,.tsx,.jsx,.json,.md,.txt,.svg,.py"
        onChange={(e) => void handleImportFiles(e)}
        className="hidden"
        aria-label="Import code files or VSmart project bundle"
      />

      {/* Top Powerhouse Studio Header & Voice + AI Builder Bar */}
      <div className="rounded-2xl holo-neon-card p-3.5 flex flex-col gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--vsmart-accent)]/15 border border-[var(--vsmart-border)] text-xs font-bold text-white shrink-0">
              <Code2 className="w-4 h-4 vsmart-text-accent" aria-hidden="true" />
              <span>Code Studio</span>
            </span>

            <select
              aria-label="Select coding project"
              value={selectedProject}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedProject(next);
                onProjectSelected?.(next);
                setRunResult(null);
                setAuditReport(null);
                setSearchMatches([]);
                setPreviewErrors([]);
                setDismissedPreviewAlert(false);
                setConfirmDeleteProject(false);
                setConfirmDeleteFile(null);
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl vsmart-input cursor-pointer min-w-[175px]"
            >
              {projects.length === 0 && <option value="">No projects yet</option>}
              {projects.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.fileCount} files)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowNewProjectForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl vsmart-btn-soft transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New</span>
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl vsmart-btn-soft transition-colors cursor-pointer disabled:opacity-45"
              title="Import local code files or VSmart JSON project bundle"
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Import</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchProjects(selectedProject)}
              className="p-1.5 rounded-xl vsmart-btn-soft transition-colors cursor-pointer"
              title="Refresh workspace projects"
              aria-label="Refresh projects"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingProjects ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>

            {statusNotice && (
              <span className="text-xs font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-1 rounded-full">
                {statusNotice}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleRunDeepAudit()}
              disabled={!selectedProject || auditing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-white/[0.04] border border-emerald-400/35 hover:border-emerald-300/70 text-emerald-200 transition-colors cursor-pointer disabled:opacity-45"
            >
              {auditing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Deep Audit</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRunProject('tests')}
              disabled={!selectedProject || running}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-white/[0.04] border border-violet-400/35 hover:border-fuchsia-300/70 text-violet-200 transition-colors cursor-pointer disabled:opacity-45"
            >
              <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Run Tests</span>
            </button>

            {exportZipUrl && (
              <a
                href={exportZipUrl}
                download
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl vsmart-btn-soft transition-colors"
                title="Download entire project folder as a .ZIP archive"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ZIP</span>
              </a>
            )}

            {exportUrl && (
              <a
                href={exportUrl}
                download
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] vsmart-text-accent hover:text-white transition-colors"
                title={
                  activeProjectMeta?.hasHtmlPreview
                    ? 'Download standalone single-file HTML app'
                    : 'Download project JSON bundle'
                }
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export</span>
              </a>
            )}

            {selectedProject && (
              <button
                type="button"
                onClick={() => setConfirmDeleteProject((v) => !v)}
                disabled={deletingProject}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-rose-500/15 border border-rose-400/40 hover:bg-rose-500/25 text-rose-200 hover:text-white transition-colors cursor-pointer disabled:opacity-45"
                title={`Delete entire project "${selectedProject}"`}
                aria-label={`Delete project ${selectedProject}`}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}

            {selectedProject && activeProjectMeta?.hasHtmlPreview && onOpenInBrowser && (
              <button
                type="button"
                onClick={() => onOpenInBrowser(selectedProject)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-emerald-500/20 border border-emerald-400/45 hover:bg-emerald-500/30 text-emerald-100 transition-colors cursor-pointer"
                title="Open project live preview directly in your web browser"
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Browser</span>
              </button>
            )}

            {selectedProject && onOpenInEditorChooser && (
              <button
                type="button"
                onClick={() => onOpenInEditorChooser(selectedProject, Boolean(activeProjectMeta?.hasHtmlPreview))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-violet-500/20 border border-violet-400/45 hover:bg-violet-500/30 text-violet-100 transition-colors cursor-pointer"
                title="Open this project folder in VS Code, Cursor, or any installed PC editor"
              >
                <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                <span>PC Editor</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (activeProjectMeta?.hasHtmlPreview && !/\.(ts|js|mjs|cjs)$/i.test(selectedFile)) {
                  setRightPane('preview');
                  setPreviewErrors([]);
                  setDismissedPreviewAlert(false);
                  setPreviewNonce(Date.now());
                } else {
                  void handleRunProject('run');
                }
              }}
              disabled={!selectedProject || running}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full vsmart-btn-primary text-white transition-all cursor-pointer disabled:opacity-45"
            >
              {running ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              )}
              <span>Run</span>
            </button>
          </div>
        </div>

        {/* Inline New Project Creator */}
        {showNewProjectForm && (
          <form
            onSubmit={(e) => void handleCreateProject(e)}
            className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)]"
          >
            <input
              type="text"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="Project slug (e.g. expense-tracker)"
              className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-lg vsmart-input"
            />
            <select
              value={newProjectTemplate}
              onChange={(e) => setNewProjectTemplate(e.target.value as 'web' | 'node_ts')}
              className="px-3 py-1.5 text-xs rounded-lg vsmart-input"
            >
              <option value="web">Web App (HTML + CSS + JS)</option>
              <option value="node_ts">Node / TypeScript Project</option>
            </select>
            <button
              type="submit"
              disabled={!newProjectName.trim() || creatingProject}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg vsmart-btn-primary text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {creatingProject ? 'Creating...' : 'Create'}
            </button>
          </form>
        )}

        {/* Inline Confirm Project Delete Bar */}
        {confirmDeleteProject && selectedProject && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-rose-950/55 border border-rose-400/45 text-xs">
            <span className="text-rose-100 font-medium">
              Delete entire project <strong className="text-white">&ldquo;{selectedProject}&rdquo;</strong> and all {files.length} files?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleDeleteProject()}
                disabled={deletingProject}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {deletingProject ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <Trash2 className="w-3 h-3" aria-hidden="true" />}
                <span>{deletingProject ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteProject(false)}
                disabled={deletingProject}
                className="px-3 py-1 rounded-lg vsmart-btn-soft font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* AI Codebase Builder + Live Voice Companion Bar */}
        <div className="flex flex-col gap-2">
          <form onSubmit={handleAiBuildSubmit} className="flex items-center gap-2">
            {onToggleVoice && (
              <button
                type="button"
                onClick={onToggleVoice}
                aria-label={voiceActive ? 'Stop voice coding companion' : 'Start voice coding companion'}
                title={
                  privacyMuted
                    ? 'Mic muted in Privacy settings'
                    : voiceActive
                      ? 'Voice Companion Active — बोलकर कोड एडिट करें (Click to stop)'
                      : 'Start Voice Coding Companion (बोलकर कोड बनवाएं)'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer shrink-0 ${
                  isListeningLive
                    ? 'vad-listening-pulse vsmart-btn-primary text-white border-white/40'
                    : voiceActive
                      ? 'bg-[var(--vsmart-accent)]/25 border-[var(--vsmart-accent)]/70 text-white'
                      : 'vsmart-btn-soft'
                }`}
              >
                {privacyMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
                ) : (
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {status === 'speaking'
                    ? 'Speaking'
                    : isListeningLive
                      ? 'Listening'
                      : voiceActive
                        ? 'Voice On'
                        : 'Voice'}
                </span>
              </button>
            )}

            <div className="flex-1 flex items-center gap-2 rounded-xl vsmart-input px-3 py-1.5 focus-within:border-[var(--vsmart-accent)]">
              <Sparkles className="w-4 h-4 vsmart-text-accent shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="VSmart से बोलकर या लिखकर नया प्रोजेक्ट बनवाएं, बग फिक्स कराएं, या कोडबेस अपग्रेड करें..."
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none py-0.5"
              />
            </div>

            {isAiStreaming && onCancelStreaming ? (
              <button
                type="button"
                onClick={onCancelStreaming}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white border border-rose-300/60 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!aiPrompt.trim() || isAiStreaming}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl vsmart-btn-primary text-white transition-all cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AI Build</span>
              </button>
            )}
          </form>

          {/* Compact Voice / AI Companion Live Feedback Strip */}
          {showVoiceReplyStrip && (interimTranscript || latestAssistantReply || isAiStreaming) && (
            <div className="flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] text-xs">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {isAiStreaming ? (
                  <Loader2 className="w-3.5 h-3.5 vsmart-text-accent animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Mic className="w-3.5 h-3.5 vsmart-text-accent shrink-0" aria-hidden="true" />
                )}
                {interimTranscript ? (
                  <span className="vsmart-text-accent font-medium truncate">
                    Listening: &ldquo;{interimTranscript}&rdquo;
                  </span>
                ) : isAiStreaming ? (
                  <span className="vsmart-text-accent font-medium truncate">
                    VSmart आपके कोडबेस पर काम कर रहा है — फाइल्स और प्रिव्यू ऑटोमैटिक अपडेट होंगे...
                  </span>
                ) : (
                  <span className="text-slate-200 truncate">
                    <strong className="vsmart-text-accent font-semibold">VSmart:</strong> {latestAssistantReply}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowVoiceReplyStrip(false)}
                className="text-slate-400 hover:text-white cursor-pointer shrink-0"
                aria-label="Hide AI status strip"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {selectedProject && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isAiStreaming}
                onClick={() =>
                  dispatchAiCodebasePrompt(
                    `इस प्रोजेक्ट का audit_codebase चलाओ, सभी एरर और बग्स ढूँढो, patch_project_file से फिक्स करो और दोबारा वेरिफाई करो।`
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] text-[11px] font-medium vsmart-text-accent cursor-pointer disabled:opacity-45 transition-colors"
              >
                <Wrench className="w-3 h-3" aria-hidden="true" />
                <span>Auto-Fix Bugs</span>
              </button>
              <button
                type="button"
                disabled={isAiStreaming}
                onClick={() =>
                  dispatchAiCodebasePrompt(
                    `इस प्रोजेक्ट के मुख्य लॉजिक के लिए node:test यूनिट टेस्ट फाइल बनाओ और run_project_tests चलाकर पास कराओ।`
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-violet-400/30 hover:border-fuchsia-300/60 text-[11px] font-medium text-violet-200 cursor-pointer disabled:opacity-45 transition-colors"
              >
                <FlaskConical className="w-3 h-3" aria-hidden="true" />
                <span>Add Unit Tests</span>
              </button>
              <button
                type="button"
                disabled={isAiStreaming}
                onClick={() =>
                  dispatchAiCodebasePrompt(
                    `इस प्रोजेक्ट का UI और यूज़र एक्सपीरियंस और मॉडर्न, रिस्पॉन्सिव व प्रीमियम बनाओ, फिर audit_codebase से वेरिफाई करो।`
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] text-[11px] font-medium vsmart-text-accent cursor-pointer disabled:opacity-45 transition-colors"
              >
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>Upgrade UI</span>
              </button>
              <button
                type="button"
                disabled={isAiStreaming}
                onClick={() =>
                  dispatchAiCodebasePrompt(
                    `इस पूरे कोडबेस को रिफैक्टर व ऑप्टिमाइज़ करो और क्लीन आर्किटेक्चर के साथ audit_codebase पास कराओ।`
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-emerald-400/30 hover:border-emerald-300/60 text-[11px] font-medium text-emerald-200 cursor-pointer disabled:opacity-45 transition-colors"
              >
                <Code2 className="w-3 h-3" aria-hidden="true" />
                <span>Refactor Code</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main 3-Pane IDE Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)_minmax(340px,1fr)] gap-3 overflow-hidden">
        {/* Pane 1: Files & Codebase Search */}
        <aside className="rounded-2xl holo-neon-card flex flex-col min-h-0 overflow-hidden">
          <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 border-b border-[var(--vsmart-line)] shrink-0">
            <div className="flex items-center gap-1 p-0.5 rounded-full bg-black/25 border border-[var(--vsmart-line)]">
              <button
                type="button"
                onClick={() => setLeftTab('files')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  leftTab === 'files'
                    ? 'vsmart-chip-active text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Files
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('search')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  leftTab === 'search'
                    ? 'vsmart-chip-active text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Search className="w-3 h-3" aria-hidden="true" />
                <span>Search</span>
              </button>
            </div>

            {leftTab === 'files' && (
              <button
                type="button"
                onClick={() => setShowNewFileInput((v) => !v)}
                disabled={!selectedProject}
                className="p-1.5 rounded-lg vsmart-text-accent hover:text-white hover:bg-white/[0.08] cursor-pointer disabled:opacity-40"
                title="New file"
                aria-label="New file"
              >
                <FilePlus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {leftTab === 'files' ? (
            <>
              {showNewFileInput && (
                <form
                  onSubmit={(e) => void handleCreateFile(e)}
                  className="p-2 border-b border-[var(--vsmart-line)] flex gap-1.5"
                >
                  <input
                    type="text"
                    value={newFilePath}
                    onChange={(e) => setNewFilePath(e.target.value)}
                    placeholder="src/utils.ts"
                    className="flex-1 min-w-0 px-2 py-1 text-xs rounded vsmart-input"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 text-[11px] font-semibold rounded vsmart-btn-primary text-white cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              )}

              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {files.length === 0 ? (
                  <p className="text-xs text-slate-400 px-2 py-4 text-center">
                    No files in this project yet.
                  </p>
                ) : (
                  files.map((file) => {
                    const active = file.path === selectedFile;
                    const confirming = confirmDeleteFile === file.path;
                    return (
                      <div
                        key={file.path}
                        className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl text-xs transition-all ${
                          active
                            ? 'bg-[var(--vsmart-accent)]/15 border border-[var(--vsmart-border)] text-white font-semibold shadow-[inset_2px_0_0_var(--vsmart-accent)]'
                            : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(file.path);
                            void fetchFileContent(selectedProject, file.path);
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <FileCode2 className="w-3.5 h-3.5 vsmart-text-accent shrink-0" aria-hidden="true" />
                          <span className="truncate">{file.path}</span>
                        </button>

                        {confirming ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleDeleteFile(file.path)}
                              className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-rose-500 text-white cursor-pointer"
                            >
                              Del
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFile(null)}
                              className="px-1 py-0.5 text-[10px] text-slate-300 hover:text-white cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFile(file.path)}
                            className="opacity-65 group-hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-rose-300 transition-opacity cursor-pointer shrink-0"
                            title={`Delete ${file.path}`}
                            aria-label={`Delete ${file.path}`}
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <form onSubmit={(e) => void handleSearchCodebase(e)} className="p-2 border-b border-[var(--vsmart-line)] flex gap-1.5">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search symbol or text..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg vsmart-input"
                />
                <button
                  type="submit"
                  disabled={!selectedProject || !searchQuery.trim() || searching}
                  className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg vsmart-btn-primary text-white cursor-pointer disabled:opacity-45"
                >
                  {searching ? '...' : 'Go'}
                </button>
              </form>
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {searchMatches.length === 0 ? (
                  <p className="text-xs text-slate-400 px-2 py-4 text-center">
                    {searchQuery ? 'No matches found.' : 'Search across every file in this project.'}
                  </p>
                ) : (
                  searchMatches.map((m, idx) => (
                    <button
                      key={`${m.file}-${m.line}-${idx}`}
                      type="button"
                      onClick={() => {
                        setSelectedFile(m.file);
                        void fetchFileContent(selectedProject, m.file);
                      }}
                      className="w-full text-left p-2 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono vsmart-text-accent">
                        <span className="truncate">{m.file}</span>
                        <span className="shrink-0 text-slate-400">:{m.line}</span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-200 truncate mt-0.5">{m.snippet}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </aside>

        {/* Pane 2: Code Editor */}
        <section className="rounded-2xl holo-neon-card flex flex-col min-h-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--vsmart-line)] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-mono font-semibold text-white truncate">
                {selectedFile || 'Select a file'}
              </span>
              {isDirty && (
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" title="Unsaved changes" />
              )}
              {selectedFile && (
                <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                  {editorLineCount} lines
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyCode}
                disabled={!selectedFile}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg bg-white/[0.04] border border-[var(--vsmart-line)] text-slate-200 hover:text-white cursor-pointer disabled:opacity-40"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveFile()}
                disabled={!isDirty || savingFile}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg vsmart-btn-soft cursor-pointer disabled:opacity-40"
              >
                <Save className="w-3 h-3" aria-hidden="true" />
                <span>{savingFile ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative bg-black/35">
            {loadingFile ? (
              <div className="absolute inset-0 flex items-center justify-center text-xs vsmart-text-accent gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading file...</span>
              </div>
            ) : (
              <textarea
                value={editorContent}
                onChange={(e) => setEditorContent(e.target.value)}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                placeholder="Select a file or ask VSmart AI to build a coding project..."
                className="w-full h-full resize-none bg-transparent text-slate-100 font-mono text-xs leading-relaxed p-4 focus:outline-none"
              />
            )}
          </div>
        </section>

        {/* Pane 3: Live Sandboxed Preview · Console · Audit · Snapshot History & Undo */}
        <section className="rounded-2xl holo-neon-card flex flex-col min-h-0 overflow-hidden">
          <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 border-b border-[var(--vsmart-line)] shrink-0">
            <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-black/25 border border-[var(--vsmart-line)] overflow-x-auto">
              <button
                type="button"
                onClick={() => setRightPane('preview')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                  rightPane === 'preview'
                    ? 'vsmart-chip-active text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Globe className="w-3 h-3" aria-hidden="true" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setRightPane('console')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                  rightPane === 'console'
                    ? 'vsmart-chip-active text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Terminal className="w-3 h-3" aria-hidden="true" />
                <span>Console</span>
                {previewErrors.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums leading-tight">
                    {previewErrors.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setRightPane('audit')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                  rightPane === 'audit'
                    ? 'vsmart-chip-active text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                <span>Audit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightPane('history');
                  if (selectedProject) void fetchSnapshots(selectedProject);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                  rightPane === 'history'
                    ? 'vsmart-chip-active text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <History className="w-3 h-3" aria-hidden="true" />
                <span>History</span>
                {snapshots.length > 0 && (
                  <span className={`text-[10px] tabular-nums ${rightPane === 'history' ? 'text-slate-900' : 'vsmart-text-accent'}`}>
                    {snapshots.length}
                  </span>
                )}
              </button>
            </div>

            {rightPane === 'preview' && previewUrl && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewViewport((v) => (v === 'desktop' ? 'mobile' : 'desktop'))}
                  className="p-1.5 rounded-lg vsmart-btn-soft cursor-pointer"
                  title={previewViewport === 'desktop' ? 'Switch to Mobile preview' : 'Switch to Desktop preview'}
                  aria-label="Toggle responsive viewport"
                >
                  {previewViewport === 'desktop' ? (
                    <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewErrors([]);
                    setDismissedPreviewAlert(false);
                    setPreviewNonce(Date.now());
                  }}
                  className="p-1.5 rounded-lg vsmart-btn-soft cursor-pointer"
                  title="Reload Live Preview"
                  aria-label="Reload preview"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg vsmart-btn-soft"
                  title="Open Preview in New Tab"
                  aria-label="Open preview in new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          {rightPane === 'preview' ? (
            <div className="flex-1 min-h-0 relative bg-black/35 flex items-center justify-center overflow-auto p-0">
              {previewUrl ? (
                <>
                  <iframe
                    ref={iframeRef}
                    key={previewUrl}
                    src={previewUrl}
                    title={`Live preview of ${selectedProject}`}
                    sandbox="allow-scripts allow-forms allow-modals"
                    className={`border-0 bg-white transition-all ${
                      previewViewport === 'mobile'
                        ? 'w-[375px] h-[94%] rounded-2xl shadow-2xl border border-[var(--vsmart-border)]'
                        : 'w-full h-full'
                    }`}
                  />

                  {/* Self-Healing Floating Runtime Error Banner */}
                  {latestPreviewError && !dismissedPreviewAlert && (
                    <div
                      role="alert"
                      className="absolute bottom-3 left-3 right-3 rounded-xl bg-[#1A081C]/95 backdrop-blur-md border border-rose-500/60 shadow-2xl p-2.5 flex items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <Bug className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="font-semibold text-rose-200">
                            Runtime Error ({previewErrors.length})
                            {latestPreviewError.line > 0 ? ` · Line ${latestPreviewError.line}` : ''}
                          </div>
                          <p className="font-mono text-[11px] text-rose-100/90 truncate">
                            {latestPreviewError.message}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isAiStreaming}
                          onClick={handleAutoFixPreviewErrors}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg vsmart-btn-primary text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          <Wrench className="w-3 h-3" aria-hidden="true" />
                          <span>AI Auto-Fix</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDismissedPreviewAlert(true)}
                          className="p-1 text-rose-300 hover:text-white cursor-pointer"
                          aria-label="Dismiss preview error banner"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2.5">
                  <Globe className="w-8 h-8 vsmart-text-accent opacity-75" aria-hidden="true" />
                  <p className="text-xs font-semibold text-slate-200">
                    No <code className="vsmart-text-accent">index.html</code> in this project
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-[260px]">
                    Web apps with <code className="text-slate-300">index.html</code> render live here. For Node/TS codebases, click <strong>Run</strong> or <strong>Run Tests</strong>.
                  </p>
                </div>
              )}
            </div>
          ) : rightPane === 'console' ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 bg-black/35 font-mono text-xs space-y-3">
              {/* Live Preview Runtime Errors Section */}
              {previewErrors.length > 0 && (
                <div className="rounded-xl bg-rose-950/35 border border-rose-500/45 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-sans font-bold text-rose-200">
                      <Bug className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                      <span>Live Preview Errors ({previewErrors.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewErrors([])}
                      className="font-sans text-[11px] text-rose-300 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isAiStreaming}
                    onClick={handleAutoFixPreviewErrors}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg vsmart-btn-primary text-white font-sans text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>AI से Auto-Fix कराएं</span>
                  </button>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {previewErrors.map((err) => (
                      <div
                        key={err.id}
                        className="p-2 rounded-lg bg-[#11071A]/90 border border-rose-500/25 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2 text-rose-300/90 mb-0.5">
                          <span className="uppercase text-[10px] font-bold">{err.level}</span>
                          <span className="text-[10px] tabular-nums">
                            {err.line > 0 ? `Line ${err.line} · ` : ''}
                            {err.timestamp}
                          </span>
                        </div>
                        <p className="text-rose-100 break-words">{err.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!runResult ? (
                previewErrors.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-400">
                    <Terminal className="w-7 h-7 vsmart-text-accent opacity-75" aria-hidden="true" />
                    <p className="text-xs font-sans">
                      Click <strong>Run</strong> or <strong>Run Tests</strong> to execute your codebase safely. Live browser errors from Preview also stream here automatically.
                    </p>
                  </div>
                )
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--vsmart-line)]">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        runResult.ok ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {runResult.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {runResult.mode === 'tests'
                          ? runResult.ok
                            ? 'All Unit Tests Passed'
                            : 'Unit Tests Failed'
                          : runResult.mode === 'syntax_check'
                            ? runResult.ok
                              ? 'Syntax Passed'
                              : 'Syntax Errors'
                            : `${runResult.entryFile ?? 'Script'} (exit ${runResult.exitCode})`}
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">{runResult.durationMs}ms</span>
                  </div>

                  {!runResult.ok && (
                    <button
                      type="button"
                      disabled={isAiStreaming}
                      onClick={() =>
                        dispatchAiCodebasePrompt(
                          `यह एरर फिक्स करो और दोबारा वेरिफाई करो:\n${(runResult.stderr || runResult.stdout).slice(0, 700)}`
                        )
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl vsmart-btn-primary text-white font-sans text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>AI से Auto-Fix कराएं</span>
                    </button>
                  )}

                  {runResult.stdout && (
                    <div>
                      <div className="text-[10px] uppercase tracking-wider vsmart-text-accent mb-1">Output</div>
                      <pre className="whitespace-pre-wrap break-words text-slate-100 bg-white/[0.04] border border-[var(--vsmart-line)] rounded-xl p-3">
                        {runResult.stdout}
                      </pre>
                    </div>
                  )}

                  {runResult.stderr && (
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-rose-300 mb-1">Errors</div>
                      <pre className="whitespace-pre-wrap break-words text-rose-200 bg-rose-950/35 border border-rose-500/35 rounded-xl p-3">
                        {runResult.stderr}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : rightPane === 'audit' ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 bg-black/35 text-xs space-y-3">
              {!auditReport ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-2.5 text-slate-400">
                  <ShieldCheck className="w-8 h-8 text-emerald-400/70" aria-hidden="true" />
                  <p className="text-xs max-w-[240px]">
                    Run <strong>Deep Audit</strong> to inspect syntax, broken HTML links, logic bugs, and security issues across the whole codebase.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRunDeepAudit()}
                    disabled={!selectedProject || auditing}
                    className="px-3.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-semibold hover:bg-emerald-500/30 cursor-pointer"
                  >
                    Run Deep Audit
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] text-center">
                      <div className="text-[10px] text-slate-400">Files / Lines</div>
                      <div className="font-mono font-bold text-white tabular-nums mt-0.5">
                        {auditReport.totalFiles} / {auditReport.totalLines}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] text-center">
                      <div className="text-[10px] text-slate-400">Errors</div>
                      <div
                        className={`font-mono font-bold tabular-nums mt-0.5 ${
                          auditReport.errorCount > 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {auditReport.errorCount}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] text-center">
                      <div className="text-[10px] text-slate-400">Warnings</div>
                      <div
                        className={`font-mono font-bold tabular-nums mt-0.5 ${
                          auditReport.warningCount > 0 ? 'text-amber-300' : 'text-emerald-400'
                        }`}
                      >
                        {auditReport.warningCount}
                      </div>
                    </div>
                  </div>

                  {auditReport.findings.length > 0 && (
                    <button
                      type="button"
                      disabled={isAiStreaming}
                      onClick={() =>
                        dispatchAiCodebasePrompt(
                          `ऑडिट में मिले ये सभी इश्यूज़ patch_project_file से फिक्स करो और audit_codebase दोबारा पास कराओ:\n${auditReport.findings
                            .slice(0, 8)
                            .map((f) => `- ${f.file}:${f.line} [${f.severity}] ${f.message}`)
                            .join('\n')}`
                        )
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl vsmart-btn-primary text-white font-bold transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>AI Fix All Issues ({auditReport.findings.length})</span>
                    </button>
                  )}

                  {auditReport.findings.length === 0 ? (
                    <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-400/35 text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Clean codebase! 0 syntax, broken asset, logic, or security issues detected.</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {auditReport.findings.map((finding, idx) => (
                        <button
                          key={`${finding.file}-${finding.line}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelectedFile(finding.file);
                            void fetchFileContent(selectedProject, finding.file);
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-mono text-[11px] vsmart-text-accent truncate">
                              {finding.file}:{finding.line}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                finding.severity === 'error'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {finding.severity === 'error' ? (
                                <XCircle className="w-2.5 h-2.5" />
                              ) : (
                                <AlertTriangle className="w-2.5 h-2.5" />
                              )}
                              {finding.category}
                            </span>
                          </div>
                          <p className="text-slate-200 leading-snug">{finding.message}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            /* History: Auto-Snapshots + Visual Diff & 1-Click Undo */
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 bg-black/35 text-xs space-y-2.5">
              {loadingSnapshots ? (
                <div className="h-full flex items-center justify-center vsmart-text-accent gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading snapshots...</span>
                </div>
              ) : snapshots.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-400 p-4">
                  <History className="w-8 h-8 vsmart-text-accent opacity-75" aria-hidden="true" />
                  <p className="text-xs font-semibold text-slate-200">No snapshots saved yet</p>
                  <p className="text-[11px] max-w-[260px]">
                    Every AI edit, manual save, file delete, or import automatically creates a safe restore point here so you can inspect diffs or 1-click Undo anytime.
                  </p>
                </div>
              ) : (
                snapshots.map((snap) => {
                  const isDiffOpen = activeDiffSnapshotId === snap.id;
                  const isConfirmingRestore = confirmRestoreId === snap.id;
                  const isRestoring = restoringId === snap.id;
                  const changedDiffs = diffFiles.filter((d) => d.status !== 'unchanged');
                  const formattedTime = new Date(snap.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });

                  return (
                    <div
                      key={snap.id}
                      className="rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)] p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{snap.label}</div>
                          <div className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                            {formattedTime} · {snap.fileCount} file{snap.fileCount === 1 ? '' : 's'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleViewDiff(snap.id)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                              isDiffOpen
                                ? 'vsmart-chip-active text-slate-950 border-white/30'
                                : 'vsmart-btn-soft'
                            }`}
                          >
                            <FileDiff className="w-3 h-3" aria-hidden="true" />
                            <span>{isDiffOpen ? 'Hide' : 'Diff'}</span>
                          </button>

                          {isConfirmingRestore ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={Boolean(restoringId)}
                                onClick={() => void handleRestoreSnapshot(snap.id)}
                                className="px-2 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                              >
                                {isRestoring ? '...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRestoreId(null)}
                                className="px-1.5 py-1 rounded-lg text-[11px] text-slate-300 hover:text-white cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreId(snap.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.05] border border-amber-400/40 hover:border-amber-300 text-amber-200 hover:text-white text-[11px] font-semibold cursor-pointer"
                              title="Undo and restore project to this snapshot"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              <span>Undo</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isDiffOpen && (
                        <div className="pt-2 border-t border-[var(--vsmart-line)] space-y-2">
                          {loadingDiff ? (
                            <div className="flex items-center gap-1.5 text-[11px] vsmart-text-accent py-1">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Computing diff...</span>
                            </div>
                          ) : changedDiffs.length === 0 ? (
                            <p className="text-[11px] text-emerald-300">
                              No differences — project currently matches this snapshot.
                            </p>
                          ) : (
                            changedDiffs.map((fileDiff) => (
                              <div
                                key={fileDiff.path}
                                className="rounded-lg bg-black/40 border border-[var(--vsmart-line)] overflow-hidden"
                              >
                                <div className="flex items-center justify-between gap-2 px-2.5 py-1 bg-white/[0.04] border-b border-[var(--vsmart-line)] font-mono text-[10px]">
                                  <span className="vsmart-text-accent truncate">{fileDiff.path}</span>
                                  <span
                                    className={`uppercase font-bold shrink-0 ${
                                      fileDiff.status === 'added'
                                        ? 'text-emerald-300'
                                        : fileDiff.status === 'removed'
                                          ? 'text-rose-300'
                                          : 'text-amber-300'
                                    }`}
                                  >
                                    {fileDiff.status}
                                  </span>
                                </div>
                                <div className="max-h-40 overflow-y-auto font-mono text-[10px] leading-relaxed p-1.5 space-y-0.5">
                                  {fileDiff.diffLines.map((line, i) => (
                                    <div
                                      key={i}
                                      className={`px-1.5 rounded whitespace-pre-wrap break-all ${
                                        line.type === 'add'
                                          ? 'bg-emerald-500/15 text-emerald-200'
                                          : line.type === 'del'
                                            ? 'bg-rose-500/15 text-rose-200'
                                            : 'text-slate-400'
                                      }`}
                                    >
                                      {line.type === 'add' ? '+ ' : line.type === 'del' ? '- ' : '  '}
                                      {line.text}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
