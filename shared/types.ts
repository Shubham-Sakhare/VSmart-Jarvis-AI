export type AssistantStatus =
  | 'standby'
  | 'wake_armed'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'executing'
  | 'speaking'
  | 'error';

export type BrainProvider = 'gemini' | 'ollama';

export type LanguageMode = 'auto' | 'en-IN' | 'hi-IN' | 'mr-IN' | 'hinglish';

export type TTSEngineMode = 'gemini' | 'browser';

export type VoicePresetId =
  | 'standard'
  | 'indian_contextual_english'
  | 'noisy_room'
  | 'custom';

export interface VoiceSettings {
  voicePreset: VoicePresetId;
  language: LanguageMode;
  vadSensitivity: number; // 0.01 to 0.25 RMS threshold
  silenceTimeoutMs: number; // 600 to 2500 ms
  highPassCutoffHz: number; // 60 to 160 Hz acoustic hum filter
  noiseSuppression: boolean;
  bargeInEnabled: boolean;
  highAccuracyStt: boolean; // uses /api/voice/transcribe on captured speech audio
  wakeWordEnabled: boolean;
  wakeWordPhrase: string;
  privacyMuted: boolean;
}

export interface TTSSettings {
  enabled: boolean;
  engine: TTSEngineMode;
  voiceName: string; // Gemini prebuilt ('Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr') or browser voice URI
  speechRate: number; // 0.75 to 1.5
  autoSpeak: boolean;
}

export interface AISettings {
  provider: BrainProvider;
  geminiModel: string;
  ollamaUrl: string;
  ollamaModel: string;
  whisperUrl: string;
  thinkingDepth: 'low' | 'medium' | 'high';
}

export interface DesktopSettings {
  minimizeToTray: boolean;
}

export type AssistantPersonaId =
  | 'corporate_analyst'
  | 'project_manager'
  | 'executive_assistant'
  | 'hr_advisor'
  | 'developer_copilot';

export type AssistantToneId = 'professional' | 'friendly' | 'formal';

export interface AssistantProfileSettings {
  name: string;
  persona: AssistantPersonaId;
  tone: AssistantToneId;
}

export interface AppSettings {
  ai: AISettings;
  voice: VoiceSettings;
  tts: TTSSettings;
  desktop: DesktopSettings;
  assistant: AssistantProfileSettings;
}

export interface MemoryItem {
  id: string;
  category: 'profile' | 'preference' | 'project' | 'instruction' | 'app';
  key: string;
  value: string;
  approved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  dueAt: string;
  completed: boolean;
  createdAt: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
}

export type ExecutionErrorCategory =
  | 'not_found'
  | 'syntax_error'
  | 'test_failure'
  | 'missing_dependency'
  | 'invalid_args'
  | 'timeout'
  | 'bridge_required'
  | 'permission_or_security'
  | 'network_error'
  | 'duplicate_call'
  | 'environment_missing'
  | 'unknown';

export interface ExecutionErrorDiagnosis {
  category: ExecutionErrorCategory;
  recoverable: boolean;
  suggestedStrategy: string;
  rootCause: string;
  retryableWithSameArgs: boolean;
}

export interface ToolExecutionResult {
  ok: boolean;
  toolName: string;
  status: 'completed' | 'failed' | 'requires_confirmation' | 'desktop_bridge_required';
  summary: string;
  data?: Record<string, unknown>;
  verified: boolean;
  durationMs: number;
  confirmationId?: string;
  diagnosis?: ExecutionErrorDiagnosis;
}

export interface PendingConfirmation {
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  reason: string;
  impact: string;
  createdAt: string;
}

export interface ToolCallRecord {
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  status: 'running' | 'completed' | 'failed' | 'awaiting_confirmation' | 'cancelled' | 'desktop_bridge_required';
  summary: string;
  durationMs?: number;
  timestamp: string;
  data?: Record<string, unknown>;
}

export type TaskComplexity = 'simple' | 'compound' | 'development';

