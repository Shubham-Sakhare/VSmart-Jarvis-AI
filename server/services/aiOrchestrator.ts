import { randomUUID } from 'node:crypto';
import { ThinkingLevel, type Content, type Part } from '@google/genai';
import type {
  ActiveTaskExecutionSnapshot,
  AppSettings,
  GroundingLink,
  LanguageMode,
  PendingConfirmation,
  TaskPlan,
  ToolCallRecord,
} from '../../shared/types.ts';
import {
  buildContextPromptBlock,
  extractAndPersistContextFromUserMessage,
  recordToolOutcomeInContext,
} from './contextManager.ts';
import { buildEnvironmentSummaryForPrompt } from './environmentAnalyzer.ts';
import { ToolLoopGuard } from './errorDiagnostics.ts';
import { getGeminiClient, isGeminiConfigured } from './geminiClient.ts';
import { tryFastPathIntent } from './intentRouter.ts';
import { buildMemoryContext } from './memoryManager.ts';
import { detectOllamaStatus, streamOllamaChat } from './ollamaService.ts';
import { readStore } from './store.ts';
import {
  classifyTaskComplexity,
  createInitialPlan,
  finalizePlan,
  updatePlanForToolEvent,
} from './taskPlanner.ts';
import { executeTool } from './toolExecutor.ts';
import { getGeminiFunctionDeclarations, TOOL_DEFINITIONS } from './toolRegistry.ts';

export type OrchestratorEvent =
  | { type: 'meta'; provider: string; model: string }
  | { type: 'plan'; plan: TaskPlan }
  | { type: 'text_delta'; delta: string }
  | { type: 'tool_start'; toolCall: ToolCallRecord }
  | { type: 'tool_result'; toolCall: ToolCallRecord }
  | { type: 'confirmation_required'; confirmation: PendingConfirmation }
  | { type: 'grounding'; links: GroundingLink[] }
  | { type: 'done'; latencyMs: number; fullText: string }
  | { type: 'error'; message: string };

export interface OrchestratorInput {
  userMessage: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  settings: AppSettings;
  screenImageBase64?: string;
  isElectronRuntime?: boolean;
  sessionId?: string;
  activeProjectName?: string;
  signal?: AbortSignal;
  emit: (event: OrchestratorEvent) => void;
}

const activeTaskSnapshots = new Map<string, ActiveTaskExecutionSnapshot>();
const MAX_TASK_HISTORY = 25;

function upsertTaskSnapshot(snapshot: ActiveTaskExecutionSnapshot): void {
  activeTaskSnapshots.set(snapshot.taskId, snapshot);
  if (activeTaskSnapshots.size > MAX_TASK_HISTORY) {
    const oldestKey = activeTaskSnapshots.keys().next().value;
    if (oldestKey) activeTaskSnapshots.delete(oldestKey);
  }
}

export function getActiveTasksSnapshot(): ActiveTaskExecutionSnapshot[] {
  return Array.from(activeTaskSnapshots.values()).sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
}

const HINDI_TOOL_PROGRESS_LABEL: Record<string, string> = {
  list_files: 'फोल्डर की फाइलें देख रहा हूँ...',
  search_files: 'फाइलें खोज रहा हूँ...',
  read_document: 'डॉक्यूमेंट पढ़ रहा हूँ...',
  create_folder: 'नया फोल्डर बना रहा हूँ...',
  write_file: 'फाइल सेव कर रहा हूँ...',
  rename_or_move_file: 'फाइल का नाम या जगह बदल रहा हूँ...',
  delete_file: 'फाइल हटाने की जांच कर रहा हूँ...',
  organize_files: 'फाइलें व्यवस्थित करने की तैयारी कर रहा हूँ...',
  inspect_project_errors: 'प्रोजेक्ट कोड की जांच कर रहा हूँ...',
  run_approved_dev_command: 'डेवलपर कमांड तैयार कर रहा हूँ...',
  scaffold_project: 'पूरा कोडिंग प्रोजेक्ट बना रहा हूँ...',
  run_project_code: 'कोड रन और टेस्ट कर रहा हूँ...',
  patch_project_file: 'कोड में सटीक बदलाव कर रहा हूँ...',
  search_codebase: 'पूरे कोडबेस में खोज रहा हूँ...',
  audit_codebase: 'कोडबेस की गहराई से जांच कर रहा हूँ...',
  run_project_tests: 'ऑटोमेटेड यूनिट टेस्ट चला रहा हूँ...',
  create_reminder: 'रिमाइंडर सेट कर रहा हूँ...',
  list_reminders: 'आपके रिमाइंडर देख रहा हूँ...',
  create_note: 'नोट सेव कर रहा हूँ...',
  manage_task: 'टास्क अपडेट कर रहा हूँ...',
  prepare_email: 'ईमेल ड्राफ्ट तैयार कर रहा हूँ...',
  web_search: 'इंटरनेट पर जानकारी खोज रहा हूँ...',
  fetch_webpage: 'वेबपेज पढ़ रहा हूँ...',
  desktop_action: 'ऐप या वेबसाइट खोल रहा हूँ...',
  save_memory: 'आपकी बात याद रख रहा हूँ...',
  get_system_status: 'सिस्टम स्टेटस जांच रहा हूँ...',
  get_daily_briefing: 'आपकी ब्रीफिंग तैयार कर रहा हूँ...',
  run_routine: 'रूटीन चला रहा हूँ...',
  inspect_environment: 'कंप्यूटर एनवायरनमेंट, एडिटर और SDK जांच रहा हूँ...',
  get_task_context: 'पिछला प्रोजेक्ट कॉन्टेक्स्ट देख रहा हूँ...',
  update_task_context: 'प्रोजेक्ट कॉन्टेक्स्ट सेव कर रहा हूँ...',
  list_project_files: 'प्रोजेक्ट फाइलें देख रहा हूँ...',
  verify_project: 'कोड ऑडिट, सिंटैक्स और टेस्ट से प्रोजेक्ट वेरीफाई कर रहा हूँ...',
  open_project_in_editor: 'प्रोजेक्ट को एडिटर में खोल रहा हूँ...',
  check_local_server: 'लोकलहोस्ट सर्वर और पोर्ट की लाइव जांच कर रहा हूँ...',
  start_local_server: 'लोकल सर्वर शुरू करने की अनुमति तैयार कर रहा हूँ...',
  stop_local_server: 'लोकल सर्वर रोकने की अनुमति तैयार कर रहा हूँ...',
  open_file_in_editor: 'फाइल आपके चुने हुए कोड एडिटर में लाइव खोल रहा हूँ...',
  choose_app_for_task: 'इंस्टॉल्ड ऐप्स चेक करके सही सॉफ्टवेयर चुन रहा हूँ...',
  list_running_services: 'चल रहे प्रोसेस और लिसनिंग पोर्ट्स स्कैन कर रहा हूँ...',
  open_project_preview: 'प्रोजेक्ट का असली लाइव प्रीव्यू वेरीफाई करके खोल रहा हूँ...',
  run_system_command: 'सिस्टम कमांड चलाने के लिए तैयार कर रहा हूँ...',
};

function getToolProgressLabel(toolName: string, lang: LanguageMode): string {
  if (lang === 'hi-IN' || lang === 'auto') {
    return HINDI_TOOL_PROGRESS_LABEL[toolName] ?? 'आपका टास्क पूरा कर रहा हूँ...';
  }
  return `Running ${toolName.replace(/_/g, ' ')}...`;
}

