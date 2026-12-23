import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type {
  AppChoiceOption,
  AppSettings,
  AssistantStatus,
  ChatMessage,
  ChatSession,
  GroundingLink,
  MemoryItem,
  PendingConfirmation,
  ReminderItem,
  RoutineItem,
  SystemBriefing,
  TaskItem,
  TaskPlan,
  ToolCallRecord,
  WorkspaceFileEntry,
} from '../shared/types.ts';
import type { User } from 'firebase/auth';
import type { PaletteCommand } from './components/CommandPalette.tsx';
import { ContextSidebar } from './components/ContextSidebar.tsx';
import { ConversationStream, type AttachedDocumentState } from './components/ConversationStream.tsx';
import type { ActiveManagedServerSummary } from './components/LiveActionMonitor.tsx';
import { FloatingMiniBar } from './components/FloatingMiniBar.tsx';
import { LicenseGateModal, type ClientLicenseStatus } from './components/LicenseGateModal.tsx';
import {
  AppTaskbar,
  launchSystemAppById,
  loadPinnedApps,
  savePinnedApps,
} from './components/AppTaskbar.tsx';
import type { SystemAppItem } from './components/SystemAppsModal.tsx';
import type { BuiltInHologramStyle } from './components/HologramAvatar.tsx';
import { SidebarNav } from './components/SidebarNav.tsx';
import { TopNav, type ActiveTab } from './components/TopNav.tsx';