export interface TaskPlanStep {
  id: string;
  title: string;
  toolName?: string;
  status: 'pending' | 'running' | 'awaiting_confirmation' | 'verified' | 'failed' | 'cancelled';
  detail?: string;
  phase?: 'understand' | 'inspect' | 'execute' | 'verify' | 'recover' | 'deliver';
  appOrTool?: string;
  attempts?: number;
  errorDiagnosis?: string;
  verifiedEvidence?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface TaskPlan {
  id: string;
  goal: string;
  steps: TaskPlanStep[];
  status: 'active' | 'completed' | 'failed' | 'cancelled';
  complexity?: TaskComplexity;
  currentApp?: string;
  currentOperation?: string;
  progressPercent?: number;
  completedCount?: number;
  totalCount?: number;
  activeProject?: string;
  errorCount?: number;
  recoveredCount?: number;
  startedAt?: string;
  updatedAt?: string;
  summary?: string;
}

export interface ProjectContextRecord {
  slug: string;
  name: string;
  framework?: string;
  projectType?: 'web' | 'node' | 'python' | 'android' | 'flutter' | 'desktop' | 'general';
  preferredEditorId?: string;
  preferredEditorName?: string;
  openInBrowser?: boolean;
  keyFiles: string[];
  lastStatus?: 'created' | 'verified' | 'needs_fixes' | 'failed' | 'active';
  lastVerifiedAt?: string;
  lastError?: string;
  notes: Record<string, string>;
  updatedAt: string;
}

export interface AppChoiceOption {
  appId: string;
  appName: string;
  category: string;
  badge?: string;
  source?: string;
}

export interface SessionTaskContext {
  sessionId: string;
  activeProjectSlug?: string;
  activeProjectName?: string;
  preferredEditorId?: string;
  preferredEditorName?: string;
  preferredBrowserId?: string;
  preferredBrowserName?: string;
  preferredBrowserMode?: boolean;
  preferredApps?: Record<string, { appId: string; appName: string; updatedAt?: string }>;
  lastFramework?: string;
  lastIntent?: string;
  completedOperations: string[];
  answeredPreferences: Record<string, string>;
  lastError?: string;
  updatedAt: string;
}

export type LiveActionKind =
  | 'file_created'
  | 'file_patched'
  | 'file_deleted'
  | 'editor_opened'
  | 'cmd_requested'
  | 'cmd_running'
  | 'cmd_done'
  | 'server_live'
  | 'server_stopped'
  | 'browser_opened'
  | 'app_choice'
  | 'tool_step';

export interface LiveActionEvent {
  id: string;
  kind: LiveActionKind;
  title: string;
  subtitle?: string;
  status: 'waiting_permission' | 'running' | 'verified' | 'failed' | 'cancelled';
  timestamp: string;
  durationMs?: number;
  projectName?: string;
  filePath?: string;
  editorId?: string;
  editorName?: string;
  command?: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  url?: string;
  port?: number;
  pid?: number;
  confirmation?: PendingConfirmation;
  messageId?: string;
  appChoice?: {
    category: string;
    prompt?: string;
    options: AppChoiceOption[];
    selectedAppId?: string;
  };
}

export interface ActiveTaskExecutionSnapshot {
  taskId: string;
  sessionId: string;
  goal: string;
  complexity: TaskComplexity;
  status: 'running' | 'completed' | 'failed' | 'cancelled' | 'awaiting_confirmation';
  currentApp?: string;
  currentOperation?: string;
  progressPercent: number;
  completedCount: number;
  totalCount: number;
  errorCount: number;
  recoveredCount: number;
  activeProject?: string;
  startedAt: string;
  updatedAt: string;
}

export interface GroundingLink {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  language?: string;
  toolCalls?: ToolCallRecord[];
  plan?: TaskPlan;
  pendingConfirmation?: PendingConfirmation;
  groundingLinks?: GroundingLink[];
  latencyMs?: number;
  screenAttached?: boolean;
  providerUsed?: string;
}

export interface WorkspaceFileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  sizeBytes: number;
  extension?: string;
  modifiedAt: string;
}

export interface OllamaModelInfo {
  name: string;
  sizeBytes: number;
  sizeFormatted: string;
  parameterSize?: string;
  quantization?: string;
  supportsVision?: boolean;
}

export interface HardwareProfile {
  platform: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  totalRamGb: number;
  freeRamGb: number;
  recommendedModels: {
    name: string;
    reason: string;
    tier: 'light' | 'balanced' | 'performance';
  }[];
}

export interface ToolCatalogEntry {
  name: string;
  category: 'files' | 'productivity' | 'developer' | 'web' | 'memory' | 'desktop' | 'system';
  description: string;
  requiresConfirmation: boolean;
  desktopOnly: boolean;
  parameters: string[];
}

export interface RoutineStep {
  toolName: string;
  args: Record<string, unknown>;
  label: string;
}

export interface RoutineItem {
  id: string;
  name: string;
  description: string;
  triggerPhrases: string[];
  steps: RoutineStep[];
  builtIn?: boolean;
  lastRunAt?: string;
  createdAt: string;
}

export interface SystemTelemetry {
  hostname: string;
  platform: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  loadAvg1m: number;
  totalRamGb: number;
  usedRamGb: number;
  freeRamGb: number;
  ramUsedPercent: number;
  uptimeFormatted: string;
  workspaceFileCount: number;
}

export interface SystemBriefing {
  greeting: string;
  generatedAt: string;
  spokenSummary: string;
  telemetry: SystemTelemetry;
  pendingReminders: number;
  openTasks: number;
  highPriorityTasks: number;
  notesCount: number;
  memoriesCount: number;
  routinesCount: number;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: string;
  createdAt: string;
}

export interface DetectedCodeEditor {
  id: string;
  name: string;
  shortName: string;
  category: 'builtin' | 'ai_ide' | 'code_editor' | 'full_ide' | 'terminal_editor';
  badge: string;
  description: string;
  source: 'builtin' | 'path' | 'installed_app' | 'known_location';
  recommended?: boolean;
}

export interface EnvironmentCapabilities {
  canBuildWeb: boolean;
  canBuildNodeTs: boolean;
  canBuildPython: boolean;
  canBuildAndroid: boolean;
  canBuildFlutter: boolean;
  hasJava: boolean;
  hasGit: boolean;
  hasDocker: boolean;
  hasExternalEditors: boolean;
  hasBrowsers: boolean;
  isDesktopElectronHint: boolean;
}

export interface DevEnvironmentReport {
  platform: string;
  osLabel: string;
  hostname: string;
  arch: string;
  totalRamGb: number;
  cpuCores: number;
  runtimes: Array<{ name: string; version: string }>;
  sdks?: Array<{ name: string; version: string; status: 'ready' | 'partial' }>;
  browsers: string[];
  editors: DetectedCodeEditor[];
  capabilities?: EnvironmentCapabilities;
  installedAppsCount?: number;
  workspaceProjectsCount?: number;
  scannedAt: string;
}

export type DesktopUpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface DesktopUpdateState {
  supported: boolean;
  phase: DesktopUpdatePhase;
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  releaseDate?: string;
  progressPercent?: number;
  transferredBytes?: number;
  totalBytes?: number;
  bytesPerSecond?: number;
  feedUrl: string;
  checkedAt?: string;
  message: string;
}