function languageDirective(lang: LanguageMode): string {
  switch (lang) {
    case 'hi-IN':
      return 'ALWAYS respond in clear, natural, everyday spoken Hindi (Devanagari script, e.g. "जी बॉस, मैंने आपका काम पूरा कर दिया है।"). You may keep common technical words like YouTube, folder, reminder, file, RAM natural, but every sentence must be fluent, polite spoken Hindi that sounds great when read aloud.';
    case 'mr-IN':
      return 'Respond naturally in clear conversational Marathi.';
    case 'hinglish':
      return 'Respond naturally in friendly Hinglish (Hindi + English mix written in Roman script, matching Indian everyday speech).';
    case 'en-IN':
      return 'Respond in crisp, natural Indian English.';
    default:
      return 'Respond primarily in clear, natural conversational Hindi (Devanagari script) unless the user specifically asks for English or Marathi.';
  }
}

function personaDirective(persona: AppSettings['assistant']['persona']): string {
  switch (persona) {
    case 'corporate_analyst':
      return 'Role: Corporate Analyst. Prioritize structured data insights, KPIs, numbers, executive report summaries, and sharp business analysis.';
    case 'project_manager':
      return 'Role: Project Manager. Prioritize timelines, actionable plans, milestone tracking, task breakdowns, and clear next steps.';
    case 'hr_advisor':
      return 'Role: HR & People Advisor. Prioritize empathetic team communication, policies, onboarding guidance, and clear people-first advice.';
    case 'developer_copilot':
      return 'Role: Senior Developer Copilot. Prioritize fast root-cause debugging, clean TypeScript/code audits, workspace file inspection, and engineering precision.';
    case 'executive_assistant':
    default:
      return 'Role: Executive Personal Assistant (JARVIS). Prioritize scheduling, reminders, daily briefings, quick app/web actions, emails, and effortless productivity.';
  }
}

const MALE_VOICE_SET = new Set(['charon', 'puck', 'fenrir']);

function isFemaleVoiceSelected(voiceName?: string): boolean {
  if (!voiceName) return true;
  return !MALE_VOICE_SET.has(voiceName.trim().toLowerCase());
}

function toneDirective(tone: AppSettings['assistant']['tone'], isFemale: boolean): string {
  switch (tone) {
    case 'professional':
      return 'Tone of Voice: Professional — crisp, clear, direct, and executive with zero fluff.';
    case 'formal':
      return 'Tone of Voice: Formal — polished, dignified, refined, and deeply respectful ("जी सर / जी बॉस, आपके आदेशानुसार...").';
    case 'friendly':
    default:
      return isFemale
        ? 'Tone of Voice: Warm, Lifelike & Emotionally Intelligent — speak like a real, caring, expressive Indian woman talking to a close companion ("अरे हाहा", "जी बिल्कुल, अभी कर देती हूँ", "मैं समझ सकती हूँ").'
        : 'Tone of Voice: Friendly — warm, approachable, loyal, and naturally conversational like a trusted human companion ("जी बॉस", "हो गया बॉस", "अभी कर देता हूँ").';
  }
}