const AutomationView = lazy(() =>
  import('./components/AutomationView.tsx').then((m) => ({ default: m.AutomationView }))
);
const ClipboardAssistantModal = lazy(() =>
  import('./components/ClipboardAssistantModal.tsx').then((m) => ({ default: m.ClipboardAssistantModal }))
);
const CodeStudioView = lazy(() =>
  import('./components/CodeStudioView.tsx').then((m) => ({ default: m.CodeStudioView }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette.tsx').then((m) => ({ default: m.CommandPalette }))
);
const EditorChooserModal = lazy(() =>
  import('./components/EditorChooserModal.tsx').then((m) => ({ default: m.EditorChooserModal }))
);
const GmailView = lazy(() =>
  import('./components/GmailView.tsx').then((m) => ({ default: m.GmailView }))
);
const MemoryView = lazy(() =>
  import('./components/MemoryView.tsx').then((m) => ({ default: m.MemoryView }))
);
const OnboardingWizardModal = lazy(() =>
  import('./components/OnboardingWizardModal.tsx').then((m) => ({ default: m.OnboardingWizardModal }))
);
const ScreenshotModal = lazy(() =>
  import('./components/ScreenshotModal.tsx').then((m) => ({ default: m.ScreenshotModal }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView.tsx').then((m) => ({ default: m.SettingsView }))
);
const SystemAppsModal = lazy(() =>
  import('./components/SystemAppsModal.tsx').then((m) => ({ default: m.SystemAppsModal }))
);
const UserGuideView = lazy(() =>
  import('./components/UserGuideView.tsx').then((m) => ({ default: m.UserGuideView }))
);
import { GmailAuthExpiredError, listGmailMessages } from './services/gmailClient.ts';
import {
  clearCachedGmailAccessToken,
  initGoogleAuth,
  signInWithGoogleGmail,
  signOutGoogleGmail,
} from './services/googleAuthService.ts';
import {
  captureScreenSmart,
  captureSingleScreenFrame,
  type SavedScreenshotMeta,
} from './services/screenCapture.ts';
import { buildTaskCompletionLine, TTSEngine } from './services/ttsEngine.ts';
import {
  loadCustomAppIcons,
  saveCustomAppIcons,
  type CustomAppIconEntry,
} from './services/appIcons.ts';
import {
  addCustomGlbModel,
  deleteCustomGlbModel,
  getCustomGlbModelById,
  listCustomGlbModels,
  type StoredCustomGlbMeta,
  type StoredCustomGlbRecord,
} from './services/glbStorageService.ts';
import {
  applyUiTheme,
  loadUiTheme,
  saveUiTheme,
  type VsmartUiTheme,
} from './services/uiTheme.ts';
import { VoiceEngine } from './services/voiceEngine.ts';
import { applyVoicePreset, VOICE_PRESETS } from './services/voicePresets.ts';

const AppIconPickerModal = lazy(() =>
  import('./components/AppIconPickerModal.tsx').then((m) => ({ default: m.AppIconPickerModal }))
);

const INITIAL_SETTINGS: AppSettings = {
  ai: {
    provider: 'gemini',
    geminiModel: 'gemini-4-hydrogen',
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.1:8b',
    whisperUrl: 'http://127.0.0.1:9000/asr',
    thinkingDepth: 'low',
  },
  voice: {
    voicePreset: 'standard',
    language: 'hi-IN',
    vadSensitivity: 0.03,
    silenceTimeoutMs: 750,
    highPassCutoffHz: 95,
    noiseSuppression: true,
    bargeInEnabled: true,
    highAccuracyStt: true,
    wakeWordEnabled: false,
    wakeWordPhrase: 'hey vsmart',
    privacyMuted: false,
  },
  tts: {
    enabled: true,
    engine: 'gemini',
    voiceName: 'Kore',
    speechRate: 1.0,
    autoSpeak: true,
  },
  desktop: {
    minimizeToTray: false,
  },
  assistant: {
    name: 'JARVIS',
    persona: 'executive_assistant',
    tone: 'friendly',
  },
};

function analyzeCodingBuildIntent(rawText: string): { isNewCodeBuild: boolean; wantsBrowser: boolean } {
  const trimmed = rawText.trim();
  const wantsBrowser =
    /(?:browser|ब्राउज़र|bruser|brouser|chrome|edge).*(?:open|khol|chala|run|dikha|launch|खोल|ओपन|चला|दिखा)|(?:open|launch|run|show)\s*(?:it\s*|this\s*|the\s*|my\s*|project\s*)?(?:in|on)\s*(?:the\s*)?(?:browser|chrome|edge)/i.test(
      trimmed
    );

  const isSimpleNonCodeCommand =
    /^(?:create folder|make folder|folder banao|create reminder|add task|note down|take a note|prepare email|इस डॉक्यूमेंट|इस स्क्रीनशॉट|मेरे Gmail Inbox)/i.test(
      trimmed
    );
  const mentionsCodingArtifact =
    /\b(website|web\s*app|landing\s*page|portfolio|calculator|todo|to-do|dashboard|game|project|app|application|html|css|javascript|typescript|react|node|script|software|code|coding|frontend|backend|login\s*page|form)\b|वेबसाइट|प्रोजेक्ट|कैलकुलेटर|गेम|कोड|सॉफ्टवेयर|ऐप/i.test(
      trimmed
    );
  const mentionsBuildVerb =
    /\b(banao|banado|bana\s*do|banani|build|create|develop|make|generate|likho|likh\s*do|write|code\s*karo|taiyar\s*karo)\b|बनाओ|बना\s*दो|बनानी|लिखो|तैयार\s*करो/i.test(
      trimmed
    );
  const isIdeaOnlyPrompt =
    /(?:idea|आइडिया|explain|samjhao|समझाओ|what is|difference between)/i.test(trimmed) &&
    !/\b(code|html|project|build|scaffold|browser|bruser)\b|कोड|प्रोजेक्ट|ब्राउज़र/i.test(trimmed);

  return {
    isNewCodeBuild: mentionsCodingArtifact && mentionsBuildVerb && !isIdeaOnlyPrompt && !isSimpleNonCodeCommand,
    wantsBrowser,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('console');
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);
  const [status, setStatus] = useState<AssistantStatus>('standby');
  const [voiceActive, setVoiceActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [audioRms, setAudioRms] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [micPermissionState, setMicPermissionState] = useState<'prompt' | 'granted' | 'denied' | 'unsupported'>('prompt');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => `sess_${Date.now()}`);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [briefing, setBriefing] = useState<SystemBriefing | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [studioProjectName, setStudioProjectName] = useState<string | null>(null);
  const [preferredEditorName, setPreferredEditorName] = useState<string>(() => {
    try {
      return window.localStorage.getItem('vsmart_preferred_editor_name') || '';
    } catch {
      return '';
    }
  });
  const [preferredBrowserName, setPreferredBrowserName] = useState<string>(() => {
    try {
      return window.localStorage.getItem('vsmart_preferred_browser_name') || '';
    } catch {
      return '';
    }
  });
  const [activeManagedServers, setActiveManagedServers] = useState<ActiveManagedServerSummary[]>([]);
  const [studioRefreshTick, setStudioRefreshTick] = useState(0);

  const [toolHistory, setToolHistory] = useState<ToolCallRecord[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileEntry[]>([]);

  const [attachedScreenImage, setAttachedScreenImage] = useState<string | null>(null);
  const [screenPreview, setScreenPreview] = useState<string | null>(null);
  const [screenAnalysis, setScreenAnalysis] = useState<string | null>(null);
  const [analyzingScreen, setAnalyzingScreen] = useState(false);

  const [appsModalOpen, setAppsModalOpen] = useState(false);
  const [uiTheme, setUiTheme] = useState<VsmartUiTheme>(() => loadUiTheme());
  const [pinnedApps, setPinnedApps] = useState<SystemAppItem[]>(() => loadPinnedApps());
  const [customAppIcons, setCustomAppIcons] = useState<Record<string, CustomAppIconEntry>>(() =>
    loadCustomAppIcons()
  );
  const [iconPickerApp, setIconPickerApp] = useState<SystemAppItem | null>(null);

  useEffect(() => {
    applyUiTheme(uiTheme);
  }, [uiTheme]);

  useEffect(() => {
    saveCustomAppIcons(customAppIcons);
  }, [customAppIcons]);

  const handleSaveCustomAppIcon = useCallback((appId: string, entry: CustomAppIconEntry) => {
    setCustomAppIcons((prev) => ({ ...prev, [appId]: entry }));
  }, []);

  const handleResetCustomAppIcon = useCallback((appId: string) => {
    setCustomAppIcons((prev) => {
      const next = { ...prev };
      delete next[appId];
      return next;
    });
  }, []);

  const handleChangeUiTheme = useCallback((nextTheme: VsmartUiTheme) => {
    setUiTheme(nextTheme);
    applyUiTheme(nextTheme);
    saveUiTheme(nextTheme);
  }, []);

  const [builtInHologramStyle, setBuiltInHologramStyle] = useState<BuiltInHologramStyle>(() => {
    if (typeof window === 'undefined') return 'neon_orb';
    const saved = window.localStorage.getItem('vsmart_hologram_style_v8');
    if (saved === 'neon_orb' || saved === 'jarvis_core') {
      return saved;
    }
    return 'neon_orb';
  });
  const [calmMode, setCalmMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('vsmart_calm_mode_v1') === 'true';
    } catch {
      return false;
    }
  });
  const handleToggleCalmMode = useCallback(() => {
    setCalmMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('vsmart_calm_mode_v1', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);
  const [customGlbList, setCustomGlbList] = useState<StoredCustomGlbMeta[]>([]);
  const [activeCustomGlbId, setActiveCustomGlbId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem('vsmart_active_glb_id_v1');
  });
  const [activeCustomGlb, setActiveCustomGlb] = useState<StoredCustomGlbRecord | null>(null);
  const [customGlbClipNames, setCustomGlbClipNames] = useState<string[]>([]);
  const [activeClipIndex, setActiveClipIndex] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await listCustomGlbModels();
        if (cancelled) return;
        setCustomGlbList(list);
        const savedId =
          typeof window !== 'undefined'
            ? window.localStorage.getItem('vsmart_active_glb_id_v1')
            : null;
        if (savedId && list.some((m) => m.id === savedId)) {
          const record = await getCustomGlbModelById(savedId);
          if (cancelled) return;
          if (record) {
            setActiveCustomGlbId(record.id);
            setActiveCustomGlb(record);
            setActiveClipIndex(0);
          } else {
            setActiveCustomGlbId(null);
            setActiveCustomGlb(null);
            window.localStorage.removeItem('vsmart_active_glb_id_v1');
          }
        } else if (savedId) {
          setActiveCustomGlbId(null);
          setActiveCustomGlb(null);
          window.localStorage.removeItem('vsmart_active_glb_id_v1');
        }
      } catch {
        // Ignore IndexedDB unavailability
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectBuiltInHologram = useCallback((style: BuiltInHologramStyle) => {
    setBuiltInHologramStyle(style);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('vsmart_hologram_style_v8', style);
      window.localStorage.removeItem('vsmart_active_glb_id_v1');
    }
    setActiveCustomGlbId(null);
    setActiveCustomGlb(null);
    setCustomGlbClipNames([]);
    setActiveClipIndex(0);
  }, []);

  const handleSelectCustomGlb = useCallback(async (id: string) => {
    try {
      const record = await getCustomGlbModelById(id);
      if (!record) return;
      setActiveCustomGlbId(record.id);
      setActiveCustomGlb(record);
      setActiveClipIndex(0);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('vsmart_active_glb_id_v1', record.id);
      }
    } catch {
      setErrorBanner('Saved .GLB model load karne me problem aayi.');
    }
  }, []);

  const handleUploadCustomGlb = useCallback(async (file: File) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      setErrorBanner('Sirf .glb ya .gltf 3D model files supported hain.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const meta = await addCustomGlbModel(file.name, buffer);
      const list = await listCustomGlbModels();
      setCustomGlbList(list);
      setActiveCustomGlbId(meta.id);
      setActiveCustomGlb({ ...meta, buffer });
      setCustomGlbClipNames([]);
      setActiveClipIndex(0);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('vsmart_active_glb_id_v1', meta.id);
      }
      setErrorBanner(null);
    } catch {
      setErrorBanner('.GLB file save karne me error aaya.');
    }
  }, []);

  const handleDeleteCustomGlb = useCallback(
    async (id: string) => {
      try {
        await deleteCustomGlbModel(id);
        const list = await listCustomGlbModels();
        setCustomGlbList(list);
        if (activeCustomGlbId === id) {
          setActiveCustomGlbId(null);
          setActiveCustomGlb(null);
          setCustomGlbClipNames([]);
          setActiveClipIndex(0);
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem('vsmart_active_glb_id_v1');
          }
        }
      } catch {
        setErrorBanner('Saved .GLB model delete karne me error aaya.');
      }
    },
    [activeCustomGlbId]
  );
  const [taskbarLaunchingId, setTaskbarLaunchingId] = useState<string | null>(null);
  const [activeTaskbarAppId, setActiveTaskbarAppId] = useState<string | null>(null);
  const [taskbarToast, setTaskbarToast] = useState<{ ok: boolean; text: string } | null>(null);
  const taskbarToastTimerRef = useRef<number | null>(null);
  const [screenshotModalOpen, setScreenshotModalOpen] = useState(false);
  const [capturedShotDataUrl, setCapturedShotDataUrl] = useState<string | null>(null);
  const [capturedShotMeta, setCapturedShotMeta] = useState<SavedScreenshotMeta | null>(null);
  const [capturingShot, setCapturingShot] = useState(false);
  const [captureShotNote, setCaptureShotNote] = useState<string | null>(null);

  const [miniBarOpen, setMiniBarOpen] = useState(false);
  const [clipboardModalOpen, setClipboardModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [attachedDocument, setAttachedDocument] = useState<AttachedDocumentState | null>(null);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [editorChooserState, setEditorChooserState] = useState<{
    open: boolean;
    mode: 'pre_build' | 'open_existing';
    promptText?: string;
    projectName?: string | null;
    defaultOpenInBrowser?: boolean;
    hasHtmlPreview?: boolean;
  }>({ open: false, mode: 'open_existing' });

  const attachedDocumentRef = useRef<AttachedDocumentState | null>(null);
  const takeScreenshotRef = useRef<((autoAnalyze?: boolean) => Promise<void>) | null>(null);
  const pendingBuildTargetRef = useRef<{
    editorId: string;
    editorName: string;
    openInBrowser: boolean;
  } | null>(null);
  const activeTabRef = useRef<ActiveTab>('console');

  const showTaskbarToast = useCallback((ok: boolean, text: string) => {
    setTaskbarToast({ ok, text });
    if (taskbarToastTimerRef.current !== null) {
      window.clearTimeout(taskbarToastTimerRef.current);
    }
    taskbarToastTimerRef.current = window.setTimeout(() => {
      setTaskbarToast(null);
      taskbarToastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    savePinnedApps(pinnedApps);
  }, [pinnedApps]);

  useEffect(() => {
    return () => {
      if (taskbarToastTimerRef.current !== null) {
        window.clearTimeout(taskbarToastTimerRef.current);
      }
    };
  }, []);

  const pinnedAppIds = useMemo(() => pinnedApps.map((a) => a.id), [pinnedApps]);

  const handleTogglePinApp = useCallback(
    (appItem: SystemAppItem) => {
      setPinnedApps((prev) => {
        const exists = prev.some((p) => p.id === appItem.id);
        if (exists) {
          showTaskbarToast(true, `${appItem.name} unpinned from taskbar`);
          return prev.filter((p) => p.id !== appItem.id);
        }
        showTaskbarToast(true, `${appItem.name} pinned to taskbar`);
        return [...prev, appItem];
      });
    },
    [showTaskbarToast]
  );

  const handleUnpinApp = useCallback(
    (appId: string) => {
      setPinnedApps((prev) => {
        const target = prev.find((p) => p.id === appId);
        if (target) showTaskbarToast(true, `${target.name} unpinned from taskbar`);
        return prev.filter((p) => p.id !== appId);
      });
      setActiveTaskbarAppId((curr) => (curr === appId ? null : curr));
    },
    [showTaskbarToast]
  );

  const handleLaunchPinnedApp = useCallback(
    async (appItem: SystemAppItem) => {
      setTaskbarLaunchingId(appItem.id);
      setActiveTaskbarAppId(appItem.id);
      try {
        const result = await launchSystemAppById(appItem.id, appItem.name);
        if (!result.ok) {
          setActiveTaskbarAppId((curr) => (curr === appItem.id ? null : curr));
        }
        showTaskbarToast(
          Boolean(result.ok),
          result.message || (result.ok ? `${appItem.name} launched` : `Could not open ${appItem.name}`)
        );
      } catch (err) {
        setActiveTaskbarAppId((curr) => (curr === appItem.id ? null : curr));
        showTaskbarToast(
          false,
          err instanceof Error ? err.message : `Failed to launch ${appItem.name}`
        );
      } finally {
        setTaskbarLaunchingId(null);
      }
    },
    [showTaskbarToast]
  );

  const ttsRef = useRef<TTSEngine | null>(null);
  const voiceRef = useRef<VoiceEngine | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const settingsRef = useRef<AppSettings>(INITIAL_SETTINGS);
  const confirmationResolverRef = useRef<
    ((messageId: string, confirmation: PendingConfirmation, approved: boolean) => Promise<void>) | null
  >(null);

  const [gmailUser, setGmailUser] = useState<User | null>(null);
  const [gmailAccessToken, setGmailAccessToken] = useState<string | null>(null);
  const [needsGmailAuth, setNeedsGmailAuth] = useState<boolean>(true);
  const [gmailSigningIn, setGmailSigningIn] = useState<boolean>(false);
  const [gmailAuthError, setGmailAuthError] = useState<string | null>(null);
  const gmailAccessTokenRef = useRef<string | null>(null);
  const [licenseStatus, setLicenseStatus] = useState<ClientLicenseStatus | null>(null);
  const [previewLicenseGate, setPreviewLicenseGate] = useState(false);

  const refreshLicenseStatus = useCallback(async (forceVerify = false) => {
    try {
      const electronWin = window as unknown as {
        vsmartDesktop?: {
          isElectron?: boolean;
          getLicenseStatus?: (forceVerify?: boolean) => Promise<ClientLicenseStatus>;
        };
      };
      if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.getLicenseStatus) {
        const statusData = await electronWin.vsmartDesktop.getLicenseStatus(forceVerify);
        setLicenseStatus(statusData);
        return;
      }
      const res = await fetch(forceVerify ? '/api/license/status?verify=1' : '/api/license/status');
      if (res.ok) {
        setLicenseStatus((await res.json()) as ClientLicenseStatus);
      }
    } catch {
      // Ignore transient status fetch failure
    }
  }, []);

  useEffect(() => {
    const electronWin = window as unknown as {
      vsmartDesktop?: {
        isElectron?: boolean;
        getLicenseStatus?: (forceVerify?: boolean) => Promise<ClientLicenseStatus>;
      };
    };
    if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.getLicenseStatus) {
      // Instant local HMAC check on startup — avoids blocking UI behind hidden browser challenge
      void refreshLicenseStatus(false);
      // Silent background remote verification once UI is already interactive
      const bgTimer = window.setTimeout(() => {
        void refreshLicenseStatus(true);
      }, 5000);
      return () => window.clearTimeout(bgTimer);
    }
  }, [refreshLicenseStatus]);

  // First-run onboarding wizard inside installed Electron Desktop app once licensed
  useEffect(() => {
    if (!licenseStatus) return;
    if (licenseStatus.licenseRequired && !licenseStatus.activated) return;
    const isElectron = Boolean(
      (window as unknown as { vsmartDesktop?: { isElectron?: boolean } }).vsmartDesktop?.isElectron
    );
    if (isElectron && !window.localStorage.getItem('vsmart_onboarding_completed')) {
      setOnboardingOpen(true);
    }
  }, [licenseStatus]);

  useEffect(() => {
    attachedDocumentRef.current = attachedDocument;
  }, [attachedDocument]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const openUrlSmart = useCallback(async (rawUrl: string) => {
    if (!rawUrl || typeof window === 'undefined') return;
    let resolvedUrl = '';
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      resolvedUrl = parsed.toString();
    } catch {
      return;
    }

    const electronWin = window as unknown as {
      vsmartDesktop?: {
        isElectron?: boolean;
        openExternalUrl?: (url: string) => Promise<{ ok: boolean }>;
      };
    };
    if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.openExternalUrl) {
      const res = await electronWin.vsmartDesktop.openExternalUrl(resolvedUrl);
      if (res?.ok) return;
    }

    const anchor = document.createElement('a');
    anchor.href = resolvedUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }, []);

  const openProjectInExternalEditor = useCallback(async (projectName: string, editorId: string) => {
    const electronWin = window as unknown as {
      vsmartDesktop?: {
        isElectron?: boolean;
        openProjectInEditor?: (
          p: string,
          e: string
        ) => Promise<{ ok: boolean; editorName?: string; message: string }>;
      };
    };
    try {
      let result: { ok: boolean; editorName?: string; message: string };
      if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.openProjectInEditor) {
        result = await electronWin.vsmartDesktop.openProjectInEditor(projectName, editorId);
      } else {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/open-editor`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ editorId }),
        });
        result = (await res.json()) as { ok: boolean; editorName?: string; message: string };
      }
      if (!result.ok && result.message) {
        setErrorBanner(result.message);
      }
    } catch {
      setErrorBanner('चयनित PC Editor को खोलने में समस्या आई।');
    }
  }, []);

  const setMiniBarMode = useCallback((next: boolean) => {
    setMiniBarOpen(next);
    const electronWin = window as unknown as {
      vsmartDesktop?: {
        isElectron?: boolean;
        setMiniMode?: (enabled: boolean) => Promise<unknown>;
      };
    };
    if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.setMiniMode) {
      void electronWin.vsmartDesktop.setMiniMode(next);
    }
  }, []);

  useEffect(() => {
    const electronWin = window as unknown as {
      vsmartDesktop?: {
        isElectron?: boolean;
        onToggleMiniBar?: (cb: () => void) => () => void;
      };
    };
    if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.onToggleMiniBar) {
      return electronWin.vsmartDesktop.onToggleMiniBar(() => {
        setMiniBarOpen((prev) => {
          const next = !prev;
          const desktop = (
            window as unknown as { vsmartDesktop?: { setMiniMode?: (enabled: boolean) => Promise<unknown> } }
          ).vsmartDesktop;
          void desktop?.setMiniMode?.(next);
          return next;
        });
      });
    }
    return undefined;
  }, []);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    gmailAccessTokenRef.current = gmailAccessToken;
  }, [gmailAccessToken]);

  useEffect(() => {
    const unsubscribe = initGoogleAuth((snapshot) => {
      setGmailUser(snapshot.user);
      setGmailAccessToken(snapshot.accessToken);
      setNeedsGmailAuth(snapshot.needsAuth);
    });
    return () => unsubscribe();
  }, []);

  const handleGmailSignIn = useCallback(async () => {
    setGmailSigningIn(true);
    setGmailAuthError(null);
    try {
      const result = await signInWithGoogleGmail();
      setGmailUser(result.user);
      setGmailAccessToken(result.accessToken);
      setNeedsGmailAuth(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
      setGmailAuthError(msg);
    } finally {
      setGmailSigningIn(false);
    }
  }, []);

  const handleGmailSignOut = useCallback(async () => {
    await signOutGoogleGmail();
    setGmailUser(null);
    setGmailAccessToken(null);
    setNeedsGmailAuth(true);
    setGmailAuthError(null);
  }, []);

  const handleGmailTokenExpired = useCallback(() => {
    clearCachedGmailAccessToken();
    setGmailAccessToken(null);
    setNeedsGmailAuth(true);
    setGmailAuthError('Gmail session expired. Please sign in with Google again.');
  }, []);

  const refreshSyncTimerRef = useRef<number | null>(null);
  const skipNextSessionSaveRef = useRef<boolean>(false);

  const refreshBriefingAndRoutines = useCallback(async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const res = await fetch('/api/bootstrap?lite=1');
      if (!res.ok) return;
      const data = (await res.json()) as {
        briefing?: SystemBriefing;
        routines?: RoutineItem[];
        managedServers?: ActiveManagedServerSummary[];
      };
      if (data.briefing) setBriefing(data.briefing);
      if (Array.isArray(data.routines)) setRoutines(data.routines);
      if (Array.isArray(data.managedServers)) setActiveManagedServers(data.managedServers);
    } catch {
      // Ignore transient refresh error
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions');
      if (res.ok) {
        const list = (await res.json()) as ChatSession[];
        setSessions(list);
        return list;
      }
    } catch {
      // Ignore transient error
    }
    return [];
  }, []);

  const refreshAllData = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) return;
      const data = (await res.json()) as {
        settings?: AppSettings;
        memories?: MemoryItem[];
        reminders?: ReminderItem[];
        tasks?: TaskItem[];
        workspaceFiles?: WorkspaceFileEntry[];
        briefing?: SystemBriefing;
        routines?: RoutineItem[];
        sessions?: ChatSession[];
        managedServers?: ActiveManagedServerSummary[];
        licenseStatus?: ClientLicenseStatus | null;
      };
      if (data.settings) setSettings(data.settings);
      if (Array.isArray(data.memories)) setMemories(data.memories);
      if (Array.isArray(data.reminders)) setReminders(data.reminders);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      if (Array.isArray(data.workspaceFiles)) setWorkspaceFiles(data.workspaceFiles);
      if (data.briefing) setBriefing(data.briefing);
      if (Array.isArray(data.routines)) setRoutines(data.routines);
      if (Array.isArray(data.managedServers)) setActiveManagedServers(data.managedServers);
      if (data.licenseStatus) {
        setLicenseStatus((prev) => prev ?? data.licenseStatus ?? null);
      }
      if (Array.isArray(data.sessions)) {
        setSessions(data.sessions);
        if (data.sessions.length > 0 && messagesRef.current.length === 0) {
          skipNextSessionSaveRef.current = true;
          setActiveSessionId(data.sessions[0].id);
          setMessages(data.sessions[0].messages);
        }
      }
    } catch {
      // Initial load retry handled smoothly
    }
  }, []);

  useEffect(() => {
    void refreshAllData();
  }, [refreshAllData]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refreshBriefingAndRoutines();
    }, 120000);
    return () => {
      window.clearInterval(timer);
      if (refreshSyncTimerRef.current !== null) {
        window.clearTimeout(refreshSyncTimerRef.current);
        refreshSyncTimerRef.current = null;
      }
    };
  }, [refreshBriefingAndRoutines]);

  const refreshProductivityAndFiles = useCallback(async () => {
    if (refreshSyncTimerRef.current !== null) return;
    refreshSyncTimerRef.current = window.setTimeout(async () => {
      refreshSyncTimerRef.current = null;
      try {
        const res = await fetch('/api/bootstrap?lite=1');
        if (!res.ok) return;
        const data = (await res.json()) as {
          memories?: MemoryItem[];
          reminders?: ReminderItem[];
          tasks?: TaskItem[];
          workspaceFiles?: WorkspaceFileEntry[];
          briefing?: SystemBriefing;
          routines?: RoutineItem[];
          managedServers?: ActiveManagedServerSummary[];
        };
        if (Array.isArray(data.reminders)) setReminders(data.reminders);
        if (Array.isArray(data.tasks)) setTasks(data.tasks);
        if (Array.isArray(data.memories)) setMemories(data.memories);
        if (Array.isArray(data.workspaceFiles)) setWorkspaceFiles(data.workspaceFiles);
        if (data.briefing) setBriefing(data.briefing);
        if (Array.isArray(data.routines)) setRoutines(data.routines);
        if (Array.isArray(data.managedServers)) setActiveManagedServers(data.managedServers);
      } catch {
        // Ignore transient refresh error
      }
    }, 1200);
  }, []);

  // Persist active conversation session when streaming settles (skip initial hydration)
  useEffect(() => {
    if (isStreaming || messages.length === 0) return;
    if (skipNextSessionSaveRef.current) {
      skipNextSessionSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void fetch(`/api/sessions/${encodeURIComponent(activeSessionId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: messages.slice(-60) }),
      }).then(() => refreshSessions());
    }, 600);
    return () => window.clearTimeout(timer);
  }, [messages, isStreaming, activeSessionId, refreshSessions]);

  const handleInterrupt = useCallback(() => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setIsStreaming(false);
    ttsRef.current?.interrupt();
    voiceRef.current?.setAssistantReplying(false);
    voiceRef.current?.setAssistantSpeaking(false);
    setStatus(voiceRef.current?.isRunning() ? (settingsRef.current.voice.wakeWordEnabled ? 'wake_armed' : 'listening') : 'standby');
  }, []);

  const sendCommand = useCallback(
    async (
      text: string,
      overrideScreenImage?: string,
      options?: { bypassEditorChooser?: boolean; wantsBrowser?: boolean }
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      // Immediate voice interrupt command check (English, Hinglish & Devanagari Hindi)
      if (/^(stop|ruko|bas|cancel|chup|band karo|रोको|रुक जाओ|रुकिए|चुप|बंद करो|रद्द करो)$/i.test(trimmed)) {
        const pendingMsg = [...messagesRef.current].reverse().find((m) => m.pendingConfirmation);
        if (pendingMsg?.pendingConfirmation && /^(cancel|रद्द करो)$/i.test(trimmed)) {
          await confirmationResolverRef.current?.(pendingMsg.id, pendingMsg.pendingConfirmation, false);
          return;
        }
        handleInterrupt();
        return;
      }

      // Voice or text resolution for active human-in-the-loop confirmation gates
      const pendingMsg = [...messagesRef.current].reverse().find((m) => m.pendingConfirmation);
      if (pendingMsg?.pendingConfirmation) {
        if (
          /^(approve|approved|yes|confirm|go ahead|proceed|haan|haan kar do|kar do|theek hai|हाँ|हां|हाँ कर दो|कर दो|ठीक है|पूरा करो)$/i.test(
            trimmed
          )
        ) {
          await confirmationResolverRef.current?.(pendingMsg.id, pendingMsg.pendingConfirmation, true);
          return;
        }
        if (/^(deny|reject|no|nahi|mat karo|cancel action|rehne do|नहीं|मत करो|रहने दो|रद्द करो)$/i.test(trimmed)) {
          await confirmationResolverRef.current?.(pendingMsg.id, pendingMsg.pendingConfirmation, false);
          return;
        }
      }

      // Smart PC System Analysis & Code Editor Chooser for new coding project prompts
      // Skip repeating the question when the user already named an editor or previously chose one
      const codeIntent = analyzeCodingBuildIntent(trimmed);
      const inlineEditorMatch =
        /\b(android\s*studio)\b/i.test(trimmed)
          ? { id: 'android_studio', name: 'Android Studio' }
          : /\b(visual\s*studio\s*code|vs\s*code|vscode)\b/i.test(trimmed)
            ? { id: 'vscode', name: 'VS Code' }
            : /\b(cursor\s*(?:ide|editor)?)\b/i.test(trimmed)
              ? { id: 'cursor', name: 'Cursor' }
              : /\b(windsurf)\b/i.test(trimmed)
                ? { id: 'windsurf', name: 'Windsurf' }
                : /\b(sublime\s*text|sublime)\b/i.test(trimmed)
                  ? { id: 'sublime', name: 'Sublime Text' }
                  : /\b(code\s*studio|vsmart\s*studio|built[-\s]?in\s*editor|in[-\s]?app\s*editor)\b/i.test(trimmed)
                    ? { id: 'vsmart_code_studio', name: 'VSmart Code Studio' }
                    : null;
      const savedEditorId =
        typeof window !== 'undefined' ? window.localStorage.getItem('vsmart_preferred_editor_id') : null;
      const savedEditorName =
        typeof window !== 'undefined' ? window.localStorage.getItem('vsmart_preferred_editor_name') : null;

      // Ignore stale vsmart_code_studio saved defaults unless user explicitly asked for Code Studio
      const usableSavedEditorId =
        savedEditorId && savedEditorId !== 'vsmart_code_studio' ? savedEditorId : null;

      if (
        codeIntent.isNewCodeBuild &&
        !options?.bypassEditorChooser &&
        activeTabRef.current !== 'studio'
      ) {
        if (inlineEditorMatch) {
          window.localStorage.setItem('vsmart_preferred_editor_id', inlineEditorMatch.id);
          window.localStorage.setItem('vsmart_preferred_editor_name', inlineEditorMatch.name);
          pendingBuildTargetRef.current = {
            editorId: inlineEditorMatch.id,
            editorName: inlineEditorMatch.name,
            openInBrowser: Boolean(options?.wantsBrowser || codeIntent.wantsBrowser),
          };
        } else if (usableSavedEditorId) {
          pendingBuildTargetRef.current = {
            editorId: usableSavedEditorId,
            editorName: savedEditorName || usableSavedEditorId,
            openInBrowser: Boolean(options?.wantsBrowser || codeIntent.wantsBrowser),
          };
        } else {
          // Always ask ONCE which REAL PC editor to use (never silently build in background!)
          setEditorChooserState({
            open: true,
            mode: 'pre_build',
            promptText: trimmed,
            projectName: null,
            defaultOpenInBrowser: codeIntent.wantsBrowser,
            hasHtmlPreview: true,
          });
          return;
        }
      }

      // Keep Code Studio open during Voice/AI coding commands; otherwise show Console
      setActiveTab((prev) => (prev === 'studio' ? 'studio' : 'console'));
      setErrorBanner(null);
      streamAbortRef.current?.abort();

      const abortController = new AbortController();
      streamAbortRef.current = abortController;

      const screenSnapshot = overrideScreenImage ?? attachedScreenImage;
      if (!overrideScreenImage) {
        setAttachedScreenImage(null);
      }

      const userMsg: ChatMessage = {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
        screenAttached: Boolean(screenSnapshot),
      };

      const assistantId = `msg_${Date.now()}_a`;
      const assistantStub: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
        toolCalls: [],
      };

      const historyPayload = messagesRef.current.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: m.content,
      }));

      setMessages((prev) => [...prev, userMsg, assistantStub]);
      setIsStreaming(true);
      setStatus('thinking');
      voiceRef.current?.setAssistantReplying(true);
      ttsRef.current?.beginStream();

      const electronWin = window as unknown as {
        vsmartDesktop?: {
          isElectron?: boolean;
          runDesktopAction?: (payload: { action: string; target?: string; value?: number }) => Promise<{ ok: boolean; summary: string }>;
          visualTypeText?: (payload: { text: string; windowTitleHint?: string; pressEnter?: boolean; delayMs?: number }) => Promise<{ ok: boolean; summary: string }>;
          focusWindow?: (windowTitleHint: string) => Promise<{ ok: boolean; summary: string }>;
        };
      };

      try {
        // Client-side Gmail inbox bridge + attached PDF/Document context
        let outboundMessage = trimmed;
        const activeDoc = attachedDocumentRef.current;
        if (activeDoc) {
          setAttachedDocument(null);
          outboundMessage = `${trimmed}\n\n[Attached Document: ${activeDoc.filename} (${activeDoc.relPath})]\n${activeDoc.text}`;
        }

        const asksForGmailInbox =
          !trimmed.includes('मेरे Gmail Inbox के ये ताज़ा ईमेल्स') &&
          (/\b(gmail|inbox|unread\s+emails?|check\s+my\s+email|read\s+my\s+email)\b/i.test(trimmed) ||
            /मेरा\s*(ईमेल|जीमेल)|मेरे\s*(ईमेल|मेल|जीमेल)/i.test(trimmed));

        if (asksForGmailInbox && gmailAccessTokenRef.current) {
          try {
            const recent = await listGmailMessages(gmailAccessTokenRef.current, { maxResults: 5 });
            if (recent.length > 0) {
              const digest = recent
                .map(
                  (m, i) =>
                    `${i + 1}. ${m.unread ? '[UNREAD] ' : ''}From: ${m.from} | Subject: ${m.subject} | Snippet: ${m.snippet.slice(0, 110)}`
                )
                .join('\n');
              outboundMessage = `${trimmed}\n\n[Connected User Gmail Inbox Snapshot — Latest ${recent.length} messages]\n${digest}`;
            } else {
              outboundMessage = `${trimmed}\n\n[Connected User Gmail Inbox Snapshot: Inbox is currently empty.]`;
            }
          } catch (gmailErr) {
            if (gmailErr instanceof GmailAuthExpiredError) {
              handleGmailTokenExpired();
            }
          }
        } else if (asksForGmailInbox && !gmailAccessTokenRef.current) {
          outboundMessage = `${trimmed}\n\n[System Note: The user has not signed in to Gmail yet. Politely tell them in Hindi/Hinglish to open the Gmail tab in the left sidebar and click "Sign in with Google" to connect their own Gmail account.]`;
        }

        const response = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            message: outboundMessage,
            history: historyPayload,
            screenImageBase64: screenSnapshot ?? undefined,
            isElectronRuntime: Boolean(electronWin.vsmartDesktop?.isElectron),
            sessionId: activeSessionId,
            activeProjectName: studioProjectName ?? undefined,
          }),
        });

        if (!response.ok || !response.body) {
          throw new Error(`Server error (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedAssistantText = '';
        const streamToolCalls: ToolCallRecord[] = [];
        let streamHasPendingConfirmation = false;
        let streamHadError = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const line = frame.trim();
            if (!line.startsWith('data: ')) continue;
            const jsonStr = line.slice(6);
            let event: Record<string, unknown>;
            try {
              event = JSON.parse(jsonStr) as Record<string, unknown>;
            } catch {
              continue;
            }

            if (event.type === 'meta') {
              const label = `${String(event.provider)} · ${String(event.model)}`;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, providerUsed: label } : m))
              );
            } else if (event.type === 'plan') {
              const plan = event.plan as TaskPlan;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, plan } : m))
              );
            } else if (event.type === 'text_delta') {
              const delta = String(event.delta ?? '');
              streamedAssistantText += delta;
              if (streamedAssistantText.trim()) {
                voiceRef.current?.setLastAssistantReply(streamedAssistantText);
              }
              ttsRef.current?.enqueueDelta(delta);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: m.content + delta } : m
                )
              );
            } else if (event.type === 'tool_start') {
              setStatus('executing');
              const tc = event.toolCall as ToolCallRecord;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, toolCalls: [...(m.toolCalls ?? []), tc] }
                    : m
                )
              );
            } else if (event.type === 'tool_result') {
              const tc = event.toolCall as ToolCallRecord;
              const existingIdx = streamToolCalls.findIndex((item) => item.id === tc.id);
              if (existingIdx >= 0) {
                streamToolCalls[existingIdx] = tc;
              } else {
                streamToolCalls.push(tc);
              }
              setToolHistory((prev) => [tc, ...prev].slice(0, 40));
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id !== assistantId) return m;
                  const existing = m.toolCalls ?? [];
                  const has = existing.some((e) => e.id === tc.id);
                  const updated = has
                    ? existing.map((e) => (e.id === tc.id ? tc : e))
                    : [...existing, tc];
                  return { ...m, toolCalls: updated };
                })
              );

              // Sync Code Studio & handle automatic Browser / PC Editor opening when AI builds a project
              if (
                tc.toolName === 'scaffold_project' ||
                tc.toolName === 'write_file' ||
                tc.toolName === 'patch_project_file' ||
                tc.toolName === 'run_project_code' ||
                tc.toolName === 'run_project_tests' ||
                tc.toolName === 'audit_codebase' ||
                tc.toolName === 'verify_project' ||
                tc.toolName === 'list_project_files' ||
                tc.toolName === 'open_project_in_editor' ||
                tc.toolName === 'inspect_project_errors'
              ) {
                const builtProjectName =
                  typeof tc.data?.projectName === 'string' && tc.data.projectName.trim()
                    ? tc.data.projectName.trim()
                    : null;
                if (builtProjectName) {
                  setStudioProjectName(builtProjectName);
                }
                setStudioRefreshTick((n) => n + 1);

                if (tc.toolName === 'open_project_in_editor' && tc.status === 'completed' && builtProjectName) {
                  const chosenEditorId = typeof tc.data?.editorId === 'string' ? tc.data.editorId : '';
                  const chosenEditorName = typeof tc.data?.editorName === 'string' ? tc.data.editorName : chosenEditorId;
                  if (chosenEditorId) {
                    window.localStorage.setItem('vsmart_preferred_editor_id', chosenEditorId);
                    window.localStorage.setItem('vsmart_preferred_editor_name', chosenEditorName);
                  }
                  if (chosenEditorId === 'vsmart_code_studio') {
                    setActiveTab('studio');
                  }
                }

                if (tc.toolName === 'scaffold_project' && tc.status === 'completed' && builtProjectName) {
                  const chosenTarget = pendingBuildTargetRef.current;
                  pendingBuildTargetRef.current = null;
                  const shouldAutoBrowser = Boolean(
                    chosenTarget?.openInBrowser || options?.wantsBrowser || codeIntent.wantsBrowser
                  );
                  const previewUrl =
                    typeof tc.data?.previewUrl === 'string' && tc.data.previewUrl.trim()
                      ? tc.data.previewUrl.trim()
                      : tc.data?.hasHtmlPreview
                        ? `/api/projects/${encodeURIComponent(builtProjectName)}/preview`
                        : '';

                  if (shouldAutoBrowser && previewUrl) {
                    void openUrlSmart(previewUrl);
                  }

                  const serverLaunch = tc.data?.editorLaunch as { ok?: boolean; editorId?: string } | undefined;
                  const desiredEditorId =
                    chosenTarget?.editorId ||
                    (typeof tc.data?.editorId === 'string' ? tc.data.editorId : '') ||
                    (usableSavedEditorId ?? 'vscode');
                  const mainFile = typeof tc.data?.mainFile === 'string' ? tc.data.mainFile : '';

                  if (desiredEditorId === 'vsmart_code_studio' && !shouldAutoBrowser) {
                    setActiveTab('studio');
                  } else if (desiredEditorId !== 'vsmart_code_studio' && !serverLaunch?.ok) {
                    // Launch the real PC editor + main file via Electron Desktop bridge if available
                    const desktopBridge = (
                      window as unknown as {
                        vsmartDesktop?: {
                          isElectron?: boolean;
                          openProjectInEditor?: (p: string, e: string) => Promise<unknown>;
                          openFileInEditor?: (p: string, f: string, e: string) => Promise<unknown>;
                        };
                      }
                    ).vsmartDesktop;
                    if (desktopBridge?.isElectron) {
                      void desktopBridge.openProjectInEditor?.(builtProjectName, desiredEditorId);
                      if (mainFile) {
                        void desktopBridge.openFileInEditor?.(builtProjectName, mainFile, desiredEditorId);
                      }
                    } else if (chosenTarget) {
                      void openProjectInExternalEditor(builtProjectName, desiredEditorId);
                    }
                  }
                }
              }

              // Handle browser URL, page navigation & desktop modal actions returned by voice/tool commands
              if (tc.data?.clientAction === 'open_url' && typeof tc.data.url === 'string') {
                void openUrlSmart(tc.data.url);
              } else if (
                tc.data?.clientAction === 'navigate_tab' &&
                typeof tc.data.tab === 'string' &&
                ['console', 'studio', 'files', 'automation', 'gmail', 'settings', 'guide'].includes(tc.data.tab)
              ) {
                setActiveTab(tc.data.tab as ActiveTab);
              } else if (
                tc.data?.clientAction === 'open_code_studio_file' &&
                tc.data?.editorId === 'vsmart_code_studio' &&
                typeof tc.data.projectName === 'string'
              ) {
                setStudioProjectName(tc.data.projectName);
                setStudioRefreshTick((n) => n + 1);
                setActiveTab('studio');
              } else if (tc.data?.clientAction === 'open_system_apps') {
                setAppsModalOpen(true);
              } else if (tc.data?.clientAction === 'open_editor_chooser') {
                setEditorChooserState({
                  open: true,
                  mode: 'open_existing',
                  projectName: studioProjectName,
                  hasHtmlPreview: true,
                });
              } else if (tc.data?.clientAction === 'take_screenshot') {
                void takeScreenshotRef.current?.(false);
              } else if (tc.data?.clientAction === 'take_screenshot_analyze') {
                void takeScreenshotRef.current?.(true);
              } else if (
                tc.data?.clientAction === 'visual_type' &&
                typeof tc.data.text === 'string' &&
                electronWin.vsmartDesktop?.isElectron &&
                electronWin.vsmartDesktop.visualTypeText
              ) {
                void electronWin.vsmartDesktop
                  .visualTypeText({
                    text: tc.data.text,
                    windowTitleHint:
                      typeof tc.data.windowTitleHint === 'string' ? tc.data.windowTitleHint : undefined,
                    pressEnter: Boolean(tc.data.pressEnter),
                  })
                  .then((res) => {
                    if (res && !res.ok && res.summary) {
                      setErrorBanner(res.summary);
                    }
                  })
                  .catch(() => undefined);
              }

              // Handle Electron Desktop IPC bridge action if running inside Electron shell
              if (
                tc.data?.electronAction &&
                electronWin.vsmartDesktop?.isElectron
              ) {
                if (tc.data.electronAction === 'reveal_path' && typeof tc.data.targetPath === 'string') {
                  const bridge = (
                    window as unknown as {
                      vsmartDesktop?: {
                        revealPath?: (p: string) => Promise<{ ok?: boolean; message?: string }>;
                      };
                    }
                  ).vsmartDesktop;
                  void bridge
                    ?.revealPath?.(tc.data.targetPath)
                    .then((res) => {
                      if (res && res.ok === false && res.message) {
                        setErrorBanner(res.message);
                      }
                    })
                    .catch((err) => {
                      setErrorBanner(err instanceof Error ? err.message : 'Folder could not be opened on this PC.');
                    });
                } else if (
                  tc.data.electronAction === 'focus_window' &&
                  typeof tc.data.windowTitleHint === 'string' &&
                  electronWin.vsmartDesktop.focusWindow
                ) {
                  void electronWin.vsmartDesktop
                    .focusWindow(tc.data.windowTitleHint)
                    .then((res) => {
                      if (res && !res.ok && res.summary) {
                        setErrorBanner(res.summary);
                      }
                    })
                    .catch((err) => {
                      setErrorBanner(err instanceof Error ? err.message : 'Could not focus window.');
                    });
                } else if (electronWin.vsmartDesktop.runDesktopAction) {
                  void electronWin.vsmartDesktop
                    .runDesktopAction({
                      action: String(tc.data.electronAction),
                      target: tc.data.target ? String(tc.data.target) : undefined,
                      value: typeof tc.data.value === 'number' ? tc.data.value : undefined,
                    })
                    .then((res) => {
                      const typed = res as { ok?: boolean; summary?: string } | undefined;
                      if (typed && typed.ok === false && typed.summary) {
                        setErrorBanner(typed.summary);
                      }
                    })
                    .catch((err) => {
                      setErrorBanner(
                        err instanceof Error ? err.message : 'Desktop action failed on this PC.'
                      );
                    });
                }
              }

              void refreshProductivityAndFiles();
            } else if (event.type === 'confirmation_required') {
              streamHasPendingConfirmation = true;
              const conf = event.confirmation as PendingConfirmation;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, pendingConfirmation: conf } : m
                )
              );
            } else if (event.type === 'grounding') {
              const links = event.links as GroundingLink[];
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, groundingLinks: links } : m
                )
              );
            } else if (event.type === 'done') {
              const fullReply = String(event.fullText ?? '') || streamedAssistantText;
              const completionLine = buildTaskCompletionLine({
                language: settingsRef.current.voice.language,
                assistantReply: fullReply,
                toolCalls: streamToolCalls,
                hasPendingConfirmation: streamHasPendingConfirmation,
                hadError: streamHadError,
              });
              const combinedSpoken = completionLine
                ? fullReply
                  ? `${fullReply.trim()}\n\n${completionLine}`
                  : completionLine
                : fullReply;
              if (combinedSpoken) {
                voiceRef.current?.setLastAssistantReply(combinedSpoken);
              }
              if (completionLine) {
                ttsRef.current?.enqueueDelta(` ${completionLine}`);
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          content: m.content.trim()
                            ? `${m.content.trim()}\n\n${completionLine}`
                            : completionLine,
                        }
                      : m
                  )
                );
              }
              ttsRef.current?.flush();
              const latencyMs = Number(event.latencyMs ?? 0);
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, latencyMs } : m))
              );
            } else if (event.type === 'error') {
              streamHadError = true;
              const errMsg = String(event.message ?? 'Request failed');
              setErrorBanner(errMsg);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId && !m.content ? { ...m, content: `Error: ${errMsg}` } : m
                )
              );
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          const msg = err instanceof Error ? err.message : 'Streaming request failed';
          setErrorBanner(msg);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId && !m.content ? { ...m, content: `Error: ${msg}` } : m
            )
          );
        }
      } finally {
        setIsStreaming(false);
        voiceRef.current?.setAssistantReplying(false);
        setStatus((curr) => {
          if (curr === 'speaking') return 'speaking';
          return voiceRef.current?.isRunning()
            ? settingsRef.current.voice.wakeWordEnabled
              ? 'wake_armed'
              : 'listening'
            : 'standby';
        });
      }
    },
    [attachedScreenImage, handleInterrupt, openProjectInExternalEditor, openUrlSmart, refreshProductivityAndFiles, studioProjectName]
  );

  const sendCommandRef = useRef(sendCommand);
  const handleInterruptRef = useRef(handleInterrupt);
  sendCommandRef.current = sendCommand;
  handleInterruptRef.current = handleInterrupt;

  // Auto-dismiss transient error banners so alerts never get stuck on screen
  useEffect(() => {
    if (!errorBanner) return;
    const timer = window.setTimeout(() => {
      setErrorBanner((curr) => (curr === errorBanner ? null : curr));
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [errorBanner]);

  // Initialize TTS and Voice engines truly ONCE for the entire app lifetime
  useEffect(() => {
    const tts = new TTSEngine(settingsRef.current.tts, (speaking) => {
      setIsSpeaking(speaking);
      voiceRef.current?.setAssistantSpeaking(speaking);
      setStatus((prev) => {
        if (speaking) return 'speaking';
        if (prev === 'speaking') {
          return voiceRef.current?.isRunning()
            ? settingsRef.current.voice.wakeWordEnabled
              ? 'wake_armed'
              : 'listening'
            : 'standby';
        }
        return prev;
      });
    });
    ttsRef.current = tts;

    const voice = new VoiceEngine(settingsRef.current.voice, {
      onAudioLevel: (rms) => {
        setAudioRms(rms);
      },
      onInterimTranscript: (txt) => setInterimTranscript(txt),
      onFinalCommand: (cmd) => {
        void sendCommandRef.current(cmd);
      },
      onWakeWordDetected: () => {
        setErrorBanner(null);
      },
      onBargeIn: () => {
        handleInterruptRef.current();
      },
      onStateChange: (s) => {
        setStatus(s);
        setVoiceActive(s !== 'standby');
      },
      onError: (msg) => {
        setErrorBanner(msg);
        setStatus('standby');
        setVoiceActive(false);
      },
      onIdlePause: (msg) => {
        setStatus('standby');
        setVoiceActive(false);
        setInterimTranscript('');
        setAudioRms(0);
        setErrorBanner(msg);
      },
    });
    voiceRef.current = voice;

    return () => {
      voice.stop();
      tts.interrupt();
    };
  }, []);

  useEffect(() => {
    voiceRef.current?.updateSettings(settings.voice);
    ttsRef.current?.updateSettings(settings.tts, settings.assistant?.tone);
    const electronWin = window as unknown as {
      vsmartDesktop?: {
        isElectron?: boolean;
        setTraySettings?: (opts: { minimizeToTray: boolean }) => Promise<unknown>;
      };
    };
    if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.setTraySettings) {
      void electronWin.vsmartDesktop.setTraySettings({
        minimizeToTray: settings.desktop.minimizeToTray,
      });
    }
  }, [settings]);

  // Track real browser microphone permission state without prompting unnecessarily on mount
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      setMicPermissionState('unsupported');
      return;
    }
    let mounted = true;
    let statusObj: PermissionStatus | null = null;
    const syncState = (state: PermissionState) => {
      if (!mounted) return;
      setMicPermissionState(state);
    };
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((res) => {
        if (!mounted) return;
        statusObj = res;
        syncState(res.state);
        res.onchange = () => syncState(res.state);
      })
      .catch(() => {
        if (mounted) setMicPermissionState('unsupported');
      });
    return () => {
      mounted = false;
      if (statusObj) statusObj.onchange = null;
    };
  }, []);

  const persistPrivacyMuted = useCallback(async (muted: boolean) => {
    const next: AppSettings = {
      ...settingsRef.current,
      voice: { ...settingsRef.current.voice, privacyMuted: muted },
    };
    settingsRef.current = next;
    setSettings(next);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (res.ok) {
        const saved = (await res.json()) as AppSettings;
        setSettings(saved);
      }
    } catch {
      // Keep local mute state responsive even if backend sync temporarily fails
    }
  }, []);

  const handleToggleMicMute = useCallback(async () => {
    const nextMuted = !settingsRef.current.voice.privacyMuted;
    setErrorBanner(null);
    voiceRef.current?.setMuted(nextMuted);
    if (nextMuted) {
      setInterimTranscript('');
      setAudioRms(0);
      setStatus('standby');
      setVoiceActive(false);
    }
    await persistPrivacyMuted(nextMuted);
  }, [persistPrivacyMuted]);

  const handleAllowMicPermission = useCallback(async () => {
    setErrorBanner(null);
    await persistPrivacyMuted(false);
    voiceRef.current?.setMuted(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicPermissionState('unsupported');
      setErrorBanner('इस ब्राउज़र/डिवाइस में माइक्रोफ़ोन API उपलब्ध नहीं है।');
      return;
    }
    await voiceRef.current?.start(settingsRef.current.voice.wakeWordEnabled ? 'wake_word' : 'direct');
    if (voiceRef.current?.isRunning()) {
      setMicPermissionState('granted');
      return;
    }
    if (navigator.permissions?.query) {
      try {
        const perm = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        setMicPermissionState(perm.state);
        return;
      } catch {
        // Fallback below
      }
    }
    setMicPermissionState('denied');
  }, [persistPrivacyMuted]);

  const handleBlockMicPermission = useCallback(async () => {
    setErrorBanner(null);
    voiceRef.current?.setMuted(true);
    voiceRef.current?.stop();
    setVoiceActive(false);
    setInterimTranscript('');
    setAudioRms(0);
    setStatus('standby');
    await persistPrivacyMuted(true);
  }, [persistPrivacyMuted]);

  const handleToggleVoice = useCallback(async () => {
    if (!voiceRef.current) return;
    setErrorBanner(null);

    // If VSmart is currently speaking or streaming, clicking Mic interrupts immediately and listens!
    if (isSpeaking || isStreaming) {
      handleInterrupt();
      if (voiceRef.current.isRunning()) {
        voiceRef.current.forceClearGate();
      } else {
        await voiceRef.current.start(settingsRef.current.voice.wakeWordEnabled ? 'wake_word' : 'direct');
      }
      return;
    }

    if (voiceRef.current.isRunning()) {
      // If user spoke and tapped Mic to finish, send/transcribe what they just said instead of discarding it!
      if (voiceRef.current.flushActiveSpeech()) {
        return;
      }
      voiceRef.current.stop();
      setVoiceActive(false);
      setStatus('standby');
    } else {
      await voiceRef.current.start(settingsRef.current.voice.wakeWordEnabled ? 'wake_word' : 'direct');
    }
  }, [handleInterrupt, isSpeaking, isStreaming]);

  const handleResolveConfirmation = useCallback(
    async (messageId: string, confirmation: PendingConfirmation, approved: boolean) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, pendingConfirmation: undefined } : m))
      );

      const res = await fetch('/api/tools/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmationId: confirmation.id, approved }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        summary?: string;
        toolName?: string;
        durationMs?: number;
        data?: Record<string, unknown>;
      };

      const summary = data.summary || (approved ? 'Action executed.' : 'Action cancelled.');
      const record: ToolCallRecord = {
        id: `tc_conf_${Date.now()}`,
        toolName: confirmation.toolName,
        args: confirmation.args,
        status: approved ? (data.ok ? 'completed' : 'failed') : 'cancelled',
        summary,
        durationMs: data.durationMs,
        timestamp: new Date().toISOString(),
        data: data.data,
      };

      const completionNote = approved
        ? buildTaskCompletionLine({
            language: settingsRef.current.voice.language,
            assistantReply: summary,
            toolCalls: [record],
            hadError: !data.ok,
          })
        : null;
      const finalSummary = completionNote ? `${summary}\n\n${completionNote}` : summary;

      setToolHistory((prev) => [record, ...prev]);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_conf_${Date.now()}`,
          role: 'assistant',
          content: finalSummary,
          timestamp: new Date().toISOString(),
          toolCalls: [record],
        },
      ]);
      if (settingsRef.current.tts.enabled && settingsRef.current.tts.autoSpeak) {
        voiceRef.current?.setLastAssistantReply(finalSummary);
        ttsRef.current?.speakImmediate(finalSummary);
      }

      // Immediately open verified local server URL or Code Studio file after user clicks Approve!
      if (approved && data.ok && data.data) {
        if (data.data.clientAction === 'open_url' && typeof data.data.url === 'string') {
          void openUrlSmart(data.data.url);
        } else if (
          data.data.clientAction === 'navigate_tab' &&
          typeof data.data.tab === 'string' &&
          ['console', 'studio', 'files', 'automation', 'gmail', 'settings', 'guide'].includes(data.data.tab)
        ) {
          setActiveTab(data.data.tab as ActiveTab);
        } else if (
          data.data.clientAction === 'open_code_studio_file' &&
          data.data.editorId === 'vsmart_code_studio' &&
          typeof data.data.projectName === 'string'
        ) {
          setStudioProjectName(data.data.projectName);
          setStudioRefreshTick((n) => n + 1);
          setActiveTab('studio');
        }
        if (
          confirmation.toolName === 'start_local_server' ||
          confirmation.toolName === 'stop_local_server'
        ) {
          void fetch('/api/system/managed-servers')
            .then((r) => r.json())
            .then((srvJson: { servers?: ActiveManagedServerSummary[] }) => {
              if (Array.isArray(srvJson.servers)) {
                setActiveManagedServers(srvJson.servers);
              }
            })
            .catch(() => undefined);
        }
      }

      void refreshProductivityAndFiles();
    },
    [openUrlSmart, refreshProductivityAndFiles]
  );

  const handleStopManagedServer = useCallback(async (target: string | number) => {
    try {
      const res = await fetch('/api/system/managed-servers/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string };
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_srv_stop_${Date.now()}`,
          role: 'assistant',
          content: json.message || (json.ok ? 'लोकल सर्वर बंद कर दिया गया।' : 'सर्वर बंद नहीं हुआ।'),
          timestamp: new Date().toISOString(),
        },
      ]);
      const listRes = await fetch('/api/system/managed-servers');
      const listJson = (await listRes.json()) as { servers?: ActiveManagedServerSummary[] };
      if (Array.isArray(listJson.servers)) {
        setActiveManagedServers(listJson.servers);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const handleSelectAppChoice = useCallback(
    async (category: string, option: AppChoiceOption) => {
      try {
        await fetch('/api/context/app-preference', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: activeSessionId,
            category,
            appId: option.appId,
            appName: option.appName,
            projectName: studioProjectName,
          }),
        });
        if (category === 'code_editor' || category === 'editor') {
          window.localStorage.setItem('vsmart_preferred_editor_id', option.appId);
          window.localStorage.setItem('vsmart_preferred_editor_name', option.appName);
          setPreferredEditorName(option.appName);
        } else if (category === 'browser') {
          window.localStorage.setItem('vsmart_preferred_browser_id', option.appId);
          window.localStorage.setItem('vsmart_preferred_browser_name', option.appName);
          setPreferredBrowserName(option.appName);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_app_choice_${Date.now()}`,
            role: 'assistant',
            content: `बढ़िया बॉस! अब ${category.replace('_', ' ')} के लिए "${option.appName}" सेव कर लिया है। आगे के सारे काम इसी में होंगे।`,
            timestamp: new Date().toISOString(),
          },
        ]);
      } catch {
        // ignore transient error
      }
    },
    [activeSessionId, studioProjectName]
  );

  useEffect(() => {
    confirmationResolverRef.current = handleResolveConfirmation;
  }, [handleResolveConfirmation]);

  // Global JARVIS hotkeys: Ctrl+Shift+Space (Mini Bar), Ctrl/Cmd+K (Command Palette), Alt+V (Toggle Voice), Esc (Interrupt/Close)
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
        void handleToggleVoice();
        return;
      }
      if (e.key === 'Escape') {
        if (miniBarOpen) {
          setMiniBarMode(false);
        } else if (paletteOpen) {
          setPaletteOpen(false);
        } else if (isSpeaking || isStreaming) {
          handleInterrupt();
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
          voiceRef.current?.notifyKeyboardActivity(1500);
          setInterimTranscript('');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [miniBarOpen, setMiniBarMode, paletteOpen, isSpeaking, isStreaming, handleInterrupt, handleToggleVoice]);

  const handleNewSession = useCallback(() => {
    handleInterrupt();
    setActiveSessionId(`sess_${Date.now()}`);
    setMessages([]);
    setActiveTab('console');
  }, [handleInterrupt]);

  const handleClearChat = useCallback(async () => {
    handleInterrupt();
    const currentId = activeSessionId;
    setMessages([]);
    setActiveSessionId(`sess_${Date.now()}`);
    if (currentId) {
      try {
        await fetch(`/api/sessions/${encodeURIComponent(currentId)}`, { method: 'DELETE' });
        await refreshSessions();
      } catch {
        // Ignore if session was not persisted yet
      }
    }
  }, [activeSessionId, handleInterrupt, refreshSessions]);

  const handleSelectSession = useCallback(
    (sess: ChatSession) => {
      handleInterrupt();
      setActiveSessionId(sess.id);
      setMessages(sess.messages);
      setActiveTab('console');
    },
    [handleInterrupt]
  );

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      await fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
      const updated = await refreshSessions();
      if (sessionId === activeSessionId) {
        if (updated.length > 0) {
          setActiveSessionId(updated[0].id);
          setMessages(updated[0].messages);
        } else {
          setActiveSessionId(`sess_${Date.now()}`);
          setMessages([]);
        }
      }
    },
    [activeSessionId, refreshSessions]
  );

  const handleSpeakBriefing = useCallback(async () => {
    try {
      const res = await fetch('/api/system/briefing');
      if (res.ok) {
        const fresh = (await res.json()) as SystemBriefing;
        setBriefing(fresh);
        ttsRef.current?.speakImmediate(fresh.spokenSummary);
      }
    } catch {
      if (briefing?.spokenSummary) {
        ttsRef.current?.speakImmediate(briefing.spokenSummary);
      }
    }
  }, [briefing]);

  const handleRunRoutine = useCallback(
    (routine: RoutineItem) => {
      void sendCommand(`run ${routine.name}`);
    },
    [sendCommand]
  );

  const handleTakeScreenshot = useCallback(
    async (autoAnalyze = false) => {
      setErrorBanner(null);
      setScreenshotModalOpen(true);
      setCapturingShot(true);
      setCaptureShotNote(null);
      try {
        const result = await captureScreenSmart();
        setCapturedShotDataUrl(result.dataUrl);
        setCapturedShotMeta(result.saved ?? null);
        setScreenPreview(result.dataUrl);
        setAttachedScreenImage(result.dataUrl);
        void refreshProductivityAndFiles();
        if (autoAnalyze) {
          setScreenshotModalOpen(false);
          setActiveTab('console');
          void sendCommand('इस स्क्रीनशॉट में क्या दिख रहा है, उसे संक्षेप में हिंदी में समझाओ।', result.dataUrl);
        }
      } catch (err) {
        setCaptureShotNote(
          err instanceof Error
            ? err.message
            : 'स्क्रीनशॉट कैप्चर नहीं हो सका। आप Ctrl+V से Paste कर सकते हैं या इमेज अपलोड कर सकते हैं।'
        );
      } finally {
        setCapturingShot(false);
      }
    },
    [refreshProductivityAndFiles, sendCommand]
  );

  useEffect(() => {
    takeScreenshotRef.current = handleTakeScreenshot;
  }, [handleTakeScreenshot]);

  const handleUploadDocument = useCallback(
    async (file: File) => {
      setErrorBanner(null);
      setUploadingDocument(true);
      try {
        const contentBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('फ़ाइल पढ़ने में त्रुटि हुई।'));
          reader.readAsDataURL(file);
        });
        const res = await fetch('/api/documents/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, contentBase64 }),
        });
        const body = (await res.json()) as {
          ok?: boolean;
          document?: AttachedDocumentState;
          error?: string;
        };
        if (!res.ok || !body.ok || !body.document) {
          throw new Error(body.error || 'डॉक्यूमेंट प्रोसेस नहीं हो सका।');
        }
        setAttachedDocument(body.document);
        void refreshProductivityAndFiles();
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'फ़ाइल अपलोड करने में समस्या आई।');
      } finally {
        setUploadingDocument(false);
      }
    },
    [refreshProductivityAndFiles]
  );

  const handleCaptureScreenForChat = async () => {
    await handleTakeScreenshot(false);
  };

  const handleCaptureAndAnalyzeScreen = async () => {
    setErrorBanner(null);
    setAnalyzingScreen(true);
    try {
      const frame = await captureSingleScreenFrame();
      setScreenPreview(frame);
      const res = await fetch('/api/vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: frame,
          question:
            'Summarize what is displayed on screen, extract any important text or errors, and highlight actionable buttons or next steps.',
        }),
      });
      const data = (await res.json()) as { analysis?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Vision analysis failed');
      setScreenAnalysis(data.analysis ?? 'No analysis returned.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Screen understanding failed.');
    } finally {
      setAnalyzingScreen(false);
    }
  };

  const handleSaveSettings = async (next: AppSettings) => {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    if (res.ok) {
      const saved = (await res.json()) as AppSettings;
      setSettings(saved);
    }
  };

  const handleToggleReminder = async (id: string, completed: boolean) => {
    await fetch(`/api/reminders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed }),
    });
    void refreshProductivityAndFiles();
  };

  const handleDeleteReminder = async (id: string) => {
    await fetch(`/api/reminders/${id}`, { method: 'DELETE' });
    void refreshProductivityAndFiles();
  };

  const handleAddReminder = async (title: string) => {
    await fetch('/api/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    void refreshProductivityAndFiles();
  };

  const handleToggleTask = async (id: string, nextStatus: TaskItem['status']) => {
    await fetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    void refreshProductivityAndFiles();
  };

  const paletteCommands = useMemo<PaletteCommand[]>(
    () => [
      {
        id: 'act_installed_apps',
        title: 'Open Installed System Apps',
        subtitle: 'Browse and launch applications installed on this computer',
        group: 'Actions',
        onRun: () => setAppsModalOpen(true),
      },
      {
        id: 'act_pc_code_editors',
        title: 'Analyze PC Code Editors',
        subtitle: 'Detect VS Code, Cursor, Windsurf, Sublime, and choose where to open projects',
        group: 'Actions',
        onRun: () =>
          setEditorChooserState({
            open: true,
            mode: 'open_existing',
            projectName: studioProjectName,
            hasHtmlPreview: true,
          }),
      },
      {
        id: 'act_take_screenshot',
        title: 'Take Screenshot',
        subtitle: 'Capture screen, save PNG, copy, or analyze with VSmart AI',
        group: 'Actions',
        onRun: () => void handleTakeScreenshot(false),
      },
      {
        id: 'act_mini_bar',
        title: miniBarOpen ? 'Close Floating Mini Voice Bar' : 'Open Floating Mini Voice Bar',
        subtitle: 'Compact always-on-top voice & quick desktop bar',
        group: 'Actions',
        shortcut: 'Ctrl+Shift+Space',
        onRun: () => setMiniBarMode(!miniBarOpen),
      },
      {
        id: 'act_clipboard_ai',
        title: 'Open Smart Clipboard Assistant',
        subtitle: 'Summarize, translate, explain, or fix copied text and errors',
        group: 'Actions',
        onRun: () => setClipboardModalOpen(true),
      },
      {
        id: 'act_setup_wizard',
        title: 'Launch First-Run Setup Wizard',
        subtitle: 'Configure assistant name, language, voice, and Gmail in 3 steps',
        group: 'Actions',
        onRun: () => setOnboardingOpen(true),
      },
      {
        id: 'act_briefing',
        title: 'Run Morning Briefing',
        subtitle: 'Compile live CPU/RAM telemetry, pending reminders, and open tasks',
        group: 'Actions',
        onRun: () => void sendCommand('morning briefing'),
      },
      {
        id: 'act_speak_briefing',
        title: 'Speak Executive Briefing Aloud',
        subtitle: 'Read current host health and task summary in Indian JARVIS voice',
        group: 'Actions',
        onRun: () => void handleSpeakBriefing(),
      },
      {
        id: 'act_sys_status',
        title: 'Check System Status',
        subtitle: 'Inspect live host RAM, CPU cores, load, and workspace file count',
        group: 'Actions',
        onRun: () => void sendCommand('system status'),
      },
      {
        id: 'act_toggle_voice',
        title: voiceActive ? 'Stop Voice Listening' : 'Start Voice Listening',
        subtitle: 'Toggle continuous microphone VAD capture',
        group: 'Actions',
        shortcut: 'Alt+V',
        onRun: () => void handleToggleVoice(),
      },
      {
        id: 'act_new_session',
        title: 'Start New Conversation Session',
        subtitle: 'Archive current thread and open a clean workspace',
        group: 'Actions',
        onRun: handleNewSession,
      },
      ...VOICE_PRESETS.map((preset) => ({
        id: `preset_${preset.id}`,
        title: `Voice Preset: ${preset.label}`,
        subtitle: preset.description,
        group: 'Voice Presets' as const,
        onRun: () => {
          const nextSettings: AppSettings = {
            ...settingsRef.current,
            voice: applyVoicePreset(settingsRef.current.voice, preset.id),
          };
          void handleSaveSettings(nextSettings);
        },
      })),
      {
        id: 'nav_console',
        title: 'Open Console',
        subtitle: 'Voice monitor, conversation stream, and live briefing HUD',
        group: 'Navigation',
        onRun: () => setActiveTab('console'),
      },
      {
        id: 'nav_studio',
        title: 'Open Code Studio',
        subtitle: 'Edit files, run scripts, and preview coding projects live',
        group: 'Navigation',
        onRun: () => setActiveTab('studio'),
      },
      {
        id: 'nav_automation',
        title: 'Open Automation & Routines',
        subtitle: 'Manage multi-step routines, workspace files, and tool registry',
        group: 'Navigation',
        onRun: () => setActiveTab('automation'),
      },
      {
        id: 'nav_memory',
        title: 'Open Memory Vault',
        subtitle: 'Review and edit persistent user preferences and instructions',
        group: 'Navigation',
        onRun: () => setActiveTab('memory'),
      },
      {
        id: 'nav_gmail',
        title: 'Open Gmail Workspace',
        subtitle: 'Sign in with Google to read, summarize, draft, and send emails',
        group: 'Navigation',
        onRun: () => setActiveTab('gmail'),
      },
      {
        id: 'nav_guide',
        title: 'Open User Guide & Instructions',
        subtitle: 'Step-by-step guide for voice commands, Hologram, Code Studio, and Ollama',
        group: 'Navigation',
        onRun: () => setActiveTab('guide'),
      },
      {
        id: 'nav_settings',
        title: 'Open Assistant Settings',
        subtitle: 'Configure Gemini/Ollama brain, VAD presets, TTS, and system tray',
        group: 'Navigation',
        onRun: () => setActiveTab('settings'),
      },
    ],
    [
      voiceActive,
      sendCommand,
      handleSpeakBriefing,
      handleToggleVoice,
      handleNewSession,
      handleTakeScreenshot,
      miniBarOpen,
      setMiniBarMode,
      studioProjectName,
    ]
  );

  return (
    <div className="h-screen flex flex-col vsmart-cosmic-bg text-slate-100 overflow-hidden">
      <div className="flex-1 flex min-h-0 overflow-hidden">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        assistantName={settings.assistant?.name || 'VSmart'}
        onQuickWebSearch={() => {
          setActiveTab('console');
          void sendCommand('आज की मुख्य ताज़ा खबरें गूगल पर सर्च करके हिंदी में बताओ');
        }}
        onQuickScreenshot={() => void handleTakeScreenshot(false)}
        onQuickClipboard={() => setClipboardModalOpen(true)}
        gmailConnected={Boolean(gmailAccessToken && !needsGmailAuth)}
        gmailUserEmail={gmailUser?.email ?? null}
        userDisplayName={
          gmailUser?.displayName?.trim() ||
          memories.find((m) => m.category === 'profile' && /name/i.test(m.key) && m.value.trim())
            ?.value.trim() ||
          null
        }
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <TopNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          status={status}
          voiceActive={voiceActive}
          privacyMuted={settings.voice.privacyMuted}
          audioRms={audioRms}
          hasLeftSidebar={true}
          miniBarOpen={miniBarOpen}
          onToggleMiniBar={() => setMiniBarMode(!miniBarOpen)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          uiTheme={uiTheme}
          onChangeUiTheme={handleChangeUiTheme}
          onToggleVoice={() => void handleToggleVoice()}
          onToggleMute={() => void handleToggleMicMute()}
          micPermissionState={micPermissionState}
          onAllowMicPermission={() => void handleAllowMicPermission()}
          onBlockMicPermission={() => void handleBlockMicPermission()}
          builtInHologramStyle={builtInHologramStyle}
          onSelectBuiltInHologram={handleSelectBuiltInHologram}
          customGlbList={customGlbList}
          activeCustomGlbId={activeCustomGlbId}
          onSelectCustomGlb={(id) => void handleSelectCustomGlb(id)}
          onUploadCustomGlb={(file) => void handleUploadCustomGlb(file)}
          onDeleteCustomGlb={(id) => void handleDeleteCustomGlb(id)}
          customGlbClipNames={customGlbClipNames}
          activeClipIndex={activeClipIndex}
          onSelectClipIndex={setActiveClipIndex}
          calmMode={calmMode}
          onToggleCalmMode={handleToggleCalmMode}
        />

        {errorBanner && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-6 py-2.5 bg-rose-950/50 border-b border-rose-500/40 text-xs text-rose-200 shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="truncate">{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Dismiss alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === 'console' && (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          <ConversationStream
            messages={messages}
            settings={settings}
            briefing={briefing}
            status={status}
            voiceActive={voiceActive}
            privacyMuted={settings.voice.privacyMuted}
            audioRms={audioRms}
            interimTranscript={interimTranscript}
            isSpeaking={isSpeaking}
            isStreaming={isStreaming}
            showSidebar={showSidebar}
            attachedScreenImage={attachedScreenImage}
            attachedDocument={attachedDocument}
            uploadingDocument={uploadingDocument}
            builtInHologramStyle={builtInHologramStyle}
            activeCustomGlb={activeCustomGlb}
            activeClipIndex={activeClipIndex}
            onClipNamesChange={setCustomGlbClipNames}
            onDropGlbFile={(file) => void handleUploadCustomGlb(file)}
            uiTheme={uiTheme}
            calmMode={calmMode}
            onSaveSettings={handleSaveSettings}
            onSelectTab={setActiveTab}
            onOpenCommandPalette={() => setPaletteOpen(true)}
            onOpenApps={() => setAppsModalOpen(true)}
            onOpenEditorChooser={() =>
              setEditorChooserState({
                open: true,
                mode: 'open_existing',
                projectName: studioProjectName,
                hasHtmlPreview: true,
              })
            }
            onToggleVoice={() => void handleToggleVoice()}
            onToggleMute={() => void handleToggleMicMute()}
            micPermissionState={micPermissionState}
            onAllowMicPermission={() => void handleAllowMicPermission()}
            onBlockMicPermission={() => void handleBlockMicPermission()}
            onToggleSidebar={() => setShowSidebar((prev) => !prev)}
            onNewSession={handleNewSession}
            onClearChat={() => void handleClearChat()}
            onCaptureScreen={() => void handleCaptureScreenForChat()}
            onClearScreenImage={() => setAttachedScreenImage(null)}
            onUploadDocument={(file) => void handleUploadDocument(file)}
            onClearDocument={() => setAttachedDocument(null)}
            onSendMessage={(txt) => void sendCommand(txt)}
            onResolveConfirmation={(id, conf, approved) =>
              void handleResolveConfirmation(id, conf, approved)
            }
            onSpeakMessage={(txt) => {
              voiceRef.current?.setLastAssistantReply(txt);
              ttsRef.current?.speakImmediate(txt);
            }}
            onOpenProjectInStudio={(projName) => {
              setStudioProjectName(projName);
              setStudioRefreshTick((n) => n + 1);
              setActiveTab('studio');
            }}
            onOpenProjectInBrowser={(projName, previewUrl) => {
              const target = previewUrl || `/api/projects/${encodeURIComponent(projName)}/preview`;
              void openUrlSmart(target);
            }}
            onOpenProjectInEditorChooser={(projName, hasHtml) => {
              setEditorChooserState({
                open: true,
                mode: 'open_existing',
                projectName: projName,
                hasHtmlPreview: Boolean(hasHtml),
              });
            }}
            preferredEditorName={preferredEditorName}
            preferredBrowserName={preferredBrowserName}
            activeManagedServers={activeManagedServers}
            onStopManagedServer={(target) => void handleStopManagedServer(target)}
            onOpenUrl={(url) => void openUrlSmart(url)}
            onSelectAppChoice={(cat, opt) => void handleSelectAppChoice(cat, opt)}
            onCancelStreaming={handleInterrupt}
          />

          {showSidebar && (
            <ContextSidebar
              briefing={briefing}
              routines={routines}
              sessions={sessions}
              activeSessionId={activeSessionId}
              toolHistory={toolHistory}
              reminders={reminders}
              tasks={tasks}
              workspaceFiles={workspaceFiles}
              screenPreview={screenPreview}
              screenAnalysis={screenAnalysis}
              analyzingScreen={analyzingScreen}
              onRefreshBriefing={() => void refreshBriefingAndRoutines()}
              onSpeakBriefing={() => void handleSpeakBriefing()}
              onRunRoutine={handleRunRoutine}
              onSelectSession={handleSelectSession}
              onDeleteSession={(id) => void handleDeleteSession(id)}
              onCaptureAndAnalyzeScreen={() => void handleCaptureAndAnalyzeScreen()}
              onToggleReminder={(id, completed) => void handleToggleReminder(id, completed)}
              onDeleteReminder={(id) => void handleDeleteReminder(id)}
              onAddReminder={(title) => void handleAddReminder(title)}
              onToggleTask={(id, next) => void handleToggleTask(id, next)}
              onAskAboutFile={(filePath) =>
                void sendCommand(`${filePath} को पढ़कर हिंदी में छोटा सारांश बताओ।`)
              }
            />
          )}
        </div>
      )}

      <Suspense fallback={<div className="flex-1 flex items-center justify-center text-xs text-slate-400">Loading view...</div>}>
        {activeTab === 'studio' && (
          <CodeStudioView
            initialProjectName={studioProjectName}
            refreshTick={studioRefreshTick}
            isAiStreaming={isStreaming}
            voiceActive={voiceActive}
            privacyMuted={settings.voice.privacyMuted}
            status={status}
            interimTranscript={interimTranscript}
            latestAssistantReply={
              [...messages].reverse().find((m) => m.role === 'assistant')?.content ?? ''
            }
            onToggleVoice={() => void handleToggleVoice()}
            onCancelStreaming={handleInterrupt}
            onProjectSelected={(name) => setStudioProjectName(name)}
            onOpenInBrowser={(projName) => {
              void openUrlSmart(`/api/projects/${encodeURIComponent(projName)}/preview`);
            }}
            onOpenInEditorChooser={(projName, hasHtml) => {
              setEditorChooserState({
                open: true,
                mode: 'open_existing',
                projectName: projName,
                hasHtmlPreview: hasHtml,
              });
            }}
            onAskAiToBuild={(prompt) => {
              void sendCommand(prompt, undefined, { bypassEditorChooser: true });
            }}
          />
        )}

        {activeTab === 'gmail' && (
          <GmailView
            user={gmailUser}
            accessToken={gmailAccessToken}
            needsAuth={needsGmailAuth}
            isSigningIn={gmailSigningIn}
            authError={gmailAuthError}
            isAiStreaming={isStreaming}
            onSignIn={handleGmailSignIn}
            onSignOut={handleGmailSignOut}
            onTokenExpired={handleGmailTokenExpired}
            onAskAiWithEmailContext={(prompt) => {
              setActiveTab('console');
              void sendCommand(prompt);
            }}
          />
        )}

        {activeTab === 'automation' && (
          <AutomationView
            routines={routines}
            onRefreshRoutines={() => void refreshBriefingAndRoutines()}
            onRunRoutine={handleRunRoutine}
            onSendCommand={(cmd) => void sendCommand(cmd)}
          />
        )}

        {activeTab === 'memory' && (
          <MemoryView memories={memories} onRefresh={refreshProductivityAndFiles} />
        )}

        {activeTab === 'guide' && (
          <UserGuideView
            assistantName={settings.assistant?.name || 'VSmart'}
            onSelectTab={setActiveTab}
            onTryCommand={(cmd) => {
              setActiveTab('console');
              void sendCommand(cmd);
            }}
            onToggleVoice={() => void handleToggleVoice()}
            onOpenOnboarding={() => setOnboardingOpen(true)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onSaveSettings={handleSaveSettings}
            licenseStatus={licenseStatus}
            onRefreshLicenseStatus={() => refreshLicenseStatus(true)}
            onOpenLicensePreview={() => setPreviewLicenseGate(true)}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            uiTheme={uiTheme}
            onChangeUiTheme={handleChangeUiTheme}
            onTestTTS={(ttsOverride) => {
              const assistantLabel = settings.assistant?.name || 'जार्विस';
              const voiceId = ttsOverride.voiceName || 'KoreExpressive';
              const isMale = ['Charon', 'Puck', 'Fenrir'].includes(voiceId);
              const previewText =
                voiceId === 'KoreExpressive'
                  ? `हाहा, नमस्ते! मैं आपकी ${assistantLabel} हूँ। अब मैं आपकी बातें और फीलिंग्स दोनों अच्छे से समझ सकती हूँ—बताइए, आज क्या बात करें?`
                  : isMale
                    ? `नमस्ते बॉस! मैं आपका ${assistantLabel} तैयार हूँ। बोलिए, आज आपका कौन सा काम पूरा करूँ?`
                    : `नमस्ते! मैं आपकी ${assistantLabel} तैयार हूँ। बताइए, आज आपका कौन सा काम पूरा करूँ?`;
              ttsRef.current?.speakWithOverride(previewText, ttsOverride);
            }}
          />
        )}
      </Suspense>

      {licenseStatus &&
        ((licenseStatus.licenseRequired && !licenseStatus.activated) || previewLicenseGate) && (
          <LicenseGateModal
            status={licenseStatus}
            isPreviewMode={previewLicenseGate && !(licenseStatus.licenseRequired && !licenseStatus.activated)}
            onActivated={(next) => {
              setLicenseStatus(next);
              setPreviewLicenseGate(false);
            }}
            onClosePreview={() => setPreviewLicenseGate(false)}
          />
        )}

      <Suspense fallback={null}>
        {paletteOpen && (
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            routines={routines}
            onRunRoutine={handleRunRoutine}
            extraCommands={paletteCommands}
          />
        )}

        {appsModalOpen && (
          <SystemAppsModal
            open={appsModalOpen}
            onClose={() => setAppsModalOpen(false)}
            pinnedAppIds={pinnedAppIds}
            customIcons={customAppIcons}
            onTogglePinApp={handleTogglePinApp}
            onOpenIconPicker={(appItem) => setIconPickerApp(appItem)}
          />
        )}

        {iconPickerApp && (
          <AppIconPickerModal
            app={iconPickerApp}
            currentEntry={customAppIcons[iconPickerApp.id] ?? null}
            onSave={handleSaveCustomAppIcon}
            onReset={handleResetCustomAppIcon}
            onClose={() => setIconPickerApp(null)}
          />
        )}

        {editorChooserState.open && (
          <EditorChooserModal
            open={editorChooserState.open}
            mode={editorChooserState.mode}
            promptText={editorChooserState.promptText}
            projectName={editorChooserState.projectName ?? studioProjectName}
            defaultOpenInBrowser={Boolean(editorChooserState.defaultOpenInBrowser)}
            hasHtmlPreview={editorChooserState.hasHtmlPreview ?? true}
            onClose={() => setEditorChooserState((prev) => ({ ...prev, open: false }))}
            onConfirmBuild={(choice) => {
              const promptToRun = editorChooserState.promptText?.trim();
              setEditorChooserState((prev) => ({ ...prev, open: false }));
              if (!promptToRun) return;
              // Persist user's explicit editor choice so VSmart doesn't ask repeatedly
              window.localStorage.setItem('vsmart_preferred_editor_id', choice.editorId);
              window.localStorage.setItem('vsmart_preferred_editor_name', choice.editorName);
              void fetch(`/api/agent/context/${encodeURIComponent(activeSessionId)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  preferredEditorId: choice.editorId,
                  preferredEditorName: choice.editorName,
                  preferredBrowserMode: choice.openInBrowser,
                }),
              }).catch(() => {});
              pendingBuildTargetRef.current = choice;
              void sendCommand(promptToRun, undefined, {
                bypassEditorChooser: true,
                wantsBrowser: choice.openInBrowser,
              });
            }}
            onOpenExistingInStudio={(projName) => {
              setStudioProjectName(projName);
              setStudioRefreshTick((n) => n + 1);
              setActiveTab('studio');
            }}
            onOpenExistingInBrowser={(projName) => {
              void openUrlSmart(`/api/projects/${encodeURIComponent(projName)}/preview`);
            }}
          />
        )}

        {screenshotModalOpen && (
          <ScreenshotModal
            open={screenshotModalOpen}
            imageDataUrl={capturedShotDataUrl}
            savedMeta={capturedShotMeta}
            capturing={capturingShot}
            captureNote={captureShotNote}
            onClose={() => setScreenshotModalOpen(false)}
            onRetake={() => void handleTakeScreenshot(false)}
            onImageProvided={(dataUrl, saved) => {
              setCapturedShotDataUrl(dataUrl);
              setCapturedShotMeta(saved);
              setCaptureShotNote(null);
              setScreenPreview(dataUrl);
              setAttachedScreenImage(dataUrl);
              void refreshProductivityAndFiles();
            }}
            onAttachToChat={(dataUrl) => {
              setAttachedScreenImage(dataUrl);
              setScreenPreview(dataUrl);
              setActiveTab('console');
            }}
            onAnalyzeWithAi={(dataUrl) => {
              setScreenPreview(dataUrl);
              setActiveTab('console');
              void sendCommand('इस स्क्रीनशॉट में क्या दिख रहा है, उसे संक्षेप में हिंदी में समझाओ।', dataUrl);
            }}
          />
        )}
      </Suspense>

      <FloatingMiniBar
        open={miniBarOpen}
        assistantName={settings.assistant?.name || 'VSmart'}
        status={status}
        voiceActive={voiceActive}
        privacyMuted={settings.voice.privacyMuted}
        isStreaming={isStreaming}
        interimTranscript={interimTranscript}
        latestReply={[...messages].reverse().find((m) => m.role === 'assistant')?.content ?? ''}
        onToggleVoice={() => void handleToggleVoice()}
        onSendCommand={(txt) => void sendCommand(txt)}
        onCancelStreaming={handleInterrupt}
        onOpenApps={() => {
          setMiniBarMode(false);
          setAppsModalOpen(true);
        }}
        onTakeScreenshot={() => {
          setMiniBarMode(false);
          void handleTakeScreenshot(false);
        }}
        onOpenClipboard={() => {
          setMiniBarMode(false);
          setClipboardModalOpen(true);
        }}
        onExpandFull={() => setMiniBarMode(false)}
        onClose={() => setMiniBarMode(false)}
      />

      <Suspense fallback={null}>
        {clipboardModalOpen && (
          <ClipboardAssistantModal
            open={clipboardModalOpen}
            onClose={() => setClipboardModalOpen(false)}
            onRunPrompt={(prompt) => {
              setActiveTab('console');
              void sendCommand(prompt);
            }}
          />
        )}

        {onboardingOpen && (
          <OnboardingWizardModal
            open={onboardingOpen}
            settings={settings}
            licenseStatus={licenseStatus}
            gmailConnected={Boolean(gmailAccessToken && !needsGmailAuth)}
            gmailUserEmail={gmailUser?.email ?? null}
            gmailSigningIn={gmailSigningIn}
            onSaveSettings={handleSaveSettings}
            onTestVoice={(voiceName) => {
              const assistantLabel = settings.assistant?.name || 'VSmart';
              ttsRef.current?.speakWithOverride(
                `नमस्ते! मैं ${assistantLabel} हूँ—आपकी आवाज़ और भाषा सेटअप तैयार है।`,
                { ...settings.tts, voiceName }
              );
            }}
            onSignInGmail={() => void handleGmailSignIn()}
            onComplete={() => {
              window.localStorage.setItem('vsmart_onboarding_completed', '1');
              setOnboardingOpen(false);
            }}
            onClose={() => {
              window.localStorage.setItem('vsmart_onboarding_completed', '1');
              setOnboardingOpen(false);
            }}
          />
        )}
      </Suspense>
      </div>
      </div>

      {/* Full-Width Neon Glossy Bottom App Taskbar */}
      <AppTaskbar
        pinnedApps={pinnedApps}
        customIcons={customAppIcons}
        activeAppId={activeTaskbarAppId}
        isAppsModalOpen={appsModalOpen}
        launchingAppId={taskbarLaunchingId}
        statusToast={taskbarToast}
        onOpenApps={() => setAppsModalOpen(true)}
        onLaunchApp={(appItem) => void handleLaunchPinnedApp(appItem)}
        onUnpinApp={handleUnpinApp}
        onOpenIconPicker={(appItem) => setIconPickerApp(appItem)}
        onDismissToast={() => setTaskbarToast(null)}
      />
    </div>
  );
}
