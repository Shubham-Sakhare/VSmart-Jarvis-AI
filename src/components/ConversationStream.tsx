import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AppWindow,
  Brain,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  PanelRight,
  Paperclip,
  RotateCcw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  User,
  Volume2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  AppChoiceOption,
  AppSettings,
  AssistantPersonaId,
  AssistantStatus,
  ChatMessage,
  LanguageMode,
  PendingConfirmation,
  SystemBriefing,
  TaskPlan,
} from '../../shared/types.ts';
import { HologramAvatar, type BuiltInHologramStyle } from './HologramAvatar.tsx';
import { HoloWaveform } from './HoloWaveform.tsx';
import { PanelErrorBoundary } from './PanelErrorBoundary.tsx';
import type { StoredCustomGlbRecord } from '../services/glbStorageService.ts';
import type { VsmartUiTheme } from '../services/uiTheme.ts';
import {
  LiveActionMonitor,
  deriveLiveActionEvents,
  type ActiveManagedServerSummary,
} from './LiveActionMonitor.tsx';
import { LiveExecutionStage } from './LiveExecutionStage.tsx';
import { STUDIO_VOICE_OPTIONS } from '../services/ttsEngine.ts';
import type { ActiveTab } from './TopNav.tsx';

export interface AttachedDocumentState {
  filename: string;
  relPath: string;
  sizeBytes: number;
  charCount: number;
  text: string;
}

interface ConversationStreamProps {
  messages: ChatMessage[];
  settings: AppSettings;
  briefing?: SystemBriefing | null;
  status: AssistantStatus;
  voiceActive: boolean;
  privacyMuted: boolean;
  audioRms: number;
  interimTranscript: string;
  isSpeaking: boolean;
  isStreaming: boolean;
  showSidebar: boolean;
  attachedScreenImage: string | null;
  attachedDocument?: AttachedDocumentState | null;
  uploadingDocument?: boolean;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenCommandPalette: () => void;
  onOpenApps?: () => void;
  onOpenEditorChooser?: () => void;
  onToggleVoice: () => void;
  onToggleMute?: () => void;
  micPermissionState?: 'prompt' | 'granted' | 'denied' | 'unsupported';
  onAllowMicPermission?: () => void;
  onBlockMicPermission?: () => void;
  onToggleSidebar: () => void;
  onNewSession: () => void;
  onClearChat?: () => void;
  onCaptureScreen: () => void;
  onClearScreenImage: () => void;
  onUploadDocument?: (file: File) => void;
  onClearDocument?: () => void;
  onSendMessage: (text: string) => void;
  onResolveConfirmation: (messageId: string, confirmation: PendingConfirmation, approved: boolean) => void;
  onSpeakMessage: (text: string) => void;
  onOpenProjectInStudio?: (projectName: string) => void;
  onOpenProjectInBrowser?: (projectName: string, previewUrl?: string) => void;
  onOpenProjectInEditorChooser?: (projectName: string, hasHtmlPreview?: boolean) => void;
  preferredEditorName?: string;
  preferredBrowserName?: string;
  activeManagedServers?: ActiveManagedServerSummary[];
  onStopManagedServer?: (target: string | number) => void;
  onOpenUrl?: (url: string) => void;
  onSelectAppChoice?: (category: string, option: AppChoiceOption) => void;
  onCancelStreaming: () => void;
  builtInHologramStyle?: BuiltInHologramStyle;
  activeCustomGlb?: StoredCustomGlbRecord | null;
  activeClipIndex?: number;
  onClipNamesChange?: (names: string[]) => void;
  onDropGlbFile?: (file: File) => void;
  uiTheme?: VsmartUiTheme;
  calmMode?: boolean;
}

const PERSONA_OPTIONS: Array<{
  id: AssistantPersonaId;
  title: string;
}> = [
  { id: 'executive_assistant', title: 'VSmart Assistant' },
  { id: 'corporate_analyst', title: 'Corporate Analyst' },
  { id: 'project_manager', title: 'Project Manager' },
  { id: 'hr_advisor', title: 'HR Advisor' },
  { id: 'developer_copilot', title: 'Developer Copilot' },
];

const LANGUAGE_OPTIONS: Array<{ value: LanguageMode; label: string }> = [
  { value: 'hi-IN', label: 'हिंदी (India)' },
  { value: 'hinglish', label: 'Hinglish' },
  { value: 'en-IN', label: 'English (India)' },
  { value: 'mr-IN', label: 'मराठी (India)' },
  { value: 'auto', label: 'Auto Multilingual' },
];

const EXAMPLE_COMMANDS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Open YouTube and play GTA 6',
    prompt: 'यूट्यूब पर GTA 6 चलाओ',
  },
  {
    label: 'Summarize this document',
    prompt: 'Downloads/quarterly_engineering_report.md को पढ़कर हिंदी में मुख्य सारांश बताओ',
  },
  {
    label: 'Create a website idea',
    prompt: 'मुझे एक मॉडर्न वेबसाइट का शानदार आइडिया और 3 स्टेप प्लान हिंदी में बताओ',
  },
];

const HINDI_CONFIRM_TOOL_LABEL: Record<string, string> = {
  delete_file: 'फाइल/फोल्डर हटाना',
  delete_project: 'प्रोजेक्ट हमेशा के लिए हटाना',
  organize_files: 'फाइलें व्यवस्थित करना',
  run_approved_dev_command: 'डेवलपर कमांड चलाना',
  run_system_command: 'CMD / सिस्टम कमांड चलाना',
  start_local_server: 'लोकल सर्वर शुरू करना (CMD)',
  stop_local_server: 'लोकल सर्वर बंद करना',
};

function formatPlatformLabel(platform?: string, arch?: string): string {
  if (!platform) return 'Desktop OS';
  const lower = platform.toLowerCase();
  const base =
    lower.includes('win')
      ? 'Windows'
      : lower.includes('darwin') || lower.includes('mac')
        ? 'macOS'
        : lower.includes('linux')
          ? 'Linux'
          : platform;
  return arch ? `${base} (${arch})` : base;
}