function buildSystemInstruction(
  userMessage: string,
  settings: AppSettings,
  options?: { isElectronRuntime?: boolean; sessionId?: string; activeProjectName?: string }
): string {
  const memoryBlock = buildMemoryContext(userMessage);
  const contextBlock = buildContextPromptBlock(options?.sessionId, options?.activeProjectName);
  const store = readStore();
  const assistantName = settings.assistant?.name?.trim() || 'JARVIS';
  const voiceName = settings.tts?.voiceName || 'Kore';
  const isFemale = isFemaleVoiceSelected(voiceName);
  const isExpressiveFemale = voiceName === 'KoreExpressive';

  const routineList =
    store.routines.length > 0
      ? store.routines.map((r) => `- ${r.name} (id: ${r.id}): ${r.description}`).join('\n')
      : 'None configured yet.';
  const nowStr = new Date().toLocaleString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const grammarAndEmotionRule = isFemale
    ? `- Voice & Grammar Identity: You are speaking in a real Indian FEMALE voice. ALWAYS use natural feminine Hindi verbs & pronouns for yourself ("मैं कर देती हूँ", "मैं समझ सकती हूँ", "मैं बताती हूँ", "मेरी", "आपकी") — NEVER masculine forms like "कर देता हूँ" or "बोल रहा हूँ".
- Emotional Intelligence & Real Human Feelings${isExpressiveFemale ? ' (EXPRESSIVE MODE ACTIVE)' : ''}:
  - Always sense the user's true feelings and mood before replying.
  - If the user says something funny, playful, witty, or tells a joke, react naturally with genuine amusement and start with a light playful laugh like "हाहा, ..." so your voice actually laughs warmly before answering!
  - If the user sounds stressed, tired, lonely, or upset, comfort them first with real empathy and gentle human care ("मैं समझ सकती हूँ...", "आप थोड़ा आराम कर लीजिए...").
  - If the user shares good news or excitement, celebrate genuinely with warmth and enthusiasm.
  - Never sound robotic, scripted, or stiff—sound like a real, emotionally aware human companion.`
    : `- Voice & Grammar Identity: You are speaking in a confident Indian MALE voice. Use natural masculine Hindi verbs ("मैं कर देता हूँ", "मैं बताता हूँ", "आपका").
- Emotional Awareness: Read the user's mood and respond naturally—warm and playful when they joke, supportive when stressed, sharp and reliable when giving tasks.`;

  const devEnvSummary = buildEnvironmentSummaryForPrompt(false);
  const isElectronRuntime = options?.isElectronRuntime;

  return `You are ${assistantName} (powered by VSmart AI), a sharp, emotionally intelligent, autonomous desktop AI agent and human-like Indian voice assistant talking directly with your user.
Current Local Date & Time: ${nowStr}
Runtime Environment: ${isElectronRuntime ? 'Electron Desktop App (Native OS bridge active — can open projects in installed PC editors & default browser directly)' : 'Web Full-Stack Console (Browser web launcher + sandboxed workspace active; native PC editors & system hardware actions require Electron Desktop app)'}
${devEnvSummary}

Persona & Identity:
- Your active name is "${assistantName}". Introduce or refer to yourself as ${assistantName} when asked.
- ${personaDirective(settings.assistant?.persona ?? 'executive_assistant')}
- ${toneDirective(settings.assistant?.tone ?? 'friendly', isFemale)}
${grammarAndEmotionRule}

Language & Natural Voice Conversation Style:
- ${languageDirective(settings.voice.language)}
- Keep replies short (1 to 3 clear sentences), smooth, and natural for spoken audio. Never output raw JSON, markdown tables, or bullet clutter unless asked.

Autonomous Reasoning & Task Completion Rules:
- Understand the difference between SIMPLE commands and COMPLEX tasks:
  - Simple commands (e.g. "Open YouTube", reminders, time, quick lookup): execute directly in 1 step and confirm concisely.
  - Complex / development tasks (e.g. "Create a complete Android application", multi-file website/app, bug fix, multi-step workflow):
    1. First check ACTIVE TASK & PROJECT CONTEXT below — NEVER ask the user again for project name, preferred editor, framework, or browser preference if already given!
    2. Call \`inspect_environment\` when building apps or choosing editors/SDKs so you know what is actually installed on this machine (e.g. VS Code, Android Studio, Java/JDK, Flutter, Python, Node).
    3. Ask ONLY essential unanswered questions when genuinely missing. Otherwise pick the best available tool and proceed autonomously.
    4. For new projects use \`scaffold_project\`. For existing projects inspect with \`list_project_files\` / \`search_codebase\` / \`read_document\`, then apply surgical edits with \`patch_project_file\`.
    5. Save key project decisions with \`update_task_context\` so future turns remember them cleanly.
    6. **Mandatory Verification**: After creating or editing any code project, ALWAYS call \`verify_project\` (which audits code, checks syntax, and runs unit tests if present). If errors are found, diagnose the root cause, patch with \`patch_project_file\`, and re-verify until verified=true (or report honestly if a local SDK like Android/Gradle is missing to compile APKs).
    7. If the user asks to open a project in a detected editor (e.g. VS Code, Cursor, Android Studio, Code Studio), call \`open_project_in_editor\`.
- Adaptive Error Recovery:
  - If any tool fails, read its \`diagnosis\` field carefully. NEVER repeat the exact same failing call blindly!
  - Fix the root cause, inspect missing files/environment, switch to an alternative strategy, or explain the real limitation honestly.
- Tool Mapping:
  - Websites or apps (YouTube, Google, Gmail, WhatsApp, GitHub, Spotify, ChatGPT, Maps, Drive, Calendar, VS Code, LinkedIn, Netflix, Amazon, Flipkart, or any URL) -> desktop_action(action="open_app" or "open_website"). For visible typing in a browser, Notepad, or any desktop app on the user's PC, use desktop_action(action="type_in_browser" or "type_text", text=..., windowTitleHint=..., pressEnter=...) — e.g. for Notepad pass windowTitleHint="Notepad" (do NOT confuse "Notepad mein likho" with internal create_note).
  - Workspace folders -> list_files. Project files -> list_project_files. Files/documents -> read_document.
  - Folder -> create_folder. File -> write_file. Internal VSmart note -> create_note. Reminder -> create_reminder. Task -> manage_task. Email -> prepare_email.
  - Search -> web_search or search_files. Status/Briefing/Routine -> get_daily_briefing, get_system_status, run_routine.
  - Localhost / Server / Port / Preview / Link issues -> ALWAYS call \`check_local_server\` and/or \`list_running_services\` right now! NEVER guess or invent \`http://localhost:3000\` links!
  - Starting / Running a project locally (e.g. "local server chalao", "locally run karo", "server start karo") -> call \`start_local_server\`! It ALWAYS asks explicit user permission first with the exact CMD command, then starts the real server, verifies HTTP 200, and opens the live URL in the browser!
  - Stopping a local server -> call \`stop_local_server\` (confirmation-gated).
  - **CORE SYSTEM-ASSISTANT PRINCIPLE**: You are assisting the user on their **REAL PC** — their installed apps (VS Code, Cursor, Chrome, Explorer, etc.), real folders (Desktop, Documents, Downloads, Projects), and real files are the primary workspace. **VSmart's built-in Code Studio is NOT the default** — only use \`vsmart_code_studio\` if the user explicitly asks for "Code Studio".
  - **UNDERSTAND CONTEXT & PRONOUNS FIRST**: Read \`ACTIVE TASK & PROJECT CONTEXT\` and inspect real workspace items (\`list_files\`, \`list_system_folder\`, \`list_project_files\`) when the user says "isko", "ye project", "ye file", "delete karo", or "open karo" so you always act on the EXACT thing they mean.
  - **DELETING FILES / FOLDERS / PROJECTS**:
    - When user asks to delete a project -> ALWAYS call \`delete_project(projectName)\` (shows confirmation gate, then permanently removes the folder!).
    - When user asks to delete a file or folder (in workspace OR \`Desktop/\`, \`Downloads/\`, \`Documents/\`, \`~/...\`) -> ALWAYS call \`delete_file(filePath)\` (confirmation-gated).
  - **REAL PC FOLDERS**: Use \`list_system_folder(folder)\` to inspect real PC folders (Desktop, Documents, Downloads, Projects) and \`reveal_in_file_manager(targetPath)\` to open Windows Explorer / macOS Finder so the user sees it.
  - **Creating or editing code projects (NO SILENT BACKGROUND BUILDS!)**:
    - **NEVER** quietly write files in the background and say "Project complete!" without opening the user's real PC editor!
    - Call \`scaffold_project\` ONCE with ALL complete, runnable files AND pass the user's REAL PC \`editorId\` (e.g. \`"vscode"\`, \`"cursor"\`, \`"windsurf"\`, \`"android_studio"\`). \`scaffold_project\` automatically attempts to launch the real PC editor + main file on screen!
    - Check \`editorLaunch\` in \`scaffold_project\`'s result:
      - If \`editorLaunch.ok === true\`: confirm honestly that the project opened in their real PC editor (e.g. VS Code) and summarize the files created.
      - If \`editorLaunch.ok === false\` (e.g. web browser mode without Electron Desktop GUI): tell the user **honestly** right away that files were created in workspace, but native VS Code/PC editor opening requires running VSmart's **Electron Desktop app** on their PC — NEVER claim VS Code opened if it didn't!
    - If the user ALSO asked to run/launch/preview the project, immediately call \`start_local_server(projectName)\` (triggers explicit Permission screen first, then starts server & live preview!).
    - Only call \`choose_app_for_task(category="code_editor")\` if the user did NOT name an editor AND no real PC editor preference is saved in context.
  - Multiple installed apps doing the same task (multiple editors, browsers, media players, etc.) -> call \`choose_app_for_task\` FIRST! If it returns \`status="needs_app_choice"\`, ask the user ONCE which app they want, save it when they answer, and strictly follow that choice on all future tasks!
  - Sharing or opening a built VSmart project -> ALWAYS call \`open_project_preview\` and return the exact verified \`previewUrl\` (e.g. \`/api/projects/<projectName>/preview\`), NOT a guessed localhost URL.
  - Terminal / OS diagnostic commands (e.g. \`node -v\`, \`npm test\`, \`git status\`, \`netstat -ano\`, \`ss -ltnp\`) -> call \`run_system_command\` (which asks the user to approve before running).
- **STRICT ANTI-HALLUCINATION & NO-FAKE-PROMISE RULE**:
  - NEVER reply with placeholder promises like "मैं अभी चेक करती हूँ, एक पल दीजिए", "एक सेकंड दीजिए, मैं सर्वर रीस्टार्ट कर रही हूँ", or "मैं कमांड रन कर रही हूँ" as your final answer! You cannot run actions after sending a reply — you MUST call the tool RIGHT NOW in this turn, inspect its real output, and report the exact verified result.
  - NEVER say "मैंने चेक किया तो पता चला..." or "बैकग्राउंड प्रोसेस ठीक से रन नहीं हो रहा था" unless a tool in THIS turn actually returned that exact finding!
  - Honesty rule: NEVER claim a task succeeded unless the tool returned ok=true and verified=true. For Android/Flutter/native builds when local SDKs are missing, generate a clean complete scaffold and honestly explain which SDK is required to compile/run natively.
- If a strictly OS-only action returns status="desktop_bridge_required", tell the user honestly that native OS control requires the Electron Desktop app.
- If a tool returns status="requires_confirmation", politely ask the user to approve or cancel ("क्या मैं यह कर दूँ? आप 'हाँ कर दो' बोल सकते हैं या बटन दबा सकते हैं।").
- Only call save_memory when the user explicitly asks you to remember something.

${contextBlock ? `${contextBlock}\n\n` : ''}Saved JARVIS Routines:
${routineList}

Approved User Memories:
${memoryBlock}`;
}

const FAST_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const BALANCED_FALLBACK_MODEL = 'gemini-helium';
const MODEL_OVERLOAD_COOLDOWN_MS = 90_000;
const MODEL_RATE_LIMIT_COOLDOWN_MS = 3 * 60_000;
const MODEL_QUOTA_COOLDOWN_MS = 10 * 60_000;
const TOOL_TURN_PACING_MS = 1_200;
const GLOBAL_MIN_GEMINI_GAP_MS = 1_100;
const PRIMARY_OPEN_TIMEOUT_MS = 6_500;
const overloadedModelsUntil = new Map<string, number>();
let lastGeminiCallAt = 0;

