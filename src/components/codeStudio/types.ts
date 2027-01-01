import type { AssistantStatus } from '../../../shared/types.ts';

export interface ProjectSummary {
  name: string;
  relPath: string;
  fileCount: number;
  hasHtmlPreview: boolean;
  hasTests: boolean;
  entryScript: string | null;
  modifiedAt: string;
}

export interface ProjectFileNode {
  name: string;
  path: string;
  workspacePath: string;
  sizeBytes: number;
  extension: string;
  modifiedAt: string;
}

export interface ProjectRunResult {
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

export interface CodeSearchMatch {
  file: string;
  line: number;
  snippet: string;
}

export interface AuditFinding {
  file: string;
  line: number;
  severity: 'error' | 'warning' | 'info';
  category: 'syntax' | 'security' | 'logic' | 'asset' | 'quality';
  message: string;
}

export interface CodebaseAuditReport {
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

export interface ProjectSnapshotMeta {
  id: string;
  projectName: string;
  label: string;
  createdAt: string;
  fileCount: number;
}

export interface FileDiffSummary {
  path: string;
  status: 'added' | 'removed' | 'modified' | 'unchanged';
  beforeLines: number;
  afterLines: number;
  diffLines: Array<{ type: 'ctx' | 'add' | 'del'; text: string }>;
}

export interface PreviewRuntimeError {
  id: string;
  level: string;
  message: string;
  source: string;
  line: number;
  timestamp: string;
}

export interface CodeStudioViewProps {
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

export const MAX_IMPORT_FILE_BYTES = 200_000;