function formatCpuLabel(cpuModel?: string, cpuCores?: number): string {
  if (!cpuModel) {
    return cpuCores ? `${cpuCores}-Core CPU` : 'Detecting...';
  }
  const compact = cpuModel
    .replace(/\(R\)|\(TM\)|CPU|Processor|with Radeon Graphics|@.*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (compact.length <= 22) return compact;
  return compact.slice(0, 22).trim();
}

export function ConversationStream({
  messages,
  settings,
  briefing = null,
  status,
  voiceActive,
  privacyMuted,
  audioRms,
  interimTranscript,
  isSpeaking,
  isStreaming,
  showSidebar,
  attachedScreenImage,
  attachedDocument = null,
  uploadingDocument = false,
  onSaveSettings,
  onSelectTab,
  onOpenCommandPalette,
  onToggleVoice,
  onToggleMute,
  onToggleSidebar,
  onNewSession,
  onClearChat,
  onCaptureScreen,
  onClearScreenImage,
  onUploadDocument,
  onClearDocument,
  onSendMessage,
  onResolveConfirmation,
  onSpeakMessage,
  onOpenProjectInStudio,
  onOpenProjectInBrowser,
  onOpenProjectInEditorChooser,
  preferredEditorName,
  preferredBrowserName,
  activeManagedServers = [],
  onStopManagedServer,
  onOpenUrl,
  onSelectAppChoice,
  onCancelStreaming,
  builtInHologramStyle = 'neon_orb',
  activeCustomGlb = null,
  activeClipIndex = 0,
  onClipNamesChange,
  onDropGlbFile,
  uiTheme = 'cyber_cyan',
  calmMode = false,
}: ConversationStreamProps) {
  const [draft, setDraft] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<'hud' | 'chat' | 'live'>(() =>
    messages.length > 0 ? 'chat' : 'hud'
  );
  const [showPersonalize, setShowPersonalize] = useState(false);
  const [nameInput, setNameInput] = useState(settings.assistant?.name || 'JARVIS');
  const [roleInput, setRoleInput] = useState<AssistantPersonaId>(
    settings.assistant?.persona || 'executive_assistant'
  );
  const [langInput, setLangInput] = useState<LanguageMode>(settings.voice.language);
  const [voiceInput, setVoiceInput] = useState<string>(settings.tts.voiceName || 'KoreExpressive');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const skipAutoHudRef = useRef(false);
  const chatListRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const prevMsgCountRef = useRef(messages.length);
  const liveEvents = useMemo(() => deriveLiveActionEvents(messages), [messages]);
  const [liveStageOpen, setLiveStageOpen] = useState(false);
  const [liveStageExpanded, setLiveStageExpanded] = useState(false);
  const hasWaitingLiveAction = useMemo(
    () => liveEvents.some((ev) => ev.status === 'waiting_permission'),
    [liveEvents]
  );

  // Sync personalization dock when settings load from server
  useEffect(() => {
    setNameInput(settings.assistant?.name || 'JARVIS');
    setRoleInput(settings.assistant?.persona || 'executive_assistant');
    setLangInput(settings.voice.language);
    setVoiceInput(settings.tts.voiceName || 'KoreExpressive');
  }, [
    settings.assistant?.name,
    settings.assistant?.persona,
    settings.voice.language,
    settings.tts.voiceName,
  ]);

  // Keep UI calm: switch smoothly to Chat when messages arrive, never jump into overlays automatically
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      setRightPanelTab('chat');
      setConfirmClearChat(false);
    } else if (messages.length === 0) {
      setConfirmClearChat(false);
      if (skipAutoHudRef.current) {
        skipAutoHudRef.current = false;
      } else {
        setRightPanelTab('hud');
      }
      setLiveStageOpen(false);
      setLiveStageExpanded(false);
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  useEffect(() => {
    if (rightPanelTab === 'chat' && chatListRef.current) {
      chatListRef.current.scrollTo({
        top: chatListRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, rightPanelTab]);

  const assistantName = settings.assistant?.name?.trim() || 'JARVIS';
  const displayAssistantTitle =
    assistantName.toLowerCase().includes('vsmart') ? assistantName : `VSmart ${assistantName}`;
  const activeTone = settings.assistant?.tone ?? 'friendly';

  const latestAssistantReply = useMemo(() => {
    const rev = [...messages].reverse().find((m) => m.role === 'assistant' && m.content);
    return rev?.content ?? null;
  }, [messages]);

  const latestActiveTool = useMemo(() => {
    const rev = [...messages].reverse().find((m) => m.role === 'assistant' && m.toolCalls?.length);
    const running = rev?.toolCalls?.find((tc) => tc.status === 'running');
    return running?.summary ?? null;
  }, [messages]);

  const latestTaskPlan = useMemo(() => {
    const rev = [...messages].reverse().find((m) => m.role === 'assistant' && m.plan);
    return rev?.plan ?? null;
  }, [messages]);

  const isListening =
    voiceActive && !privacyMuted && (status === 'listening' || status === 'wake_armed');
  const isThinking = status === 'thinking' || status === 'executing' || status === 'transcribing';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStreaming) return;
    const textToSend =
      draft.trim() ||
      (attachedDocument
        ? `इस डॉक्यूमेंट (${attachedDocument.filename}) का मुख्य सारांश हिंदी में बताओ।`
        : '');
    if (!textToSend) return;
    setRightPanelTab('chat');
    onSendMessage(textToSend);
    setDraft('');
  };

  const triggerPrompt = (prompt: string) => {
    setRightPanelTab('chat');
    onSendMessage(prompt);
  };

  const handleCopy = (id: string, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1600);
    });
  };

  const handleSavePersonalization = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await onSaveSettings({
        ...settings,
        voice: { ...settings.voice, language: langInput },
        tts: { ...settings.tts, voiceName: voiceInput },
        assistant: {
          name: nameInput.trim() || 'JARVIS',
          persona: roleInput,
          tone: activeTone,
        },
      });
      setSavedFeedback(true);
      window.setTimeout(() => setSavedFeedback(false), 1800);
    } finally {
      setSavingProfile(false);
    }
  };

  // Speech bubble headline + subline (reacts live to voice/AI!)
  const speechHeadline = interimTranscript
    ? `“${interimTranscript}”`
    : latestActiveTool
      ? latestActiveTool
      : isThinking
        ? 'Processing your request...'
        : `Hello! I am ${displayAssistantTitle}`;

  const isApiKeyIssue = Boolean(
    latestAssistantReply &&
      /(api[_\s-]?key|gemini_api_key|invalid.*key|unauthenticated|"code"\s*:\s*40[013])/i.test(
        latestAssistantReply
      )
  );

  const cleanReplyPreview = latestAssistantReply
    ? isApiKeyIssue || /^\s*Error:\s*\{/i.test(latestAssistantReply)
      ? 'Check your Gemini API key or model settings to continue.'
      : latestAssistantReply.slice(0, 125) + (latestAssistantReply.length > 125 ? '…' : '')
    : null;

  const speechSubline = interimTranscript
    ? 'Listening live...'
    : cleanReplyPreview || 'Your smart AI assistant is ready to help.';

  // Live execution telemetry driven by actual TaskPlan events (no fake/hardcoded progress %)
  const planTotal = latestTaskPlan?.totalCount ?? latestTaskPlan?.steps.length ?? 0;
  const planDone =
    latestTaskPlan?.completedCount ??
    latestTaskPlan?.steps.filter((s) => s.status === 'verified').length ??
    0;
  const planErrors =
    latestTaskPlan?.errorCount ??
    latestTaskPlan?.steps.filter((s) => s.status === 'failed').length ??
    0;
  const planRunningStep = latestTaskPlan?.steps.find((s) => s.status === 'running');

  const stage1Done =
    latestTaskPlan
      ? latestTaskPlan.steps.some((s) => (s.phase === 'understand' || s.phase === 'inspect') && s.status === 'verified')
      : status === 'thinking' || status === 'executing' || status === 'speaking' || Boolean(latestAssistantReply);
  const stage2Done =
    latestTaskPlan
      ? latestTaskPlan.steps.some((s) => s.phase === 'execute' && s.status === 'verified')
      : status === 'speaking' || (status === 'standby' && Boolean(latestAssistantReply));
  const stage3Done =
    latestTaskPlan
      ? latestTaskPlan.status === 'completed'
      : status === 'speaking' || (status === 'standby' && Boolean(latestAssistantReply));

  const thinkingProgressPct = latestTaskPlan && planTotal > 0
    ? (typeof latestTaskPlan.progressPercent === 'number'
        ? latestTaskPlan.progressPercent
        : Math.round((planDone / planTotal) * 100))
    : status === 'speaking'
      ? 100
      : status === 'standby' && latestAssistantReply
        ? 100
        : 0;

  const telemetry = briefing?.telemetry;
  const osText = formatPlatformLabel(telemetry?.platform, telemetry?.arch);
  const cpuText = formatCpuLabel(telemetry?.cpuModel, telemetry?.cpuCores);
  const ramText = telemetry ? `${telemetry.totalRamGb} GB` : 'Checking...';
  const healthExcellent = !telemetry || telemetry.ramUsedPercent < 85;

  const hour = new Date().getHours();
  const timeSlot: 'morning' | 'afternoon' | 'evening' =
    hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const timeSlotLabel =
    timeSlot === 'morning' ? 'Morning' : timeSlot === 'afternoon' ? 'Afternoon' : 'Evening';
  const activeLang = settings.voice.language;

  const justSayPrompts = useMemo(() => {
    const third =
      timeSlot === 'morning'
        ? {
            en: { label: '“Today’s top news”', prompt: 'Give me today’s top news headlines briefly' },
            hi: { label: '“आज की ताज़ा खबरें”', prompt: 'आज की मुख्य ताज़ा खबरें संक्षेप में हिंदी में बताओ' },
            mr: { label: '“आजच्या ताज्या बातम्या”', prompt: 'आजच्या महत्त्वाच्या बातम्या मराठीत थोडक्यात सांगा' },
            hinglish: { label: '“Aaj ki top news”', prompt: 'Aaj ki main news headlines short mein batao' },
          }
        : timeSlot === 'afternoon'
          ? {
              en: { label: '“Create a Website”', prompt: 'Create a modern landing page website for me' },
              hi: { label: '“नई वेबसाइट बनाओ”', prompt: 'मेरे लिए एक मॉडर्न वेबसाइट बनाओ' },
              mr: { label: '“नवीन वेबसाइट बनवा”', prompt: 'माझ्यासाठी एक आधुनिक वेबसाइट बनवा' },
              hinglish: { label: '“Create a Website”', prompt: 'Mere liye ek modern website banao' },
            }
          : {
              en: { label: '“Tell me a story”', prompt: 'Tell me a short, inspiring story' },
              hi: { label: '“एक कहानी सुनाओ”', prompt: 'मुझे एक छोटी और दिलचस्प मोटिवेशनल कहानी हिंदी में सुनाओ' },
              mr: { label: '“एक छान गोष्ट सांग”', prompt: 'मला एक छोटी प्रेरणादायी गोष्ट मराठीत सांग' },
              hinglish: { label: '“Ek short story sunao”', prompt: 'Mujhe ek chhoti interesting motivational story sunao' },
            };

    const langKey: 'en' | 'hi' | 'mr' | 'hinglish' =
      activeLang === 'en-IN'
        ? 'en'
        : activeLang === 'hi-IN'
          ? 'hi'
          : activeLang === 'mr-IN'
            ? 'mr'
            : 'hinglish';

    const openYt = {
      en: { label: '“Open YouTube”', prompt: 'Open YouTube' },
      hi: { label: '“यूट्यूब खोलो”', prompt: 'यूट्यूब खोलो' },
      mr: { label: '“यूट्यूब उघडा”', prompt: 'यूट्यूब उघडा' },
      hinglish: { label: '“Open YouTube”', prompt: 'YouTube kholo' },
    }[langKey];

    const planOrBuild =
      timeSlot === 'afternoon'
        ? {
            en: { label: '“Plan my tasks”', prompt: 'Help me organize my priority tasks for today' },
            hi: { label: '“मेरे काम प्लान करो”', prompt: 'आज के ज़रूरी कामों की प्राथमिकता तय करने में मदद करो' },
            mr: { label: '“माझी कामे प्लान कर”', prompt: 'आजच्या महत्त्वाच्या कामांचे नियोजन करण्यात मदत कर' },
            hinglish: { label: '“Plan my tasks”', prompt: 'Aaj ke important tasks prioritize karne mein help karo' },
          }[langKey]
        : {
            en: { label: '“Create a Website”', prompt: 'Create a modern landing page website for me' },
            hi: { label: '“वेबसाइट बनाओ”', prompt: 'मेरे लिए एक मॉडर्न वेबसाइट बनाओ' },
            mr: { label: '“वेबसाइट बनवा”', prompt: 'माझ्यासाठी एक आधुनिक वेबसाइट बनवा' },
            hinglish: { label: '“Create a Website”', prompt: 'Mere liye ek modern website banao' },
          }[langKey];

    return [
      {
        ...openYt,
        Icon: Globe,
        podClass: 'bg-rose-500/18 border-rose-400/35 text-rose-300',
      },
      {
        ...planOrBuild,
        Icon: Code2,
        podClass: 'bg-sky-500/18 border-sky-400/35 text-sky-300',
      },
      {
        ...third[langKey],
        Icon: Sparkles,
        podClass: 'bg-violet-500/18 border-violet-400/35 text-violet-300',
      },
    ];
  }, [activeLang, timeSlot]);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Subtle Theme-Matched Volumetric Backlight behind 3D Neon Orb */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_48%_52%_at_50%_30%,var(--vsmart-glow-a),var(--vsmart-glow-b)_42%,var(--vsmart-glow-c)_64%,transparent_78%)]"
      />

      <div className="relative z-10 flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-3 sm:px-4 py-2 flex flex-col gap-2">
        {/* MAIN 3-COLUMN HOLOGRAPHIC COMMAND DECK (Stacks cleanly on mobile, balanced 3-col on lg+ desktop) */}
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[252px_minmax(0,1fr)_316px] xl:grid-cols-[268px_minmax(0,1fr)_336px] 2xl:grid-cols-[284px_minmax(0,1fr)_360px] gap-2.5 xl:gap-3 items-stretch overflow-y-auto lg:overflow-hidden pb-1 lg:pb-0">
          {/* LEFT COLUMN: Voice Greeting + Waveform | Twin Mobile Cards | Live Neural Status */}
          <aside className="relative flex flex-col justify-start lg:justify-between gap-2.5 min-w-0 shrink-0 lg:shrink lg:min-h-0 lg:h-full order-2 lg:order-1">
            {/* Subtle connecting vertical energy spine */}
            <div
              aria-hidden="true"
              className="pointer-events-none hidden lg:block absolute left-1/2 -translate-x-1/2 top-24 bottom-24 w-px bg-gradient-to-b from-[var(--vsmart-accent)]/30 via-[var(--vsmart-line)]/60 to-[var(--vsmart-accent-3)]/30"
            />
            {/* Card 1: Voice Greeting & Live Horizontal Waveform */}
            <div className="holo-chamfer-wrap relative z-10 shrink-0">
              <section className="holo-chamfer-panel px-3.5 py-2.5 sm:py-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      aria-hidden="true"
                      className={`relative w-9.5 h-9.5 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                        privacyMuted
                          ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                          : isListening || isSpeaking
                            ? 'holo-gloss-btn vsmart-btn-primary text-white shadow-[0_0_20px_-3px_var(--vsmart-shadow-a)]'
                            : 'bg-gradient-to-br from-[var(--vsmart-accent)]/28 via-[var(--vsmart-accent-2)]/18 to-[var(--vsmart-accent-3)]/22 border-[var(--vsmart-accent)]/65 text-[var(--vsmart-accent)] shadow-[0_0_16px_-6px_var(--vsmart-shadow-a)]'
                      }`}
                    >
                      <span
                        className={`pointer-events-none absolute -inset-[3px] rounded-full border transition-opacity ${
                          privacyMuted
                            ? 'border-rose-400/25 opacity-90'
                            : isListening || isSpeaking
                              ? 'border-[var(--vsmart-accent)]/65 opacity-100'
                              : 'border-[var(--vsmart-accent)]/35 opacity-80'
                        }`}
                      />
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] sm:text-[13px] font-bold text-white leading-snug font-display tracking-[0.01em] break-words">
                        {speechHeadline}
                      </p>
                      <p className="text-[11px] text-[var(--vsmart-accent-text)]/85 leading-snug line-clamp-2 mt-0.5">
                        {speechSubline}
                      </p>
                      {isApiKeyIssue && (
                        <button
                          type="button"
                          onClick={() => onSelectTab('settings')}
                          className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-[10.5px] font-semibold text-amber-200 hover:bg-amber-500/30 hover:text-white transition-colors cursor-pointer"
                        >
                          <span>Open Settings</span>
                          <ChevronRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {(isSpeaking || isStreaming) && (
                      <button
                        type="button"
                        onClick={onCancelStreaming}
                        className="w-7.5 h-7.5 rounded-full bg-rose-500/24 border border-rose-300/60 text-rose-100 hover:bg-rose-500/38 flex items-center justify-center cursor-pointer shadow-[0_0_12px_-4px_rgba(244,63,94,0.7)]"
                        title="रोकें"
                        aria-label="Stop response"
                      >
                        <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onSpeakMessage(latestAssistantReply || `${speechHeadline}. ${speechSubline}`)
                      }
                      className="w-7.5 h-7.5 rounded-full vsmart-btn-soft flex items-center justify-center cursor-pointer"
                      title="आवाज़ में सुनें"
                      aria-label="Speak response aloud"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Live High-DPI Flowing Neon Sci-Fi Audio Waveform inside recessed visor trough */}
                <div className="vsmart-visor-well rounded-xl px-2 py-1 mt-2.5 overflow-hidden">
                  <HoloWaveform
                    audioRms={audioRms}
                    isListening={isListening}
                    isSpeaking={isSpeaking}
                    isThinking={isThinking}
                    uiTheme={uiTheme}
                  />
                </div>
              </section>
            </div>

            {/* Compact Twin Status & Model Cards (matches reference UI cleanly on mobile & tablet) */}
            <div className="grid grid-cols-2 gap-2 lg:hidden shrink-0">
              <button
                type="button"
                onClick={() => setRightPanelTab('live')}
                className="holo-neon-card group rounded-2xl px-2.5 py-2 flex items-center gap-2 text-left cursor-pointer"
              >
                <span className="w-7.5 h-7.5 rounded-xl bg-[var(--vsmart-accent)]/14 border border-[var(--vsmart-accent)]/35 flex items-center justify-center shrink-0 text-[var(--vsmart-accent)]">
                  <Cpu className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-medium vsmart-text-muted leading-tight truncate">
                      System Status
                    </span>
                    <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-white shrink-0" aria-hidden="true" />
                  </div>
                  <div className="flex items-center gap-1 mt-0.5 text-[10.5px] font-semibold text-emerald-300 leading-tight whitespace-nowrap">
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        healthExcellent ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]' : 'bg-amber-400'
                      }`}
                    />
                    <span className="truncate">{healthExcellent ? 'All Systems Ready' : 'High Load'}</span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectTab('settings')}
                className="holo-neon-card group rounded-2xl px-2.5 py-2 flex items-center gap-2 text-left cursor-pointer"
              >
                <span className="w-7.5 h-7.5 rounded-xl bg-[var(--vsmart-accent-3)]/16 border border-[var(--vsmart-accent-3)]/40 flex items-center justify-center shrink-0 text-[var(--vsmart-accent-3)]">
                  <Brain className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-medium vsmart-text-muted leading-tight truncate">
                      Model
                    </span>
                    <span className="px-1.5 py-[1px] rounded-full bg-[var(--vsmart-accent-2)]/24 border border-[var(--vsmart-border)]/70 text-[8.5px] font-mono font-semibold text-[var(--vsmart-accent-text)] shrink-0 leading-tight">
                      v1.0.4
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-white leading-tight truncate mt-0.5">
                    VSmart AI Core
                  </div>
                </div>
              </button>
            </div>

            {/* Card 2: Thinking... Holographic Brain & Live Pipeline */}
            <div className="holo-chamfer-wrap relative z-10 shrink-0 mt-auto">
              <section className="holo-chamfer-panel px-3.5 py-2.5">
                <div className="flex items-start gap-2.5">
                  <div
                    className="relative w-9.5 h-9.5 shrink-0 flex items-center justify-center rounded-[12px_14px_12px_14px] bg-gradient-to-br from-[var(--vsmart-accent)]/24 via-white/[0.04] to-[var(--vsmart-accent-3)]/24 border border-[var(--vsmart-border)]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_0_18px_-8px_var(--vsmart-shadow-a)] mt-0.5"
                    aria-hidden="true"
                  >
                    <svg
                      viewBox="0 0 64 64"
                      className="w-6 h-6 text-[var(--vsmart-accent)] drop-shadow-[0_0_10px_var(--vsmart-shadow-a)]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M26 14c-5.5 0-9.5 3.6-10 8.5-3.4 1.6-5.5 5-5.5 9 0 3.7 1.9 7 4.9 8.7-.2 4.9 3.4 9.3 8.6 9.8 2.4.2 4.6-.5 6.4-1.8V16.2c-1.3-1.4-2.8-2.2-4.4-2.2Z" />
                      <path d="M38 14c5.5 0 9.5 3.6 10 8.5 3.4 1.6 5.5 5 5.5 9 0 3.7-1.9 7-4.9 8.7.2 4.9-3.4 9.3-8.6 9.8-2.4.2-4.6-.5-6.4-1.8V16.2c1.3-1.4 2.8-2.2 4.4-2.2Z" />
                      <path d="M22 24c2.2 0 4 1.5 4 3.5S24.2 31 22 31" opacity="0.85" />
                      <path d="M42 24c-2.2 0-4 1.5-4 3.5S39.8 31 42 31" opacity="0.85" />
                      <path d="M32 18v30" strokeDasharray="3 3" opacity="0.55" />
                    </svg>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                      <h3 className="flex items-center gap-1.5 text-[12px] font-bold text-white font-display tracking-[0.01em] whitespace-nowrap">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full bg-[var(--vsmart-accent-3)] shadow-[0_0_6px_var(--vsmart-accent-3)] shrink-0"
                        />
                        <span>
                          {isThinking
                            ? 'Thinking...'
                            : isListening
                              ? 'Listening...'
                              : isSpeaking
                                ? 'Responding...'
                                : 'Neural Core Ready'}
                        </span>
                      </h3>
                      <span className="text-[10px] font-mono text-[var(--vsmart-accent-text)] tabular-nums shrink-0 px-1.5 py-0.5 rounded-md bg-white/[0.04] border border-[var(--vsmart-line)]/70">
                        {latestTaskPlan && planTotal > 0
                          ? `${planDone}/${planTotal} · ${thinkingProgressPct}%`
                          : status === 'standby' && !latestAssistantReply
                            ? 'Ready'
                            : isThinking
                              ? 'Live'
                              : `${thinkingProgressPct}%`}
                      </span>
                    </div>

                    <ul className="space-y-1 text-[11px]">
                      <li className="flex items-center gap-1.5 text-slate-100">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            stage1Done || isListening ? 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.7)]' : 'text-cyan-400/75'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {latestTaskPlan?.currentApp && latestTaskPlan.status === 'active'
                            ? `App: ${latestTaskPlan.currentApp}`
                            : 'Context & Environment Ready'}
                        </span>
                      </li>
                      <li className="flex items-center gap-1.5 text-slate-100">
                        {isThinking || Boolean(planRunningStep) ? (
                          <Loader2 className="w-3.5 h-3.5 shrink-0 text-cyan-300 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              stage2Done ? 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.7)]' : 'text-violet-300/75'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">
                          {planRunningStep?.title || latestTaskPlan?.currentOperation || 'Processing with AI...'}
                        </span>
                      </li>
                      <li className="flex items-center gap-1.5 text-slate-100">
                        {planErrors > 0 ? (
                          <XCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                        ) : (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              stage3Done ? 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.7)]' : 'text-amber-300/75'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">
                          {planErrors > 0
                            ? `${planErrors} issue(s) need attention`
                            : latestTaskPlan?.recoveredCount
                              ? `Self-recovered ${latestTaskPlan.recoveredCount} issue(s)`
                              : 'Verified & Ready'}
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="vsmart-visor-well mt-2.5 h-1.5 w-full rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      planErrors > 0 && latestTaskPlan?.status === 'failed'
                        ? 'bg-gradient-to-r from-rose-500 to-pink-400 shadow-[0_0_10px_rgba(244,63,94,0.8)]'
                        : 'bg-gradient-to-r from-[var(--vsmart-accent)] via-[var(--vsmart-accent-2)] to-[var(--vsmart-accent-3)] shadow-[0_0_10px_var(--vsmart-shadow-a)]'
                    }`}
                    style={{ width: `${thinkingProgressPct}%` }}
                  />
                </div>
              </section>
            </div>
          </aside>

          {/* CENTER HERO COLUMN: Orbital Neon 3D Sphere + Mobile Greeting Showcase */}
          <main
            data-testid="center-hologram-stage"
            className="grid grid-cols-[minmax(160px,0.98fr)_minmax(0,1.02fr)] lg:flex lg:flex-col items-center justify-center gap-2 lg:gap-0 min-w-0 shrink-0 lg:shrink min-h-[210px] sm:min-h-[270px] lg:min-h-0 relative order-1 lg:order-2 py-2 lg:py-0 overflow-visible"
          >
            {/* Interactive 3D Sphere Stage with concentric cyan + magenta orbital rings */}
            <div className="relative flex items-center justify-center w-full aspect-square max-w-[178px] sm:max-w-[238px] lg:max-w-none lg:aspect-auto lg:h-full mx-auto overflow-visible">
              {/* Outer violet/magenta orbital ring with glowing dot sparks */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[92%] lg:w-[min(78%,392px)] aspect-square rounded-full vsmart-stage-ring-magenta holo-radar-spin-reverse"
              >
                <span className="vsmart-stage-orbit-dot-alt absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full" />
                <span className="vsmart-stage-orbit-dot absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full" />
              </div>

              {/* Inner electric cyan orbital ring with traveling spark */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[78%] lg:w-[min(66%,332px)] aspect-square rounded-full vsmart-stage-ring holo-radar-spin"
              >
                <span className="vsmart-stage-orbit-dot absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-2 rounded-full" />
              </div>

              {/* Soft tilted plasma halo ring */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[100%] lg:w-[min(74%,368px)] aspect-square rounded-full border border-[var(--vsmart-accent)]/28 [transform:translate(-50%,-50%)_rotateX(68deg)_rotateZ(-18deg)] shadow-[0_0_24px_-4px_var(--vsmart-shadow-a)]"
              />

              <PanelErrorBoundary panelName="3D Hologram" compact>
                <HologramAvatar
                  status={status}
                  audioRms={audioRms}
                  voiceActive={voiceActive}
                  privacyMuted={privacyMuted}
                  onClick={onToggleVoice}
                  builtInStyle={builtInHologramStyle}
                  activeCustomGlb={activeCustomGlb}
                  activeClipIndex={activeClipIndex}
                  onClipNamesChange={onClipNamesChange}
                  onDropGlbFile={onDropGlbFile}
                  uiTheme={uiTheme}
                  calmMode={calmMode}
                />
              </PanelErrorBoundary>
            </div>

            {/* Mobile / Tablet Side Greeting Hero Copy (matches reference screenshot) */}
            <div className="flex flex-col items-start justify-center gap-1.5 sm:gap-2 pr-1 lg:hidden min-w-0">
              <h1 className="text-[28px] sm:text-[34px] font-extrabold leading-none tracking-tight text-white font-display">
                Hello!
              </h1>
              <p className="text-[13.5px] sm:text-[16px] font-bold leading-snug text-white">
                I am{' '}
                <span className="vsmart-wordmark-gradient">{displayAssistantTitle}</span>
              </p>
              <span
                aria-hidden="true"
                className="h-[2px] w-24 rounded-full bg-gradient-to-r from-[var(--vsmart-accent)] via-[var(--vsmart-accent-2)] to-transparent"
              />
              <p className="text-[12px] sm:text-[13.5px] font-semibold text-slate-100 leading-snug">
                Your Smart AI Assistant
              </p>
              <p className="text-[11px] sm:text-[12px] vsmart-text-muted leading-relaxed">
                Ask anything, automate tasks, and get things done effortlessly.
              </p>
              <span className="mt-0.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-border)]/75 text-[10px] sm:text-[10.5px] font-semibold text-white shadow-[0_0_16px_-8px_var(--vsmart-shadow-a)] max-w-full">
                <Zap className="w-3 h-3 text-amber-300 fill-amber-300 shrink-0" aria-hidden="true" />
                <span className="truncate">Always here to help you!</span>
              </span>
            </div>
          </main>

          {/* RIGHT COLUMN: Just Say + System Info OR Live Chat Stream */}
          <aside
            data-testid="right-side-chat-panel"
            className="flex flex-col gap-2.5 min-w-0 shrink-0 lg:shrink min-h-[340px] lg:min-h-0 order-3"
          >
            {/* Clean Neon Glossy Switcher Bar: Overview | Chat | Activity */}
            <div className="flex items-center gap-1.5 shrink-0 min-w-0">
              <div className="flex-1 min-w-0 grid grid-cols-3 gap-0.5 p-0.5 rounded-xl bg-[var(--vsmart-surface-soft)] border border-[var(--vsmart-line)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
                <button
                  type="button"
                  onClick={() => setRightPanelTab('hud')}
                  className={`inline-flex items-center justify-center gap-1 min-w-0 px-1.5 py-1.5 text-[11px] font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    rightPanelTab === 'hud'
                      ? 'holo-gloss-btn vsmart-chip-active text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Zap className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Overview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('chat')}
                  className={`inline-flex items-center justify-center gap-1 min-w-0 px-1.5 py-1.5 text-[11px] font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    rightPanelTab === 'chat'
                      ? 'holo-gloss-btn vsmart-chip-active text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <MessageSquare className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Chat</span>
                  {messages.length > 0 && (
                    <span
                      className={`px-1 min-w-[16px] h-4 inline-flex items-center justify-center rounded-full text-[9.5px] font-mono font-bold tabular-nums shrink-0 ${
                        rightPanelTab === 'chat'
                          ? 'bg-black/25 text-white'
                          : 'bg-[var(--vsmart-accent)]/20 text-[var(--vsmart-accent-text)]'
                      }`}
                    >
                      {messages.length > 99 ? '99+' : messages.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('live')}
                  data-testid="live-monitor-tab"
                  className={`inline-flex items-center justify-center gap-1 min-w-0 px-1.5 py-1.5 text-[11px] font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    rightPanelTab === 'live'
                      ? 'holo-gloss-btn vsmart-chip-active text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Activity
                    className={`w-3 h-3 shrink-0 ${
                      hasWaitingLiveAction ? 'text-amber-300' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Activity</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleSidebar}
                aria-pressed={showSidebar}
                className={`p-1.5 shrink-0 rounded-lg border transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] ${
                  showSidebar
                    ? 'vsmart-chip-active border text-white'
                    : 'bg-[var(--vsmart-surface-soft)] border-[var(--vsmart-line)] vsmart-text-accent hover:text-white hover:border-[var(--vsmart-border)]'
                }`}
                title="Toggle workspace briefing drawer"
                aria-label="Toggle workspace details"
              >
                <PanelRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {rightPanelTab === 'hud' ? (
              <div className="flex-1 min-h-0 flex flex-col justify-between gap-2.5 overflow-y-auto">
                {/* Card 1: Just say... Clean Interactive Voice Prompt Rows */}
                <div className="holo-chamfer-wrap">
                  <section className="holo-chamfer-panel px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[var(--vsmart-line)]/65">
                      <h2 className="flex items-center gap-2 text-[13px] font-bold text-white font-display tracking-[0.01em]">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full bg-[var(--vsmart-accent)] shadow-[0_0_7px_var(--vsmart-accent)] shrink-0"
                        />
                        <span>Just say...</span>
                      </h2>
                      <span className="text-[10px] font-medium tracking-[0.04em] uppercase vsmart-text-muted">
                        {timeSlotLabel}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      {justSayPrompts.map(({ label, prompt, Icon, podClass }) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => triggerPrompt(prompt)}
                          className="holo-tile-btn group w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[12px_16px_12px_16px] text-[11.5px] font-medium text-slate-200 hover:text-white cursor-pointer text-left"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-[9px_12px_9px_12px] border flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${podClass}`}
                              aria-hidden="true"
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <span className="truncate">{label}</span>
                          </span>
                          <ChevronRight
                            className="w-3.5 h-3.5 text-slate-500 group-hover:text-[var(--vsmart-accent)] group-hover:translate-x-0.5 transition-all shrink-0"
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Card 3: Live System Info with Theme-Synced Circular Mini Gauges */}
                <div className="holo-chamfer-wrap shrink-0">
                  <section className="holo-chamfer-panel px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[var(--vsmart-line)]/65">
                      <h2 className="flex items-center gap-2 text-[13px] font-bold text-white font-display whitespace-nowrap shrink-0 tracking-[0.01em]">
                        <span
                          className="w-5.5 h-5.5 rounded-lg bg-[var(--vsmart-accent)]/16 border border-[var(--vsmart-border)]/70 flex items-center justify-center shrink-0"
                          aria-hidden="true"
                        >
                          <Monitor className="w-3 h-3 text-[var(--vsmart-accent)]" />
                        </span>
                        <span>System Info</span>
                      </h2>
                      <span className="text-[10px] font-mono tabular-nums vsmart-text-muted truncate px-1.5 py-0.5 rounded-md bg-white/[0.04] border border-[var(--vsmart-line)]/60">
                        {osText}
                      </span>
                    </div>

                    {(() => {
                      const ramPct = telemetry ? Math.max(4, Math.min(100, Math.round(telemetry.ramUsedPercent))) : 0;
                      const healthPct = telemetry ? Math.max(5, Math.min(100, Math.round(100 - telemetry.ramUsedPercent))) : 100;
                      const cpuCoresVal = telemetry?.cpuCores ?? 0;
                      const cpuGaugePct = cpuCoresVal > 0 ? Math.min(100, Math.max(25, Math.round((cpuCoresVal / 16) * 100))) : 0;
                      const r = 17;
                      const circ = 2 * Math.PI * r;
                      const gauges = [
                        {
                          label: 'RAM',
                          value: telemetry ? `${ramPct}%` : '—',
                          sub: ramText,
                          pct: ramPct,
                          stroke: 'var(--vsmart-accent)',
                          glow: 'drop-shadow-[0_0_6px_var(--vsmart-shadow-a)]',
                          accentBar: 'bg-[var(--vsmart-accent)]',
                        },
                        {
                          label: 'CPU',
                          value: cpuCoresVal > 0 ? `${cpuCoresVal}C` : '—',
                          sub: cpuText,
                          pct: cpuGaugePct,
                          stroke: 'var(--vsmart-accent-3)',
                          glow: 'drop-shadow-[0_0_6px_var(--vsmart-shadow-b)]',
                          accentBar: 'bg-[var(--vsmart-accent-3)]',
                        },
                        {
                          label: 'Health',
                          value: healthExcellent ? 'OK' : 'HIGH',
                          sub: healthExcellent ? 'Optimal' : 'High Load',
                          pct: healthPct,
                          stroke: healthExcellent ? '#34d399' : '#fb7185',
                          glow: healthExcellent
                            ? 'drop-shadow-[0_0_6px_rgba(52,211,153,0.75)]'
                            : 'drop-shadow-[0_0_6px_rgba(251,113,133,0.75)]',
                          accentBar: healthExcellent ? 'bg-emerald-400' : 'bg-rose-400',
                        },
                      ];
                      return (
                        <div className="grid grid-cols-3 gap-2">
                          {gauges.map((g) => {
                            const dashOffset = circ - (g.pct / 100) * circ;
                            return (
                              <div
                                key={g.label}
                                className="vsmart-visor-well rounded-[12px_16px_12px_16px] flex flex-col items-center px-1.5 py-2 transition-transform duration-150 hover:-translate-y-0.5"
                              >
                                <div className="relative w-12 h-12 flex items-center justify-center">
                                  <svg viewBox="0 0 42 42" className="w-12 h-12 -rotate-90" aria-hidden="true">
                                    <circle
                                      cx="21"
                                      cy="21"
                                      r={r}
                                      fill="none"
                                      stroke="rgba(255,255,255,0.08)"
                                      strokeWidth="3.2"
                                    />
                                    <circle
                                      cx="21"
                                      cy="21"
                                      r={r}
                                      fill="none"
                                      stroke={g.stroke}
                                      strokeWidth="3.2"
                                      strokeLinecap="round"
                                      strokeDasharray={circ}
                                      strokeDashoffset={dashOffset}
                                      className={`transition-all duration-500 ${g.glow}`}
                                    />
                                  </svg>
                                  <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold font-mono tabular-nums text-white">
                                    {g.value}
                                  </span>
                                </div>
                                <span className="mt-1.5 text-[10.5px] font-semibold text-slate-100 leading-none">
                                  {g.label}
                                </span>
                                <span
                                  className="mt-0.5 text-[9.5px] vsmart-text-muted font-mono tabular-nums truncate max-w-full"
                                  title={g.sub}
                                >
                                  {g.sub}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className={`mt-1.5 h-0.5 w-6 rounded-full opacity-70 ${g.accentBar}`}
                                />
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </section>
                </div>
              </div>
            ) : rightPanelTab === 'live' ? (
              <LiveActionMonitor
                messages={messages}
                preferredEditorName={preferredEditorName}
                preferredBrowserName={preferredBrowserName}
                activeServers={activeManagedServers}
                onApproveConfirmation={(msgId, conf) =>
                  onResolveConfirmation(msgId, conf, true)
                }
                onDenyConfirmation={(msgId, conf) =>
                  onResolveConfirmation(msgId, conf, false)
                }
                onOpenUrl={(url) =>
                  onOpenUrl ? onOpenUrl(url) : onOpenProjectInBrowser?.('project', url)
                }
                onStopServer={onStopManagedServer}
                onOpenFileInStudio={(projName) => onOpenProjectInStudio?.(projName)}
                onSelectAppChoice={onSelectAppChoice}
                onOpenFullStage={() => setLiveStageOpen(true)}
              />
            ) : (
              /* RIGHT-SIDE LIVE STREAMING CHAT */
              <section className="flex-1 min-h-0 rounded-[16px_22px_16px_22px] holo-neon-card overflow-hidden flex flex-col">
                {messages.length > 0 && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--vsmart-line)]/70 bg-white/[0.025] shrink-0">
                    <span className="flex items-center gap-1.5 text-[10.5px] font-mono tabular-nums vsmart-text-muted truncate">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[var(--vsmart-accent)] shadow-[0_0_6px_var(--vsmart-accent)] shrink-0"
                      />
                      <span className="truncate">
                        {messages.length} {messages.length === 1 ? 'message' : 'messages'}
                      </span>
                    </span>

                    {confirmClearChat ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10.5px] text-rose-200 font-medium">Clear chat?</span>
                        <button
                          type="button"
                          data-testid="confirm-clear-chat-btn"
                          onClick={() => {
                            skipAutoHudRef.current = true;
                            setConfirmClearChat(false);
                            if (onClearChat) {
                              onClearChat();
                            } else {
                              onNewSession();
                            }
                          }}
                          className="px-2 py-0.5 rounded-md bg-rose-500/85 hover:bg-rose-500 text-white text-[10.5px] font-semibold transition cursor-pointer"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearChat(false)}
                          className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-[10.5px] font-medium transition cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onNewSession();
                            setRightPanelTab('hud');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.04] border border-[var(--vsmart-line)] hover:border-[var(--vsmart-border)] text-[10.5px] font-medium vsmart-text-accent hover:text-white transition cursor-pointer"
                          title="नई बातचीत शुरू करें"
                          aria-label="New conversation"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>New</span>
                        </button>
                        <button
                          type="button"
                          data-testid="clear-chat-btn"
                          onClick={() => setConfirmClearChat(true)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-400/25 hover:bg-rose-500/20 hover:border-rose-400/50 text-[10.5px] font-medium text-rose-200 hover:text-white transition cursor-pointer"
                          title="यह चैट क्लियर करें"
                          aria-label="Clear chat"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Clear Chat</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div ref={chatListRef} className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3.5">
                  {messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-3 py-6 gap-3">
                      <div className="holo-gloss-btn vsmart-btn-primary w-12 h-12 rounded-2xl flex items-center justify-center text-white">
                        <MessageSquare className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white font-display">Live Conversation Ready</p>
                        <p className="text-xs vsmart-text-muted mt-1 leading-relaxed">
                          बोलें या नीचे कमांड लिखें — आपकी पूरी चैट यहीं चलेगी और बीच में{' '}
                          {displayAssistantTitle} होलोग्राम लाइव इंटरैक्ट करेगा।
                        </p>
                      </div>
                      <div className="w-full space-y-1.5 pt-1">
                        {EXAMPLE_COMMANDS.map((cmd) => (
                          <button
                            key={cmd.label}
                            type="button"
                            onClick={() => triggerPrompt(cmd.prompt)}
                            className="holo-tile-btn w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs text-slate-100 hover:text-white transition-all cursor-pointer"
                          >
                            <span className="truncate">{cmd.label}</span>
                            <ChevronRight className="w-3.5 h-3.5 vsmart-text-accent shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {messages.map((msg) => (
                        <article
                          key={msg.id}
                          className={`pb-3 last:pb-0 ${
                            msg.role === 'user' ? 'pl-5' : 'pr-1'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-1.5 text-[11px] vsmart-text-muted min-w-0">
                              <span
                                aria-hidden="true"
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                                  msg.role === 'user'
                                    ? 'bg-gradient-to-br from-[var(--vsmart-accent)]/35 to-[var(--vsmart-accent-3)]/25 border-[var(--vsmart-border)] text-white'
                                    : 'vsmart-btn-primary border-white/25 text-white shadow-[0_0_10px_-3px_var(--vsmart-shadow-a)]'
                                }`}
                              >
                                {msg.role === 'user' ? (
                                  <User className="w-3 h-3" />
                                ) : (
                                  <Sparkles className="w-3 h-3" />
                                )}
                              </span>
                              <span className="font-semibold text-[var(--vsmart-accent-text)] truncate">
                                {msg.role === 'user' ? 'आप' : displayAssistantTitle}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums shrink-0">
                                {new Date(msg.timestamp).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {msg.screenAttached && (
                                <span className="text-cyan-300 truncate">· स्क्रीन</span>
                              )}
                            </div>

                            {msg.role === 'assistant' && msg.content && (
                              <div className="flex items-center gap-2.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(msg.id, msg.content)}
                                  className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                                  title="कॉपी करें"
                                >
                                  {copiedId === msg.id ? (
                                    <Check
                                      className="w-3 h-3 text-emerald-400"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Copy className="w-3 h-3" aria-hidden="true" />
                                  )}
                                  <span>कॉपी</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSpeakMessage(msg.content)}
                                  className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
                                  title="फिर से सुनें"
                                >
                                  <Volume2 className="w-3 h-3" aria-hidden="true" />
                                  <span>सुनें</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {msg.plan && <TaskPlanCard plan={msg.plan} />}

                          {msg.toolCalls && msg.toolCalls.length > 0 && (
                            <div className="mb-2 space-y-1.5">
                              {msg.toolCalls.map((tc) => (
                                <div
                                  key={tc.id}
                                  className="flex flex-col gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)]/85 text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {tc.status === 'running' ? (
                                      <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
                                    ) : tc.status === 'completed' ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    ) : tc.status === 'awaiting_confirmation' ? (
                                      <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                    ) : (
                                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                    )}
                                    <span className="text-slate-100 truncate">{tc.summary}</span>
                                  </div>

                                  {(tc.data?.clientAction === 'open_url' ||
                                    typeof tc.data?.projectName === 'string') && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {tc.data?.clientAction === 'open_url' &&
                                        typeof tc.data.url === 'string' &&
                                        !tc.data?.projectName && (
                                          <a
                                            href={tc.data.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-400/45 hover:bg-cyan-500/30 transition-colors whitespace-nowrap"
                                          >
                                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                            <span>खोलें</span>
                                          </a>
                                        )}
                                      {onOpenProjectInBrowser &&
                                        typeof tc.data?.projectName === 'string' &&
                                        (Boolean(tc.data?.hasHtmlPreview) ||
                                          typeof tc.data?.previewUrl === 'string') && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onOpenProjectInBrowser(
                                                String(tc.data?.projectName),
                                                typeof tc.data?.previewUrl === 'string'
                                                  ? tc.data.previewUrl
                                                  : typeof tc.data?.url === 'string'
                                                    ? tc.data.url
                                                    : undefined
                                              )
                                            }
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-100 border border-emerald-400/50 hover:bg-emerald-500/30 transition-colors whitespace-nowrap cursor-pointer"
                                          >
                                            <Globe className="w-3 h-3" aria-hidden="true" />
                                            <span>Browser में खोलें</span>
                                          </button>
                                        )}
                                      {onOpenProjectInEditorChooser &&
                                        typeof tc.data?.projectName === 'string' && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onOpenProjectInEditorChooser(
                                                String(tc.data?.projectName),
                                                Boolean(tc.data?.hasHtmlPreview) ||
                                                  typeof tc.data?.previewUrl === 'string'
                                              )
                                            }
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 text-amber-100 border border-amber-400/50 hover:bg-amber-500/30 transition-colors whitespace-nowrap cursor-pointer"
                                          >
                                            <Monitor className="w-3 h-3" aria-hidden="true" />
                                            <span>PC Editor</span>
                                          </button>
                                        )}
                                      {onOpenProjectInStudio &&
                                        typeof tc.data?.projectName === 'string' && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onOpenProjectInStudio(String(tc.data?.projectName))
                                            }
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gradient-to-r from-cyan-600/45 to-sky-500/35 text-cyan-100 border border-cyan-300/55 hover:brightness-110 transition-all whitespace-nowrap cursor-pointer"
                                          >
                                            <Code2 className="w-3 h-3" aria-hidden="true" />
                                            <span>Code Studio</span>
                                          </button>
                                        )}
                                    </div>
                                  )}
                                  {tc.toolName === 'choose_app_for_task' &&
                                    tc.data?.status === 'needs_app_choice' &&
                                    Array.isArray(tc.data?.options) &&
                                    onSelectAppChoice && (
                                      <div className="mt-2 flex flex-wrap gap-1.5">
                                        {(tc.data.options as AppChoiceOption[]).map((opt) => (
                                          <button
                                            key={opt.appId}
                                            type="button"
                                            onClick={() =>
                                              onSelectAppChoice(
                                                String(tc.data?.category || 'code_editor'),
                                                opt
                                              )
                                            }
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/35 text-violet-100 border border-violet-400/50 text-[11px] font-semibold cursor-pointer transition-colors"
                                          >
                                            <AppWindow className="w-3 h-3 shrink-0" aria-hidden="true" />
                                            <span>{opt.appName}</span>
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                </div>
                              ))}
                            </div>
                          )}

                          <div
                            className={`text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                              msg.role === 'user'
                                ? 'bg-gradient-to-br from-[var(--vsmart-accent)]/24 via-[var(--vsmart-accent-2)]/14 to-[var(--vsmart-accent-3)]/16 border border-[var(--vsmart-border)]/80 rounded-[14px_18px_4px_18px] px-3.5 py-2.5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_24px_-16px_var(--vsmart-shadow-a)]'
                                : 'bg-white/[0.04] border border-[var(--vsmart-line)]/90 border-l-2 border-l-[var(--vsmart-accent)]/85 rounded-[18px_14px_18px_4px] px-3.5 py-2.5 text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                            }`}
                          >
                            {msg.content || (isStreaming ? 'सोच रहा हूँ...' : '')}
                          </div>

                          {msg.pendingConfirmation && (
                            <div className="mt-2.5 p-3 rounded-xl bg-amber-950/35 border border-amber-400/45">
                              <div className="flex items-start gap-2">
                                <ShieldAlert className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-semibold text-amber-300">
                                    अनुमति आवश्यक है:{' '}
                                    {HINDI_CONFIRM_TOOL_LABEL[msg.pendingConfirmation.toolName] ??
                                      'ज़रूरी एक्शन'}
                                  </p>
                                  <p className="text-xs text-slate-300 mt-1">
                                    {msg.pendingConfirmation.impact}
                                  </p>
                                  <div className="flex items-center gap-2 mt-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onResolveConfirmation(
                                          msg.id,
                                          msg.pendingConfirmation!,
                                          true
                                        )
                                      }
                                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                                    >
                                      हाँ, पूरा करें
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onResolveConfirmation(
                                          msg.id,
                                          msg.pendingConfirmation!,
                                          false
                                        )
                                      }
                                      className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer"
                                    >
                                      रद्द करें
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {msg.groundingLinks && msg.groundingLinks.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-cyan-400/15 flex flex-wrap gap-2.5">
                              {msg.groundingLinks.map((link) => (
                                <a
                                  key={link.uri}
                                  href={link.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 underline-offset-2 hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                  <span className="truncate max-w-[160px]">{link.title}</span>
                                </a>
                              ))}
                            </div>
                          )}
                        </article>
                      ))}
                    </>
                  )}
                </div>
              </section>
            )}
          </aside>
        </div>

        {/* BOTTOM SLIM FLOATING HOLO COMMAND CAPSULE */}
        <div className="shrink-0 w-full max-w-5xl mx-auto">
          <section
            className={`vsmart-command-deck px-1.5 sm:px-2 py-1.5 flex flex-col gap-1.5 backdrop-blur-xl overflow-hidden ${
              showPersonalize || attachedScreenImage || attachedDocument
                ? 'rounded-[22px] p-2.5'
                : 'rounded-full'
            } ${
              isDraggingFile ? 'ring-2 ring-[var(--vsmart-accent)] shadow-[0_0_36px_var(--vsmart-shadow-a)]' : ''
            }`}
            onDragOver={(e) => {
              if (!onUploadDocument) return;
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              if (!onUploadDocument) return;
              e.preventDefault();
              setIsDraggingFile(false);
              const file = e.dataTransfer.files?.[0];
              if (file) onUploadDocument(file);
            }}
          >
            {/* Collapsible Personalization Bar (Name · Role · Voice · Language) */}
            {showPersonalize && (
              <form
                onSubmit={(e) => void handleSavePersonalization(e)}
                className="flex flex-col lg:flex-row lg:items-end gap-2.5 px-1 pb-2.5 border-b border-white/10"
              >
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <div>
                    <label
                      htmlFor="assistant-name-input"
                      className="block text-[10.5px] font-medium vsmart-text-muted mb-1"
                    >
                      Personalize Name
                    </label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 vsmart-text-accent"
                        aria-hidden="true"
                      />
                      <input
                        id="assistant-name-input"
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        maxLength={32}
                        placeholder="JARVIS"
                        className="w-full pl-8 pr-3 py-1.5 text-xs font-medium rounded-xl bg-white/[0.04] border border-white/12 text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--vsmart-accent)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="assistant-role-select"
                      className="block text-[10.5px] font-medium vsmart-text-muted mb-1"
                    >
                      Role
                    </label>
                    <div className="relative">
                      <Briefcase
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 vsmart-text-accent"
                        aria-hidden="true"
                      />
                      <select
                        id="assistant-role-select"
                        value={roleInput}
                        onChange={(e) => setRoleInput(e.target.value as AssistantPersonaId)}
                        className="w-full pl-8 pr-3 py-1.5 text-xs font-medium rounded-xl bg-white/[0.04] border border-white/12 text-white focus:outline-none focus:border-[var(--vsmart-accent)] cursor-pointer"
                      >
                        {PERSONA_OPTIONS.map((p) => (
                          <option key={p.id} value={p.id} className="bg-[#061330] text-white">
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="assistant-voice-select"
                      className="block text-[10.5px] font-medium vsmart-text-muted mb-1"
                    >
                      Voice
                    </label>
                    <div className="relative">
                      <Volume2
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--vsmart-accent-3)]"
                        aria-hidden="true"
                      />
                      <select
                        id="assistant-voice-select"
                        value={voiceInput}
                        onChange={(e) => {
                          const nextVoice = e.target.value;
                          setVoiceInput(nextVoice);
                          void onSaveSettings({
                            ...settings,
                            tts: { ...settings.tts, voiceName: nextVoice },
                          });
                        }}
                        className="w-full pl-8 pr-3 py-1.5 text-xs font-medium rounded-xl bg-white/[0.04] border border-white/12 text-white focus:outline-none focus:border-[var(--vsmart-accent-3)] cursor-pointer"
                      >
                        {STUDIO_VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id} className="bg-[#061330] text-white">
                            {v.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="assistant-lang-select"
                      className="block text-[10.5px] font-medium vsmart-text-muted mb-1"
                    >
                      Language
                    </label>
                    <div className="relative">
                      <Globe
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 vsmart-text-accent"
                        aria-hidden="true"
                      />
                      <select
                        id="assistant-lang-select"
                        value={langInput}
                        onChange={(e) => setLangInput(e.target.value as LanguageMode)}
                        className="w-full pl-8 pr-3 py-1.5 text-xs font-medium rounded-xl bg-white/[0.04] border border-white/12 text-white focus:outline-none focus:border-[var(--vsmart-accent)] cursor-pointer"
                      >
                        {LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-[#061330] text-white">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="holo-gloss-btn vsmart-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-xl text-white transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {savedFeedback ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : savingProfile ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Attached Screen or Document Strip */}
            {attachedScreenImage && (
              <div className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-[var(--vsmart-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={attachedScreenImage}
                    alt="Attached screen capture"
                    className="w-11 h-7 object-cover rounded border border-white/20 shrink-0"
                  />
                  <span className="text-xs vsmart-text-accent truncate">स्क्रीन अटैच्ड है</span>
                </div>
                <button
                  type="button"
                  onClick={onClearScreenImage}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Remove attached screenshot"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {attachedDocument && (
              <div className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-[var(--vsmart-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 vsmart-text-accent shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">
                      {attachedDocument.filename}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {Math.max(1, Math.round(attachedDocument.sizeBytes / 1024))} KB ·{' '}
                      {attachedDocument.charCount.toLocaleString()} chars extracted
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRightPanelTab('chat');
                      onSendMessage(
                        `इस डॉक्यूमेंट (${attachedDocument.filename}) को पढ़कर हिंदी में मुख्य बिंदु और सारांश बताओ।`
                      );
                    }}
                    className="vsmart-btn-soft px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    Summarize
                  </button>
                  {onClearDocument && (
                    <button
                      type="button"
                      onClick={onClearDocument}
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Remove attached document"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {onUploadDocument && (
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.txt,.md,.csv,.json,.html,.xml,.js,.ts,.tsx,.jsx,.py,.css,.log"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadDocument(file);
                  e.target.value = '';
                }}
              />
            )}

            {/* Slim Single-Row Floating Type & Mic Command Capsule */}
            <form
              onSubmit={handleSubmit}
              className="relative z-10 flex flex-nowrap items-center gap-1.5 sm:gap-2 rounded-full px-0.5 py-0.5"
            >
              {/* Compact Dual-Ring Plasma Mic Core */}
              <button
                type="button"
                onClick={privacyMuted && onToggleMute ? onToggleMute : onToggleVoice}
                aria-pressed={voiceActive && !privacyMuted}
                aria-label={privacyMuted ? 'माइक Unmute करें' : voiceActive ? 'माइक बंद करें' : 'आवाज़ से बोलें'}
                title={privacyMuted ? 'माइक Unmute करें' : voiceActive ? 'माइक बंद करें (Alt+V)' : 'बोलना शुरू करें (Alt+V)'}
                className={`relative w-9.5 h-9.5 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-all shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  privacyMuted
                    ? 'bg-rose-500/25 border border-rose-400/60 text-rose-100 hover:bg-rose-500/35 shadow-[0_0_16px_-4px_rgba(251,113,133,0.75)]'
                    : isListening
                      ? 'holo-gloss-btn vsmart-btn-primary text-white vsmart-command-mic-halo vad-listening-pulse'
                      : 'bg-gradient-to-br from-[var(--vsmart-accent)]/24 via-[var(--vsmart-accent-2)]/18 to-[var(--vsmart-accent-3)]/22 border border-[var(--vsmart-border)]/80 text-white hover:border-[var(--vsmart-accent)] hover:shadow-[0_0_20px_-4px_var(--vsmart-shadow-a)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -inset-[2.5px] rounded-full border transition-opacity ${
                    privacyMuted
                      ? 'border-rose-400/25 opacity-100'
                      : isListening
                        ? 'border-[var(--vsmart-accent)]/55 opacity-100'
                        : 'border-[var(--vsmart-accent)]/30 opacity-70'
                  }`}
                />
                {privacyMuted ? (
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {/* Compact Live Mic RMS Mini-Visualizer */}
              <div
                aria-hidden="true"
                className="hidden sm:flex items-center gap-[2px] h-4 px-0.5 shrink-0"
              >
                {[0.55, 1.0, 0.78, 0.45].map((weight, i) => {
                  const liveActive = (isListening || isSpeaking) && !privacyMuted;
                  const level = liveActive
                    ? Math.max(0.24, Math.min(1, audioRms * 3.8 * weight + 0.18))
                    : 0.22;
                  return (
                    <span
                      key={i}
                      style={{ height: `${Math.round(level * 15)}px` }}
                      className={`w-[2.5px] rounded-full transition-all duration-100 ${
                        privacyMuted
                          ? 'bg-rose-400/35'
                          : isSpeaking
                            ? 'bg-[var(--vsmart-accent-3)] shadow-[0_0_6px_var(--vsmart-accent-3)]'
                            : isListening
                              ? 'bg-[var(--vsmart-accent)] shadow-[0_0_6px_var(--vsmart-accent)]'
                              : 'bg-slate-500/40'
                      }`}
                    />
                  );
                })}
              </div>

              {/* Subtle divider between Mic module and Type channel */}
              <span
                aria-hidden="true"
                className="hidden sm:block h-4 w-px bg-gradient-to-b from-transparent via-white/15 to-transparent shrink-0"
              />

              {/* Slim Command Input with Live Interim Voice Preview */}
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  isListening && interimTranscript
                    ? `“${interimTranscript}”`
                    : attachedDocument
                      ? `${attachedDocument.filename} के बारे में पूछें...`
                      : `Type your message...`
                }
                className={`flex-1 min-w-0 px-2 py-1.5 text-[14px] sm:text-[13.5px] bg-transparent text-white focus:outline-none tracking-[0.008em] caret-[var(--vsmart-accent)] ${
                  isListening && interimTranscript && !draft
                    ? 'placeholder:text-[var(--vsmart-accent)]/90'
                    : 'placeholder:text-slate-300/65'
                }`}
              />

              {/* Compact Frosted Utility Icon Cluster */}
              <div className="vsmart-command-segment hidden sm:flex items-center gap-0.5 rounded-full p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPersonalize((v) => !v)}
                  aria-expanded={showPersonalize}
                  title="Personalize Name, Role, Voice & Language"
                  aria-label="Toggle personalization bar"
                  className={`p-1.5 rounded-full transition-all cursor-pointer ${
                    showPersonalize
                      ? 'bg-[var(--vsmart-accent)]/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                      : 'text-slate-300/80 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                {onUploadDocument && (
                  <button
                    type="button"
                    disabled={uploadingDocument}
                    onClick={() => docInputRef.current?.click()}
                    title="PDF / Document / CSV अपलोड करें"
                    aria-label="Attach PDF or document"
                    className="p-1.5 rounded-full text-slate-300/80 hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer disabled:opacity-50"
                  >
                    {uploadingDocument ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin vsmart-text-accent" aria-hidden="true" />
                    ) : (
                      <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onCaptureScreen}
                  title="स्क्रीन कैप्चर करें"
                  aria-label="Capture screen"
                  className="p-1.5 rounded-full text-slate-300/80 hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer"
                >
                  <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                <span className="h-3.5 w-px bg-white/10 mx-0.5" aria-hidden="true" />

                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  title="Quick Commands (Ctrl+K)"
                  aria-label="Open command palette"
                  className="p-1.5 rounded-full text-slate-200 hover:text-white hover:bg-[var(--vsmart-accent)]/18 transition-all cursor-pointer inline-flex items-center gap-1 pr-2"
                >
                  <Sparkles className="w-3.5 h-3.5 vsmart-text-accent" aria-hidden="true" />
                  <span className="hidden md:inline text-[9.5px] font-semibold tracking-[0.04em] text-slate-300">
                    ⌘K
                  </span>
                </button>
              </div>

              {/* Compact Mobile Attach Shortcut inside Pill */}
              {onUploadDocument && (
                <button
                  type="button"
                  disabled={uploadingDocument}
                  onClick={() => docInputRef.current?.click()}
                  title="PDF / Document अपलोड करें"
                  aria-label="Attach document"
                  className="sm:hidden p-2 rounded-full text-slate-300/80 hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {uploadingDocument ? (
                    <Loader2 className="w-4 h-4 animate-spin vsmart-text-accent" aria-hidden="true" />
                  ) : (
                    <Paperclip className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}

              {/* Glowing Gradient Send / Stop CTA (Circular on Mobile, Pill on Desktop) */}
              {isStreaming ? (
                <button
                  type="button"
                  onClick={onCancelStreaming}
                  className="holo-gloss-btn h-9.5 sm:h-10 px-3.5 sm:px-4 text-xs font-semibold rounded-full bg-gradient-to-r from-rose-500/90 to-red-600/90 text-white border border-rose-200/55 hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_20px_-6px_rgba(244,63,94,0.85)]"
                >
                  रोकें
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!draft.trim() && !attachedDocument}
                  aria-label="Send message"
                  className="holo-gloss-btn vsmart-btn-primary w-9.5 h-9.5 sm:w-auto sm:h-10 sm:px-4 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold text-white disabled:opacity-65 disabled:cursor-not-allowed transition-all shrink-0 cursor-pointer shadow-[0_0_24px_-4px_var(--vsmart-shadow-a),0_0_22px_-6px_var(--vsmart-shadow-b)]"
                >
                  <span className="hidden sm:inline tracking-[0.01em]">Send</span>
                  <Send className="w-4 h-4 sm:w-3.5 sm:h-3.5 -ml-0.5 sm:ml-0" aria-hidden="true" />
                </button>
              )}
            </form>
          </section>
        </div>
      </div>

      {/* On-Demand Workspace Inspector (opens only when user clicks Expand Workspace) */}
      {liveStageOpen && (
        <div
          className={
            liveStageExpanded
              ? 'fixed inset-3 z-50'
              : 'fixed inset-6 lg:inset-12 z-50 max-w-5xl max-h-[82vh] m-auto'
          }
        >
          <LiveExecutionStage
            messages={messages}
            preferredEditorName={preferredEditorName}
            preferredBrowserName={preferredBrowserName}
            activeServers={activeManagedServers}
            expanded={liveStageExpanded}
            onToggleExpand={() => setLiveStageExpanded((v) => !v)}
            onClose={() => {
              setLiveStageExpanded(false);
              setLiveStageOpen(false);
            }}
            onApproveConfirmation={(msgId, conf) => onResolveConfirmation(msgId, conf, true)}
            onDenyConfirmation={(msgId, conf) => onResolveConfirmation(msgId, conf, false)}
            onOpenUrl={(url) =>
              onOpenUrl ? onOpenUrl(url) : onOpenProjectInBrowser?.('project', url)
            }
            onStopServer={onStopManagedServer}
            onOpenProjectInStudio={onOpenProjectInStudio}
            onOpenProjectInEditorChooser={onOpenProjectInEditorChooser}
            onSelectAppChoice={onSelectAppChoice}
          />
        </div>
      )}
    </div>
  );
}

function TaskPlanCard({ plan }: { plan: TaskPlan }) {
  const total = plan.totalCount ?? plan.steps.length;
  const done = plan.completedCount ?? plan.steps.filter((s) => s.status === 'verified').length;
  const pct = typeof plan.progressPercent === 'number'
    ? plan.progressPercent
    : total > 0
      ? Math.round((done / total) * 100)
      : 0;
  const complexityLabel =
    plan.complexity === 'development'
      ? 'Development'
      : plan.complexity === 'compound'
        ? 'Multi-Step'
        : 'Task Plan';

  return (
    <div className="mb-2.5 p-3 rounded-xl bg-white/[0.04] border border-[var(--vsmart-line)]/85">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-semibold text-[var(--vsmart-accent-text)] truncate">{complexityLabel}</span>
          {plan.activeProject && (
            <span className="text-[10px] font-mono vsmart-text-muted truncate">· {plan.activeProject}</span>
          )}
        </div>
        <span className="text-[10.5px] text-slate-300 font-mono tabular-nums shrink-0">
          {done}/{total} ({pct}%) · {plan.status}
        </span>
      </div>
      <div className="mb-2 h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            plan.status === 'failed'
              ? 'bg-gradient-to-r from-rose-500 to-amber-400'
              : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {(plan.currentApp || plan.recoveredCount) && (
        <div className="flex items-center justify-between gap-2 mb-1.5 text-[10px] text-slate-400 font-mono">
          <span className="truncate">{plan.currentApp ? `Active: ${plan.currentApp}` : ''}</span>
          {plan.recoveredCount ? (
            <span className="text-amber-300 shrink-0">Recovered: {plan.recoveredCount}</span>
          ) : null}
        </div>
      )}
      <ol className="space-y-1.5">
        {plan.steps.map((step, i) => (
          <li key={step.id} className="flex items-start gap-2 text-xs">
            {step.status === 'verified' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
            ) : step.status === 'running' ? (
              <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin mt-0.5 shrink-0" />
            ) : step.status === 'failed' || step.status === 'cancelled' ? (
              <XCircle className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" />
            ) : step.status === 'awaiting_confirmation' ? (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
            ) : (
              <Clock className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-slate-100 truncate">
                  {i + 1}. {step.title}
                </span>
                {step.appOrTool && (
                  <span className="text-[9.5px] font-mono text-cyan-300/75 shrink-0">
                    {step.appOrTool}
                  </span>
                )}
              </div>
              {step.detail && <p className="text-slate-400 mt-0.5 truncate">{step.detail}</p>}
              {step.status === 'failed' && step.errorDiagnosis && (
                <p className="text-[10.5px] text-amber-300/90 mt-0.5 line-clamp-2">
                  Recovery: {step.errorDiagnosis}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