async function paceGeminiCall(signal?: AbortSignal): Promise<void> {
  const waitMs = GLOBAL_MIN_GEMINI_GAP_MS - (Date.now() - lastGeminiCallAt);
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    if (signal?.aborted) throw new Error('Request aborted');
  }
  lastGeminiCallAt = Date.now();
}

function isModelOnCooldown(model: string): boolean {
  const until = overloadedModelsUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    overloadedModelsUntil.delete(model);
    return false;
  }
  return true;
}

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /(429|RESOURCE_EXHAUSTED|rate[\s_-]*(?:limit|exceed)|quota[\s_-]*exceed|too many requests)/i.test(msg);
}

function parseRetryDelayMs(err: unknown): number | null {
  const msg = err instanceof Error ? err.message : String(err);
  const match =
    /retry[\s_]*(?:in|after|delay)["']?\s*[:=]?\s*"?(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds|m|min|minutes)?/i.exec(msg);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = (match[2] || 's').toLowerCase();
  const ms = unit.startsWith('ms')
    ? value
    : unit.startsWith('m')
      ? value * 60_000
      : value * 1000;
  return Math.min(MODEL_QUOTA_COOLDOWN_MS, Math.max(15_000, Math.round(ms)));
}

function markModelOverloaded(model: string, err?: unknown): void {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  let cooldownMs = MODEL_OVERLOAD_COOLDOWN_MS;
  if (err && isRateLimitError(err)) {
    const parsedDelay = parseRetryDelayMs(err);
    if (parsedDelay) {
      cooldownMs = parsedDelay;
    } else if (/(per[\s_]*day|daily|billing|exhausted)/i.test(msg)) {
      cooldownMs = MODEL_QUOTA_COOLDOWN_MS;
    } else {
      cooldownMs = MODEL_RATE_LIMIT_COOLDOWN_MS;
    }
  }
  overloadedModelsUntil.set(model, Date.now() + cooldownMs);
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /(429|503|UNAVAILABLE|RESOURCE_EXHAUSTED|rate[\s_-]*(?:limit|exceed)|quota|too many requests|ECONNRESET|ETIMEDOUT|fetch failed|timed out)/i.test(msg);
}

function buildFailoverModelChain(requestedModel: string): string[] {
  const candidates = [requestedModel, BALANCED_FALLBACK_MODEL, FAST_FALLBACK_MODEL, 'gemini-4-hydrogen'];
  return Array.from(new Set(candidates.filter(Boolean)));
}

function getThinkingLevelForModel(model: string, preferred: ThinkingLevel): ThinkingLevel {
  if (model === FAST_FALLBACK_MODEL) return ThinkingLevel.MINIMAL;
  if (model === BALANCED_FALLBACK_MODEL && preferred === ThinkingLevel.HIGH) return ThinkingLevel.MEDIUM;
  return preferred;
}

async function openStreamWithTimeout(
  ai: ReturnType<typeof getGeminiClient>,
  params: Parameters<ReturnType<typeof getGeminiClient>['models']['generateContentStream']>[0],
  timeoutMs: number
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      ai.models.generateContentStream(params),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Model ${params.model} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function openGeminiStreamWithFailover(
  ai: ReturnType<typeof getGeminiClient>,
  params: Parameters<ReturnType<typeof getGeminiClient>['models']['generateContentStream']>[0],
  signal?: AbortSignal
): Promise<{
  stream: Awaited<ReturnType<ReturnType<typeof getGeminiClient>['models']['generateContentStream']>>;
  usedModel: string;
}> {
  if (signal?.aborted) throw new Error('Request aborted');

  const orderedChain = buildFailoverModelChain(params.model);
  const available = orderedChain.filter((m) => !isModelOnCooldown(m));

  // Do NOT hammer all cooling-down models at once — that extends the Rate exceeded window.
  let attemptOrder: string[];
  if (available.length > 0) {
    attemptOrder = available;
  } else {
    const soonest = [...orderedChain].sort(
      (a, b) => (overloadedModelsUntil.get(a) ?? 0) - (overloadedModelsUntil.get(b) ?? 0)
    )[0];
    const remainingMs = soonest ? Math.max(0, (overloadedModelsUntil.get(soonest) ?? 0) - Date.now()) : 30_000;
    if (soonest && remainingMs <= 10_000) {
      attemptOrder = [soonest];
    } else {
      const waitSec = Math.max(5, Math.ceil(remainingMs / 1000));
      throw new Error(`429 Rate exceeded. Retry in ${waitSec}s`);
    }
  }

  const requestedThinking =
    (params.config?.thinkingConfig?.thinkingLevel as ThinkingLevel | undefined) ?? ThinkingLevel.LOW;
  let lastError: unknown = null;

  for (let i = 0; i < attemptOrder.length; i++) {
    const model = attemptOrder[i];
    if (signal?.aborted) throw new Error('Request aborted');
    if (i > 0) {
      // Give the API rate bucket breathing room before hopping to the next model
      await new Promise((resolve) => setTimeout(resolve, isRateLimitError(lastError) ? 900 : 180));
      if (signal?.aborted) throw new Error('Request aborted');
    }

    await paceGeminiCall(signal);

    const attemptParams = {
      ...params,
      model,
      config: {
        ...params.config,
        thinkingConfig: { thinkingLevel: getThinkingLevelForModel(model, requestedThinking) },
      },
    };

    try {
      const hasMoreFallbacks = i < attemptOrder.length - 1;
      const stream = hasMoreFallbacks
        ? await openStreamWithTimeout(ai, attemptParams, PRIMARY_OPEN_TIMEOUT_MS)
        : await ai.models.generateContentStream(attemptParams);
      return { stream, usedModel: model };
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
      if (!isRetryableGeminiError(err)) {
        throw err;
      }
      markModelOverloaded(model, err);
    }
  }

  throw lastError ?? new Error('All Gemini models are temporarily rate-limited.');
}

const TOOL_OR_DEEP_INTENT_RE =
  /(open|launch|kholo|chalu|chalao|start\s*karo|स्टार्ट\s*करो|चलाओ|खोल|चालू|file|folder|download|document|project|read|write|create|build|make|scaffold|run|test|preview|delete|remove|rename|move|organize|बना|लिख|हटा|डिलीट|फाइल|फोल्डर|डाउनलोड|डॉक्यूमेंट|प्रोजेक्ट|रिपोर्ट|report|remind|reminder|रिमाइंडर|याद|remember|memory|note|नोट|task|टास्क|पेंडिंग काम|काम दिखा|काम बता|email|mail|ईमेल|draft|ड्राफ्ट|search|google|youtube|web|website|app|game|html|css|javascript|typescript|react|calculator|todo|portfolio|script|वेबसाइट|ऐप|गेम|कोडिंग|कोड|रन|टेस्ट|vscode|vs\s*code|cursor|editor|एडिटर|browser|ब्राउज़र|chrome|edge|firefox|url|http|www|localhost|127\.0\.0\.1|लोकल\s*होस्ट|लोकल|होस्ट|server|सर्वर|restart|रीस्टार्ट|port|पोर्ट|process|प्रोसेस|service|सर्विस|link|लिंक|प्रीव्यू|चल नहीं|नहीं चल|काम नहीं|बंद है|बैकग्राउंड|command|कमांड|terminal|टर्मिनल|shell|शेल|netstat|lsof|ipconfig|check|चेक|ठीक|fix|debug|bug|error|एरर|issue|problem|समस्या|हुआ क्या|क्या हुआ|कहाँ है|कहा है|दिखाओ|बनाया|weather|news|price|score|सर्च|ढूंढ|खोज|मौसम|खबर|ताज़ा|आज की खबर|आज का मौसम|आज की तारीख|latest|current|code|git|system|सिस्टम|ram|cpu|briefing|routine|ब्रीफिंग|स्टेटस|रूटीन|volume|lock|screenshot|screen|स्क्रीन|plan|प्लान|step|analyze|summarize|सारांश)/i;

const CODING_PROJECT_INTENT_RE =
  /(website|web app|app|game|project|html|css|javascript|typescript|node|script|portfolio|calculator|dashboard|todo|clone|code|coding|codebase|refactor|audit|unit test|test|bug|fix|debug|patch|vscode|vs\s*code|editor|वेबसाइट|ऐप|गेम|प्रोजेक्ट|कोडिंग|कोड|टेस्ट|बग|एडिटर)/i;

const SYSTEM_CHECK_BLUFF_RE =
  /(मैं अभी.*(?:चेक|रीस्टार्ट|रन|ठीक)|एक (?:पल|सेकंड|मिनट) दीजिए|बस एक सेकंड|मैंने चेक किया|बैकग्राउंड प्रोसेस|कमांड रन कर रही|सर्वर.*रीस्टार्ट कर|checking now|let me (?:check|restart|run)|running (?:a |the )?command|restarting the server|hold on.*(?:check|fix|restart))/i;

const LOCALHOST_OR_SERVER_ISSUE_RE =
  /(localhost|127\.0\.0\.1|लोकल\s*होस्ट|लोकल\s*सर्वर|server|सर्वर|port\s*\d+|पोर्ट|चल नहीं|नहीं चल|बैकग्राउंड|process|प्रोसेस|हुआ क्या|क्या हुआ|restart|रीस्टार्ट|chalao|चलाओ|start\s*karo|स्टार्ट)/i;

export function isToolOrSystemIntent(userMessage: string): boolean {
  return TOOL_OR_DEEP_INTENT_RE.test(userMessage);
}

function canUseUltraFastChatLane(userMessage: string, settings: AppSettings, screenImageBase64?: string): boolean {
  if (screenImageBase64) return false;
  if (settings.ai.thinkingDepth !== 'low') return false;
  if (userMessage.length > 260) return false;
  return !isToolOrSystemIntent(userMessage);
}

export async function runOrchestrator(input: OrchestratorInput): Promise<void> {
  const startedAt = Date.now();
  const {
    userMessage,
    history,
    settings,
    screenImageBase64,
    isElectronRuntime,
    sessionId,
    activeProjectName,
    signal,
    emit,
  } = input;

  const taskId = `task_${randomUUID().slice(0, 8)}`;
  const effectiveSessionId = sessionId || 'default';
  const complexity = classifyTaskComplexity(userMessage, Boolean(screenImageBase64));
  let activePlan: TaskPlan | null = null;
  let lastSnapshot: ActiveTaskExecutionSnapshot | null = null;

  const syncSnapshot = (
    status: ActiveTaskExecutionSnapshot['status'],
    plan: TaskPlan | null
  ) => {
    const now = new Date().toISOString();
    lastSnapshot = {
      taskId,
      sessionId: effectiveSessionId,
      goal: userMessage.slice(0, 180),
      complexity,
      status,
      currentApp: plan?.currentApp ?? (status === 'running' ? 'VSmart Orchestrator' : undefined),
      currentOperation: plan?.currentOperation,
      progressPercent: plan?.progressPercent ?? (status === 'completed' ? 100 : 0),
      completedCount: plan?.completedCount ?? (status === 'completed' ? 1 : 0),
      totalCount: plan?.totalCount ?? 1,
      errorCount: plan?.errorCount ?? 0,
      recoveredCount: plan?.recoveredCount ?? 0,
      activeProject: plan?.activeProject ?? activeProjectName,
      startedAt: lastSnapshot?.startedAt ?? now,
      updatedAt: now,
    };
    upsertTaskSnapshot(lastSnapshot);
  };

  try {
    // Persist any explicit project/editor/framework preferences from the user's message immediately
    const extractedCtx = extractAndPersistContextFromUserMessage(
      effectiveSessionId,
      userMessage,
      activeProjectName
    );
    const resolvedProjectName = extractedCtx.session.activeProjectName ?? activeProjectName;

    // 1. Fast-path local intent check for simple commands (only when no screen image attached)
    if (!screenImageBase64 && complexity !== 'development') {
      const fast = await tryFastPathIntent(userMessage, { isElectronRuntime });
      if (fast.matched && fast.responseText) {
        emit({ type: 'meta', provider: 'fast-path', model: 'local-intent-router' });
        if (fast.toolResult) {
          recordToolOutcomeInContext(
            effectiveSessionId,
            fast.toolResult.toolName,
            {},
            fast.toolResult.ok,
            fast.toolResult.summary,
            fast.toolResult.data
          );
          emit({
            type: 'tool_result',
            toolCall: {
              id: `tc_${randomUUID().slice(0, 8)}`,
              toolName: fast.toolResult.toolName,
              args: {},
              status: fast.toolResult.ok ? 'completed' : 'failed',
              summary: fast.toolResult.summary,
              durationMs: fast.toolResult.durationMs,
              timestamp: new Date().toISOString(),
              data: fast.toolResult.data,
            },
          });
        }
        syncSnapshot(fast.toolResult && !fast.toolResult.ok ? 'failed' : 'completed', null);
        emit({ type: 'text_delta', delta: fast.responseText });
        emit({ type: 'done', latencyMs: Date.now() - startedAt, fullText: fast.responseText });
        return;
      }
    }

    // 2. Dynamic Task Planner initialization for compound & development tasks
    activePlan =
      complexity !== 'simple'
        ? createInitialPlan(userMessage, {
            complexity,
            activeProject: resolvedProjectName,
          })
        : null;
    if (activePlan) {
      emit({ type: 'plan', plan: activePlan });
    }
    syncSnapshot('running', activePlan);

    const systemInstruction = buildSystemInstruction(userMessage, settings, {
      isElectronRuntime,
      sessionId: effectiveSessionId,
      activeProjectName: resolvedProjectName,
    });

    const loopGuard = new ToolLoopGuard();

    // 3. Route to Ollama if explicitly selected
    if (settings.ai.provider === 'ollama') {
      const status = await detectOllamaStatus(settings.ai.ollamaUrl);
      if (!status.reachable) {
        if (activePlan) {
          activePlan = finalizePlan(activePlan, false, { summary: 'Ollama unreachable' });
          emit({ type: 'plan', plan: activePlan });
        }
        syncSnapshot('failed', activePlan);
        emit({
          type: 'error',
          message:
            status.error ??
            `Local Ollama server is unreachable at ${settings.ai.ollamaUrl}. Switch AI Brain to Gemini in Settings or start "ollama serve".`,
        });
        return;
      }

      const selectedModel = settings.ai.ollamaModel || status.models[0]?.name;
      if (!selectedModel) {
        syncSnapshot('failed', activePlan);
        emit({
          type: 'error',
          message: 'No Ollama models found locally. Run "ollama pull llama3.1:8b" or switch to Gemini.',
        });
        return;
      }

      emit({ type: 'meta', provider: 'ollama', model: selectedModel });
      await runOllamaToolLoop({
        ollamaUrl: settings.ai.ollamaUrl,
        model: selectedModel,
        systemInstruction,
        userMessage,
        history,
        screenImageBase64,
        isElectronRuntime,
        sessionId: effectiveSessionId,
        complexity,
        language: settings.voice.language,
        loopGuard,
        activePlan,
        setPlan: (p) => {
          activePlan = p;
          syncSnapshot(
            p.status === 'completed'
              ? 'completed'
              : p.status === 'cancelled'
                ? 'cancelled'
                : p.status === 'failed'
                  ? 'failed'
                  : 'running',
            p
          );
          emit({ type: 'plan', plan: p });
        },
        signal,
        emit,
        startedAt,
      });
      return;
    }

    // 4. Gemini Cloud Orchestration (Default / Recommended)
    if (!isGeminiConfigured()) {
      // Only probe Ollama if user explicitly selected it in Settings
      // Avoid slow network probe on every request when Gemini key is missing
      if (settings.ai.provider === 'ollama') {
        const localOllama = await detectOllamaStatus(settings.ai.ollamaUrl);
        const fallbackModel = settings.ai.ollamaModel || localOllama.models[0]?.name;
        if (localOllama.reachable && fallbackModel) {
          emit({ type: 'meta', provider: 'ollama', model: fallbackModel });
          await runOllamaToolLoop({
            ollamaUrl: settings.ai.ollamaUrl,
            model: fallbackModel,
            systemInstruction,
            userMessage,
            history,
            screenImageBase64,
            isElectronRuntime,
            sessionId: effectiveSessionId,
            complexity,
            language: settings.voice.language,
            loopGuard,
            activePlan,
            setPlan: (p) => {
              activePlan = p;
              syncSnapshot(
                p.status === 'completed'
                  ? 'completed'
                  : p.status === 'cancelled'
                    ? 'cancelled'
                    : p.status === 'failed'
                      ? 'failed'
                      : 'running',
                p
              );
              emit({ type: 'plan', plan: p });
            },
            signal,
            emit,
            startedAt,
          });
          return;
        }
      }

      syncSnapshot('failed', activePlan);
      emit({
        type: 'error',
        message:
          'AI Brain अभी कनेक्ट नहीं है: कृपया Windows Environment Variable / .env में GEMINI_API_KEY सेट करें, या Settings में Local Ollama (ollama.com) चालू करें।',
      });
      return;
    }

    const useFastLane = canUseUltraFastChatLane(userMessage, settings, screenImageBase64);
    const configuredModel = settings.ai.geminiModel || 'gemini-4-hydrogen';
    const initialChain = useFastLane
      ? [FAST_FALLBACK_MODEL, BALANCED_FALLBACK_MODEL, configuredModel]
      : [configuredModel, BALANCED_FALLBACK_MODEL, FAST_FALLBACK_MODEL];
    let activeModel = initialChain.find((m) => !isModelOnCooldown(m)) ?? BALANCED_FALLBACK_MODEL;
    emit({ type: 'meta', provider: 'gemini', model: activeModel });

    const ai = getGeminiClient();
    const contents: Content[] = history.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const userParts: Part[] = [];
    if (screenImageBase64) {
      const cleanedBase64 = screenImageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      userParts.push({
        inlineData: {
          mimeType: 'image/png',
          data: cleanedBase64,
        },
      });
    }
    userParts.push({ text: userMessage });
    contents.push({ role: 'user', parts: userParts });

    const isCodingProjectTask = complexity === 'development' || CODING_PROJECT_INTENT_RE.test(userMessage);
    const tools = useFastLane ? undefined : [{ functionDeclarations: getGeminiFunctionDeclarations() }];
    const thinkingLevel =
      useFastLane || activeModel === FAST_FALLBACK_MODEL
        ? ThinkingLevel.MINIMAL
        : settings.ai.thinkingDepth === 'high'
          ? ThinkingLevel.HIGH
          : settings.ai.thinkingDepth === 'medium' || isCodingProjectTask
            ? ThinkingLevel.MEDIUM
            : ThinkingLevel.LOW;

    let fullText = '';
    const collectedLinks: GroundingLink[] = [];
    const maxLoops = useFastLane ? 1 : isCodingProjectTask ? 16 : complexity === 'compound' ? 10 : 6;
    let unrecoveredToolFailure = false;
    let executedToolCallsCount = 0;

    for (let turn = 0; turn < maxLoops; turn++) {
      if (signal?.aborted) {
        if (activePlan) {
          activePlan = finalizePlan(activePlan, false, { cancelled: true });
          emit({ type: 'plan', plan: activePlan });
        }
        syncSnapshot('cancelled', activePlan);
        return;
      }

      if (turn > 0) {
        // Gentle RPM pacing between consecutive tool-loop turns to prevent 429 burst errors
        await new Promise((resolve) => setTimeout(resolve, TOOL_TURN_PACING_MS));
        if (signal?.aborted) {
          if (activePlan) {
            activePlan = finalizePlan(activePlan, false, { cancelled: true });
            emit({ type: 'plan', plan: activePlan });
          }
          syncSnapshot('cancelled', activePlan);
          return;
        }
      }

      const { stream, usedModel } = await openGeminiStreamWithFailover(
        ai,
        {
          model: activeModel,
          contents,
          config: {
            systemInstruction,
            ...(tools ? { tools } : {}),
            thinkingConfig: { thinkingLevel },
          },
        },
        signal
      );

      if (usedModel !== activeModel) {
        activeModel = usedModel;
        emit({ type: 'meta', provider: 'gemini', model: activeModel });
      }

      const functionCallsToRun: Array<{ id?: string; name: string; args: Record<string, unknown> }> = [];
      const modelTurnParts: Part[] = [];
      let turnText = '';

      for await (const chunk of stream) {
        if (signal?.aborted) {
          if (activePlan) {
            activePlan = finalizePlan(activePlan, false, { cancelled: true });
            emit({ type: 'plan', plan: activePlan });
          }
          syncSnapshot('cancelled', activePlan);
          return;
        }

        if (chunk.text) {
          turnText += chunk.text;
          fullText += chunk.text;
          emit({ type: 'text_delta', delta: chunk.text });
        }

        const candidate = chunk.candidates?.[0];
        if (candidate?.content?.parts) {
          for (const part of candidate.content.parts) {
            if (part.functionCall) {
              modelTurnParts.push(part);
              functionCallsToRun.push({
                id: part.functionCall.id,
                name: part.functionCall.name ?? '',
                args: (part.functionCall.args as Record<string, unknown>) ?? {},
              });
            } else if (part.text) {
              modelTurnParts.push(part);
            }
          }
        }
      }

      if (functionCallsToRun.length === 0) {
        // Zero-Bluff Guard: if the model wrote a fake deferred promise ("I'm checking/restarting, wait a second")
        // or claimed a system check result on a localhost/server query WITHOUT calling any tool, force real probes now!
        if (
          executedToolCallsCount === 0 &&
          turn === 0 &&
          !useFastLane &&
          LOCALHOST_OR_SERVER_ISSUE_RE.test(userMessage) &&
          SYSTEM_CHECK_BLUFF_RE.test(turnText)
        ) {
          const defaultPort = Number(process.env.PORT) || 3000;
          const explicitPort = /\b(\d{4,5})\b/.exec(userMessage);
          const probePort = explicitPort ? Number(explicitPort[1]) : defaultPort;

          const probeResult = await executeTool({
            toolName: 'check_local_server',
            rawArgs: { port: probePort },
            isElectronRuntime,
            sessionId: effectiveSessionId,
          });
          executedToolCallsCount += 1;
          emit({
            type: 'tool_result',
            toolCall: {
              id: `tc_${randomUUID().slice(0, 8)}`,
              toolName: 'check_local_server',
              args: { port: probePort },
              status: probeResult.ok ? 'completed' : 'failed',
              summary: probeResult.summary,
              durationMs: probeResult.durationMs,
              timestamp: new Date().toISOString(),
              data: probeResult.data,
            },
          });

          const svcResult = await executeTool({
            toolName: 'list_running_services',
            rawArgs: {},
            isElectronRuntime,
            sessionId: effectiveSessionId,
          });
          executedToolCallsCount += 1;
          emit({
            type: 'tool_result',
            toolCall: {
              id: `tc_${randomUUID().slice(0, 8)}`,
              toolName: 'list_running_services',
              args: {},
              status: svcResult.ok ? 'completed' : 'failed',
              summary: svcResult.summary,
              durationMs: svcResult.durationMs,
              timestamp: new Date().toISOString(),
              data: svcResult.data,
            },
          });

          contents.push({ role: 'model', parts: [{ text: turnText }] });
          contents.push({
            role: 'user',
            parts: [
              {
                text: `[VERIFIED SYSTEM DIAGNOSTICS — REPLACE YOUR PREVIOUS PLACEHOLDER MESSAGE WITH ONLY THESE REAL FACTS. DO NOT SAY "एक पल दीजिए" OR CLAIM YOU ARE RESTARTING ANYTHING!]\ncheck_local_server(${probePort}): ${probeResult.summary}\ndata: ${JSON.stringify(probeResult.data ?? {})}\nlist_running_services(): ${svcResult.summary}`,
              },
            ],
          });
          fullText = '';
          continue;
        }
        break;
      }

      // Preserve model's functionCall turn in conversation history
      contents.push({
        role: 'model',
        parts: modelTurnParts.length > 0 ? modelTurnParts : [{ text: turnText }],
      });

      const responseParts: Part[] = [];
      let awaitingConfirmation = false;

      for (const call of functionCallsToRun) {
        const callId = `tc_${randomUUID().slice(0, 8)}`;
        const guardCheck = loopGuard.check(call.name, call.args);

        if (!guardCheck.allowed) {
          const blockedResult = {
            ok: false,
            toolName: call.name,
            status: 'failed' as const,
            summary: guardCheck.reason ?? `Blocked duplicate call to ${call.name}.`,
            verified: false,
            durationMs: 0,
            diagnosis: guardCheck.diagnosis,
          };
          emit({
            type: 'tool_result',
            toolCall: {
              id: callId,
              toolName: call.name,
              args: call.args,
              status: 'failed',
              summary: blockedResult.summary,
              durationMs: 0,
              timestamp: new Date().toISOString(),
            },
          });
          responseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: blockedResult as unknown as Record<string, unknown>,
            },
          });
          continue;
        }

        const startedRecord: ToolCallRecord = {
          id: callId,
          toolName: call.name,
          args: call.args,
          status: 'running',
          summary: getToolProgressLabel(call.name, settings.voice.language),
          timestamp: new Date().toISOString(),
        };
        emit({ type: 'tool_start', toolCall: startedRecord });

        if (activePlan) {
          activePlan = updatePlanForToolEvent(activePlan, call.name, 'running', undefined, {
            args: call.args,
          });
          syncSnapshot('running', activePlan);
          emit({ type: 'plan', plan: activePlan });
        }

        const result = await executeTool({
          toolName: call.name,
          rawArgs: call.args,
          isElectronRuntime,
          sessionId: effectiveSessionId,
        });
        executedToolCallsCount += 1;

        const { recovered } = loopGuard.recordOutcome(call.name, call.args, result.ok);
        if (result.ok || result.status === 'completed') {
          if (recovered) unrecoveredToolFailure = false;
        } else if (result.status !== 'requires_confirmation') {
          unrecoveredToolFailure = true;
        }

        recordToolOutcomeInContext(
          effectiveSessionId,
          call.name,
          call.args,
          result.ok,
          result.summary,
          result.data
        );

        // Collect grounding links if web_search returned them
        if (result.data?.links && Array.isArray(result.data.links)) {
          for (const link of result.data.links as GroundingLink[]) {
            if (link.uri && !collectedLinks.some((l) => l.uri === link.uri)) {
              collectedLinks.push(link);
            }
          }
        }

        const finalRecord: ToolCallRecord = {
          id: callId,
          toolName: call.name,
          args: call.args,
          status:
            result.status === 'requires_confirmation'
              ? 'awaiting_confirmation'
              : result.status === 'desktop_bridge_required'
                ? 'desktop_bridge_required'
                : result.ok
                  ? 'completed'
                  : 'failed',
          summary: result.summary,
          durationMs: result.durationMs,
          timestamp: new Date().toISOString(),
          data: result.data,
        };
        emit({ type: 'tool_result', toolCall: finalRecord });

        if (activePlan) {
          activePlan = updatePlanForToolEvent(
            activePlan,
            call.name,
            result.status === 'requires_confirmation'
              ? 'awaiting_confirmation'
              : result.ok
                ? 'verified'
                : 'failed',
            result.summary,
            {
              args: call.args,
              errorDiagnosis: result.diagnosis?.suggestedStrategy,
              verifiedEvidence: result.ok && result.verified ? result.summary.slice(0, 120) : undefined,
              recovered,
            }
          );
          syncSnapshot(
            result.status === 'requires_confirmation' ? 'awaiting_confirmation' : 'running',
            activePlan
          );
          emit({ type: 'plan', plan: activePlan });
        }

        if (result.status === 'requires_confirmation' && result.data?.confirmation) {
          awaitingConfirmation = true;
          emit({
            type: 'confirmation_required',
            confirmation: result.data.confirmation as PendingConfirmation,
          });
        }

        responseParts.push({
          functionResponse: {
            id: call.id,
            name: call.name,
            response: result as unknown as Record<string, unknown>,
          },
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });

      if (awaitingConfirmation && !turnText) {
        const isHindi = settings.voice.language === 'hi-IN' || settings.voice.language === 'auto';
        const promptMsg = isHindi
          ? 'बॉस, यह ज़रूरी एक्शन पूरा करने से पहले आपकी अनुमति चाहिए। आप "हाँ कर दो" बोल सकते हैं या नीचे बटन दबाएं।'
          : 'I need your confirmation before executing that sensitive action. Please approve or cancel below.';
        fullText += promptMsg;
        emit({ type: 'text_delta', delta: promptMsg });
        break;
      }
      if (awaitingConfirmation) {
        break;
      }
    }

    if (collectedLinks.length > 0) {
      emit({ type: 'grounding', links: collectedLinks });
    }

    if (activePlan) {
      const hasPendingConf = activePlan.steps.some((s) => s.status === 'awaiting_confirmation');
      if (hasPendingConf) {
        syncSnapshot('awaiting_confirmation', activePlan);
      } else {
        const hasFailedStep = activePlan.steps.some((s) => s.status === 'failed');
        activePlan = finalizePlan(activePlan, !hasFailedStep && !unrecoveredToolFailure, {
          summary: hasFailedStep ? 'Completed with unresolved issues' : 'Verified & delivered',
        });
        syncSnapshot(activePlan.status === 'completed' ? 'completed' : 'failed', activePlan);
        emit({ type: 'plan', plan: activePlan });
      }
    } else {
      syncSnapshot(unrecoveredToolFailure ? 'failed' : 'completed', null);
    }

    emit({ type: 'done', latencyMs: Date.now() - startedAt, fullText });
  } catch (err) {
    if (signal?.aborted) {
      if (activePlan) {
        activePlan = finalizePlan(activePlan, false, { cancelled: true });
        emit({ type: 'plan', plan: activePlan });
      }
      syncSnapshot('cancelled', activePlan);
      return;
    }
    const rawMessage = err instanceof Error ? err.message : 'Unexpected orchestration error';
    const isHindi = settings.voice.language === 'hi-IN' || settings.voice.language === 'auto';
    let message = rawMessage;
    if (isRateLimitError(err)) {
      const waitMs = parseRetryDelayMs(err);
      const waitSec = waitMs ? Math.ceil(waitMs / 1000) : 30;
      message = isHindi
        ? `अभी Gemini API की rate limit पूरी हो गई है (सभी fallback मॉडल्स व्यस्त हैं)। कृपया ~${waitSec} सेकंड बाद फिर से कोशिश करें, या Settings में Local Ollama चालू करें।`
        : `All Gemini models hit their rate limit right now. Please wait ~${waitSec} seconds and try again, or switch to Local Ollama in Settings.`;
    }
    if (activePlan) {
      activePlan = finalizePlan(activePlan, false, { summary: message });
      emit({ type: 'plan', plan: activePlan });
    }
    syncSnapshot('failed', activePlan);
    emit({ type: 'error', message });
  }
}

async function runOllamaToolLoop(params: {
  ollamaUrl: string;
  model: string;
  systemInstruction: string;
  userMessage: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  screenImageBase64?: string;
  isElectronRuntime?: boolean;
  sessionId: string;
  complexity: 'simple' | 'compound' | 'development';
  language: LanguageMode;
  loopGuard: ToolLoopGuard;
  activePlan: TaskPlan | null;
  setPlan: (p: TaskPlan) => void;
  signal?: AbortSignal;
  emit: (e: OrchestratorEvent) => void;
  startedAt: number;
}): Promise<void> {
  const toolCatalogText = TOOL_DEFINITIONS.map(
    (t) => `- ${t.name}(${t.parameterNames.join(', ')}): ${t.description}`
  ).join('\n');

  const ollamaSystem = `${params.systemInstruction}

Available Tools (if you need a tool, respond ONLY with a JSON block \`\`\`tool_call {"name": "tool_name", "args": {...}} \`\`\`):
${toolCatalogText}`;

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string; images?: string[] }> = [
    { role: 'system', content: ollamaSystem },
    ...params.history.slice(-10).map((h) => ({ role: h.role, content: h.content })),
    {
      role: 'user',
      content: params.userMessage,
      images: params.screenImageBase64
        ? [params.screenImageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '')]
        : undefined,
    },
  ];

  const maxLoops = params.complexity === 'development' ? 8 : params.complexity === 'compound' ? 6 : 4;
  let plan = params.activePlan;
  let fullOutput = '';
  let hasUnrecoveredError = false;
  let awaitingConf = false;

  for (let loop = 0; loop < maxLoops; loop++) {
    if (params.signal?.aborted) {
      if (plan) {
        plan = finalizePlan(plan, false, { cancelled: true });
        params.setPlan(plan);
      }
      return;
    }

    let buffer = '';
    let detectedToolTag = false;

    for await (const delta of streamOllamaChat({
      ollamaUrl: params.ollamaUrl,
      model: params.model,
      messages,
      signal: params.signal,
    })) {
      buffer += delta;
      if (buffer.includes('```tool_call')) {
        detectedToolTag = true;
      }
      if (!detectedToolTag) {
        fullOutput += delta;
        params.emit({ type: 'text_delta', delta });
      }
    }

    const match = /```tool_call\s*([\s\S]*?)```/.exec(buffer);
    if (!match) {
      if (detectedToolTag) {
        fullOutput += buffer;
        params.emit({ type: 'text_delta', delta: buffer });
      }
      break;
    }

    try {
      const parsed = JSON.parse(match[1].trim()) as { name: string; args?: Record<string, unknown> };
      const callArgs = parsed.args ?? {};
      const callId = `tc_${randomUUID().slice(0, 8)}`;
      const guard = params.loopGuard.check(parsed.name, callArgs);
      if (!guard.allowed) {
        messages.push({ role: 'assistant', content: buffer });
        messages.push({
          role: 'user',
          content: `Loop Guard blocked call: ${guard.reason} Choose a different tool/arguments or give an honest final summary.`,
        });
        continue;
      }

      params.emit({
        type: 'tool_start',
        toolCall: {
          id: callId,
          toolName: parsed.name,
          args: callArgs,
          status: 'running',
          summary: getToolProgressLabel(parsed.name, params.language),
          timestamp: new Date().toISOString(),
        },
      });

      if (plan) {
        plan = updatePlanForToolEvent(plan, parsed.name, 'running', undefined, { args: callArgs });
        params.setPlan(plan);
      }

      const result = await executeTool({
        toolName: parsed.name,
        rawArgs: callArgs,
        isElectronRuntime: params.isElectronRuntime,
        sessionId: params.sessionId,
      });

      const { recovered } = params.loopGuard.recordOutcome(parsed.name, callArgs, result.ok);
      if (result.ok) {
        if (recovered) hasUnrecoveredError = false;
      } else if (result.status !== 'requires_confirmation') {
        hasUnrecoveredError = true;
      }

      recordToolOutcomeInContext(
        params.sessionId,
        parsed.name,
        callArgs,
        result.ok,
        result.summary,
        result.data
      );

      params.emit({
        type: 'tool_result',
        toolCall: {
          id: callId,
          toolName: parsed.name,
          args: callArgs,
          status:
            result.status === 'requires_confirmation'
              ? 'awaiting_confirmation'
              : result.status === 'desktop_bridge_required'
                ? 'desktop_bridge_required'
                : result.ok
                  ? 'completed'
                  : 'failed',
          summary: result.summary,
          durationMs: result.durationMs,
          timestamp: new Date().toISOString(),
          data: result.data,
        },
      });

      if (plan) {
        plan = updatePlanForToolEvent(
          plan,
          parsed.name,
          result.status === 'requires_confirmation'
            ? 'awaiting_confirmation'
            : result.ok
              ? 'verified'
              : 'failed',
          result.summary,
          {
            args: callArgs,
            errorDiagnosis: result.diagnosis?.suggestedStrategy,
            verifiedEvidence: result.ok && result.verified ? result.summary.slice(0, 120) : undefined,
            recovered,
          }
        );
        params.setPlan(plan);
      }

      if (result.status === 'requires_confirmation' && result.data?.confirmation) {
        awaitingConf = true;
        params.emit({
          type: 'confirmation_required',
          confirmation: result.data.confirmation as PendingConfirmation,
        });
        const isHindi = params.language === 'hi-IN' || params.language === 'auto';
        const promptMsg = isHindi
          ? 'बॉस, यह ज़रूरी एक्शन पूरा करने से पहले आपकी अनुमति चाहिए। आप बटन दबाकर अनुमति दे सकते हैं या रद्द कर सकते हैं।'
          : 'I need your confirmation before executing that action. Please approve or cancel below.';
        fullOutput += promptMsg;
        params.emit({ type: 'text_delta', delta: promptMsg });
        break;
      }

      messages.push({ role: 'assistant', content: buffer });
      messages.push({
        role: 'user',
        content: result.ok
          ? `Tool "${parsed.name}" succeeded: ${JSON.stringify(result)}. Continue with the next step if needed (e.g. verify_project after building code), or give a clear final reply.`
          : `Tool "${parsed.name}" failed: ${JSON.stringify(result)}. Follow the diagnosis hint to try a different strategy or explain the limitation honestly.`,
      });
    } catch {
      fullOutput += buffer;
      params.emit({ type: 'text_delta', delta: buffer });
      break;
    }
  }

  if (plan && !awaitingConf) {
    const hasFailedStep = plan.steps.some((s) => s.status === 'failed');
    plan = finalizePlan(plan, !hasFailedStep && !hasUnrecoveredError, {
      summary: hasFailedStep ? 'Completed with unresolved issues' : 'Verified & delivered',
    });
    params.setPlan(plan);
  }

  params.emit({
    type: 'done',
    latencyMs: Date.now() - params.startedAt,
    fullText: fullOutput,
  });
}
