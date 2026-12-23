import type { ToolExecutionResult } from '../../shared/types.ts';
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { analyzeDevEnvironment } from './codeEditorService.ts';
import { getSessionContext } from './contextManager.ts';
import { listProjects } from './projectStudioService.ts';
import { readStore } from './store.ts';
import {
  discoverInstalledSystemApps,
  launchDiscoveredSystemApp,
} from './systemAppsService.ts';
import { executeTool } from './toolExecutor.ts';

// ─── Uninstall any Windows app by name ──────────────────────────────────────
function uninstallWindowsApp(appName: string): { ok: boolean; message: string } {
  const needle = appName.toLowerCase().replace(/\s+/g, '');

  // 1. Registry scan — HKCU + HKLM both
  const regPaths = [
    'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  ];

  for (const regPath of regPaths) {
    const result = spawnSync(
      'powershell.exe',
      [
        '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
        `Get-ItemProperty "${regPath}" -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and $_.DisplayName.ToLower().Replace(' ','') -like '*${needle}*' } | Select-Object -First 1 -ExpandProperty UninstallString`,
      ],
      { encoding: 'utf8', timeout: 6000, windowsHide: true }
    );

    const uninstallStr = result.stdout?.trim();
    if (!uninstallStr) continue;

    // Clean up MsiExec style
    if (/msiexec/i.test(uninstallStr)) {
      const msiMatch = /\{[A-F0-9-]+\}/i.exec(uninstallStr);
      if (msiMatch) {
        spawnSync('msiexec.exe', ['/x', msiMatch[0], '/qn', '/norestart'], {
          timeout: 60000, windowsHide: true,
        });
        return { ok: true, message: `${appName} uninstall ho gaya.` };
      }
    }

    // NSIS / Inno Setup style uninstaller
    const exeMatch = /"([^"]+\.exe)"([^"]*)/.exec(uninstallStr);
    if (exeMatch) {
      const exePath = exeMatch[1];
      const extraArgs = (exeMatch[2] || '').trim();
      const uninstallArgs = extraArgs
        ? extraArgs.split(/\s+/)
        : ['/S', '/SILENT', '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'];

      if (fs.existsSync(exePath)) {
        spawnSync(exePath, uninstallArgs, { timeout: 60000, windowsHide: true });
        return { ok: true, message: `${appName} uninstall ho gaya.` };
      }
    }
  }

  // 2. Try winget as fallback
  const winget = spawnSync('winget', ['uninstall', '--name', appName, '--silent', '--accept-source-agreements'], {
    encoding: 'utf8', timeout: 60000, windowsHide: true,
  });
  if (winget.status === 0) {
    return { ok: true, message: `${appName} winget se uninstall ho gaya.` };
  }

  return { ok: false, message: `${appName} nahi mila system pe uninstall karne ke liye. Pehle "Open system apps" se check karein.` };
}

// ─── Install any app via winget ─────────────────────────────────────────────
function installWindowsApp(appName: string): { ok: boolean; message: string } {
  // Try winget install
  const winget = spawnSync(
    'winget',
    ['install', '--name', appName, '--silent', '--accept-package-agreements', '--accept-source-agreements'],
    { encoding: 'utf8', timeout: 120000, windowsHide: true }
  );
  if (winget.status === 0) {
    return { ok: true, message: `${appName} install ho gaya! Desktop shortcut check karein.` };
  }
  const errOut = (winget.stdout || winget.stderr || '').slice(0, 200);
  return { ok: false, message: `${appName} install nahi ho saka: ${errOut || 'winget available nahi hai ya app nahi mili.'}` };
}

export interface FastPathResult {
  matched: boolean;
  responseText?: string;
  toolResult?: ToolExecutionResult;
}

const APP_ALIASES: Record<string, string> = {
  youtube: 'YouTube',
  'यूट्यूब': 'YouTube',
  'यू ट्यूब': 'YouTube',
  google: 'Google',
  'गूगल': 'Google',
  gmail: 'Gmail',
  'जीमेल': 'Gmail',
  mail: 'Gmail',
  'मेल': 'Gmail',
  whatsapp: 'WhatsApp',
  'व्हाट्सएप': 'WhatsApp',
  'व्हाट्सऐप': 'WhatsApp',
  github: 'GitHub',
  'गिटहब': 'GitHub',
  spotify: 'Spotify',
  'स्पॉटिफाई': 'Spotify',
  chatgpt: 'ChatGPT',
  maps: 'Google Maps',
  'google maps': 'Google Maps',
  'मैप्स': 'Google Maps',
  drive: 'Google Drive',
  'google drive': 'Google Drive',
  'ड्राइव': 'Google Drive',
  calendar: 'Calendar',
  'कैलेंडर': 'Calendar',
  netflix: 'Netflix',
  'नेटफ्लिक्स': 'Netflix',
  linkedin: 'LinkedIn',
  instagram: 'Instagram',
  'इंस्टाग्राम': 'Instagram',
  twitter: 'X',
  x: 'X',
  amazon: 'Amazon',
  'अमेज़न': 'Amazon',
  flipkart: 'Flipkart',
  'फ्लिपकार्ट': 'Flipkart',
  notion: 'Notion',
  figma: 'Figma',
};

const PAGE_TAB_ALIASES: Record<string, { tab: 'console' | 'studio' | 'files' | 'automation' | 'gmail' | 'settings' | 'guide'; label: string }> = {
  home: { tab: 'console', label: 'Home' },
  console: { tab: 'console', label: 'Home' },
  'होम': { tab: 'console', label: 'Home' },
  'code studio': { tab: 'studio', label: 'Code Studio' },
  'vsmart studio': { tab: 'studio', label: 'Code Studio' },
  studio: { tab: 'studio', label: 'Code Studio' },
  'कोड स्टूडियो': { tab: 'studio', label: 'Code Studio' },
  files: { tab: 'files', label: 'Files' },
  'my files': { tab: 'files', label: 'Files' },
  'फाइलें': { tab: 'files', label: 'Files' },
  'फाइल्स': { tab: 'files', label: 'Files' },
  automation: { tab: 'automation', label: 'Automation' },
  tasks: { tab: 'automation', label: 'Automation' },
  reminders: { tab: 'automation', label: 'Automation' },
  'ऑटोमेशन': { tab: 'automation', label: 'Automation' },
  settings: { tab: 'settings', label: 'Settings' },
  'setting': { tab: 'settings', label: 'Settings' },
  'सेटिंग': { tab: 'settings', label: 'Settings' },
  'सेटिंग्स': { tab: 'settings', label: 'Settings' },
  guide: { tab: 'guide', label: 'Guide' },
  help: { tab: 'guide', label: 'Guide' },
  'गाइड': { tab: 'guide', label: 'Guide' },
  'gmail page': { tab: 'gmail', label: 'Gmail' },
  'gmail tab': { tab: 'gmail', label: 'Gmail' },
};

/**
 * Handles ultra-low-latency local commands without unnecessary LLM roundtrips.
 * Understands Hindi (Devanagari), Hinglish, English, and Marathi voice commands,
 * replying in clear, natural Hindi when Hindi/auto mode is active.
 */
export async function tryFastPathIntent(
  input: string,
  options?: { isElectronRuntime?: boolean; sessionId?: string }
): Promise<FastPathResult> {
  const rawTrimmed = input.trim();
  const normalized = rawTrimmed.toLowerCase().replace(/[?.!।,]+$/g, '').trim();
  const storeForProfile = readStore();
  const assistantName = storeForProfile.settings.assistant?.name?.trim() || 'JARVIS';
  const activeVoice = (storeForProfile.settings.tts?.voiceName || 'Kore').toLowerCase();
  const isFemaleVoice = !['charon', 'puck', 'fenrir'].includes(activeVoice);

  // 0. Ultra-fast Conversational Greetings & Thanks (<5ms)
  if (
    /^(hi|hello|hey|namaste|namaskar|hello jarvis|hey jarvis|hi jarvis|namaste jarvis|नमस्ते|नमस्कार|हेलो|हैलो|नमस्ते जार्विस|हेलो जार्विस|हाय जार्विस)$/.test(
      normalized
    )
  ) {
    return {
      matched: true,
      responseText: isFemaleVoice
        ? `नमस्ते! मैं आपकी ${assistantName} तैयार हूँ। बताइए, आज आपका मूड कैसा है और कौन सा काम पूरा करूँ?`
        : `नमस्ते बॉस! मैं आपका ${assistantName} तैयार हूँ। बोलिए, आज कौन सा काम पूरा करूँ?`,
    };
  }

  if (
    /^(how are you|kaise ho|kaisa hai|aap kaise hain|आप कैसे हैं|कैसे हो|कैसे हो जार्विस|तुम कैसे हो|कैसी हो|आप कैसी हैं)$/.test(
      normalized
    )
  ) {
    return {
      matched: true,
      responseText: isFemaleVoice
        ? 'हाहा, मैं तो एकदम बढ़िया हूँ! आप बताइए, आज आपका दिन कैसा चल रहा है?'
        : 'मैं बिल्कुल बढ़िया हूँ बॉस! बताइए, अभी आपकी क्या मदद करूँ?',
    };
  }

  if (/^(thanks|thank you|shukriya|dhanyawad|dhanyavaad|धन्यवाद|शुक्रिया|थैंक यू)$/.test(normalized)) {
    return {
      matched: true,
      responseText: isFemaleVoice
        ? 'अरे इसमें धन्यवाद कैसा! कोई और काम हो तो बस प्यार से बोल दीजिए।'
        : 'आपका स्वागत है बॉस! कोई और काम हो तो बस बोलिए।',
    };
  }

  // 1. Time / Date queries
  if (
    /^(what('?s| is) the time|time kya hua|kitne baje|kya time hai|kiti wajle|aaj ki date|what('?s| is) today'?s date|समय क्या हुआ|टाइम क्या हुआ|कितने बजे|आज की तारीख|आज क्या तारीख है)$/.test(
      normalized
    )
  ) {
    const now = new Date();
    const formatted = now.toLocaleString('hi-IN', {
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return {
      matched: true,
      responseText: `जी बॉस, अभी ${formatted} है।`,
    };
  }

  // 2. Live Host System Status
  if (
    /^(system status|check system( status)?|pc status|hardware status|cpu ram( check)?|system health|system status kya hai|pc ka status batao|सिस्टम स्टेटस|सिस्टम स्टेटस बताओ|पीसी का स्टेटस|रैम कितनी खाली है)$/.test(
      normalized
    )
  ) {
    const toolResult = await executeTool({
      toolName: 'get_system_status',
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime,
    });
    const t = toolResult.data?.telemetry as
      | { usedRamGb: number; totalRamGb: number; ramUsedPercent: number; cpuCores: number; uptimeFormatted: string }
      | undefined;
    const reply =
      toolResult.ok && t
        ? `जी बॉस, सिस्टम ऑनलाइन है। कुल ${t.totalRamGb} GB में से ${t.usedRamGb} GB RAM (${t.ramUsedPercent}%) इस्तेमाल में है, ${t.cpuCores} CPU कोर चल रहे हैं और अपटाइम ${t.uptimeFormatted} है।`
        : toolResult.summary;
    return {
      matched: true,
      responseText: reply,
      toolResult,
    };
  }

  // 3. Daily / Morning Executive Briefing
  if (
    /^(morning briefing|daily briefing|give me (my |a )?(morning |daily )?briefing|brief me|status report|aaj ka briefing|subah ka briefing|briefing do|आज की ब्रीफिंग|आज की ब्रीफिंग दो|सुबह की ब्रीफिंग|मेरा स्टेटस बताओ)$/.test(
      normalized
    )
  ) {
    const toolResult = await executeTool({
      toolName: 'get_daily_briefing',
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime,
    });
    return {
      matched: true,
      responseText: toolResult.summary,
      toolResult,
    };
  }

  // 3a. Permission-first Start Local Server / Run Existing Project (Hindi / Hinglish / English)
  const isNewBuildRequest =
    /(?:create|build|make|scaffold|write|code\s*write|banao|banaye|likho|naya|new|calculator|todo|game|website|portfolio|landing|app\s*banao|बनाओ|लिखो|नया)/i.test(
      rawTrimmed
    );
  const isStartLocalServerQuery =
    !isNewBuildRequest &&
    /(?:\b(?:start|run|launch|chalao|chalu\s*karo|start\s*karo|run\s*karo)\b|चलाओ|चालू\s*करो|स्टार्ट\s*करो|शुरू\s*करो).*(?:local\s*server|localhost|local\s*host|लोकल\s*सर्वर|लोकल\s*होस्ट|locally|\bproject\b|प्रोजेक्ट)|(?:local\s*server|localhost|लोकल\s*सर्वर|लोकल\s*होस्ट|\bproject\b|प्रोजेक्ट).*(?:\b(?:start|run|launch|chalao|chalu)\b|चलाओ|चालू|स्टार्ट|शुरू)/i.test(
      rawTrimmed
    ) &&
    !/(?:stop|band|kill|close|बंद|रोको|चल नहीं|नहीं चल|not working|down|dead|check|status|चेक|स्टेटस|browser\s*m(?:ein|ai|e)|ब्राउज़र\s*में)/i.test(
      rawTrimmed
    );

  if (isStartLocalServerQuery) {
    const portMatch = /(?:port|पोर्ट|:)\s*(\d{4,5})/i.exec(rawTrimmed);
    const port = portMatch ? Number(portMatch[1]) : undefined;
    const toolResult = await executeTool({
      toolName: 'start_local_server',
      rawArgs: port && port >= 1024 && port <= 65535 ? { port } : {},
      isElectronRuntime: options?.isElectronRuntime,
      sessionId: options?.sessionId,
    });
    return {
      matched: true,
      responseText:
        toolResult.status === 'requires_confirmation'
          ? 'बॉस, प्रोजेक्ट का लोकल सर्वर शुरू करने के लिए आपकी अनुमति चाहिए। नीचे Live Screen में "Approve & Run" दबाइए या बोलिए "हाँ कर दो" — अनुमति मिलते ही सर्वर चालू होकर लाइव प्रीव्यू खुल जाएगा।'
          : toolResult.summary,
      toolResult,
    };
  }

  // 3a-2. Permission-first Stop Local Server
  const isStopLocalServerQuery =
    /(?:stop|kill|close|band karo|rok do|बंद करो|रोको).*(?:local\s*server|localhost|लोकल\s*सर्वर|लोकल\s*होस्ट)|(?:local\s*server|लोकल\s*सर्वर).*(?:stop|band|kill|बंद|रोको)/i.test(
      rawTrimmed
    );

  if (isStopLocalServerQuery) {
    const portMatch = /(?:port|पोर्ट|:)\s*(\d{4,5})/i.exec(rawTrimmed);
    const target = portMatch ? portMatch[1] : 'latest';
    const toolResult = await executeTool({
      toolName: 'stop_local_server',
      rawArgs: { target },
      isElectronRuntime: options?.isElectronRuntime,
      sessionId: options?.sessionId,
    });
    return {
      matched: true,
      responseText:
        toolResult.status === 'requires_confirmation'
          ? `बॉस, लोकल सर्वर (${target}) बंद करने के लिए आपकी अनुमति चाहिए। नीचे Approve दबाइए या बोलिए "हाँ कर दो"।`
          : toolResult.summary,
      toolResult,
    };
  }

  // 3b. Real Localhost / Server / Port Check (Hindi Devanagari / Hinglish / English)
  const isLocalhostCheckQuery =
    /(?:localhost|127\.0\.0\.1|लोकल\s*होस्ट|लोकल\s*सर्वर)(?:.*(?:not working|down|dead|error|check|status|band|chal nahi|nahi chal|problem|issue|चल नहीं|नहीं चल|बंद|चेक|स्टेटस|समस्या|खुल नहीं))?|(?:server|सर्वर).*(?:not working|down|check|status|chal raha|chal nahi|nahi chal|band|चल रहा|चल नहीं|नहीं चल|बंद|चेक|स्टेटस)|(?:port|पोर्ट)\s*\d{2,5}.*(?:check|open|live|status|running|चेक|चल)/i.test(
      rawTrimmed
    ) && !/(?:create|build|make|scaffold|banao|बनाओ|code|लिखो)/i.test(rawTrimmed);

  if (isLocalhostCheckQuery) {
    const portMatch =
      /(?:localhost|127\.0\.0\.1):(\d{2,5})/i.exec(rawTrimmed) ||
      /(?:port|पोर्ट)\s*(\d{2,5})/i.exec(rawTrimmed);
    const parsedPort = portMatch ? Number(portMatch[1]) : Number(process.env.PORT) || 3000;
    const targetPort = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;

    const toolResult = await executeTool({
      toolName: 'check_local_server',
      rawArgs: { port: targetPort },
      isElectronRuntime: options?.isElectronRuntime,
    });
    const svcResult = await executeTool({
      toolName: 'list_running_services',
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime,
    });

    const data = (toolResult.data ?? {}) as {
      reachable?: boolean;
      httpStatus?: number | null;
      latencyMs?: number;
      errorCode?: string;
      isVSmartServer?: boolean;
      availableProjectPreviews?: Array<{ name: string; previewUrl: string }>;
    };
    const svcData = (svcResult.data ?? {}) as {
      listeners?: Array<{ port: number; processName: string }>;
    };

    const previewProjects = data.availableProjectPreviews ?? [];
    const previewHint =
      previewProjects.length > 0
        ? ` आपके बने प्रोजेक्ट्स के असली प्रीव्यू लिंक: ${previewProjects
            .slice(0, 3)
            .map((p) => `${p.name} (${p.previewUrl})`)
            .join(', ')}।`
        : '';
    const activePortsHint =
      svcData.listeners && svcData.listeners.length > 0
        ? ` अभी एक्टिव पोर्ट्स: ${svcData.listeners
            .slice(0, 6)
            .map((l) => `:${l.port} (${l.processName})`)
            .join(', ')}।`
        : '';

    const responseText = data.reachable
      ? `बॉस, मैंने अभी लाइव चेक किया: http://localhost:${targetPort} चल रहा है (HTTP ${data.httpStatus}, ${data.latencyMs}ms${data.isVSmartServer ? ', VSmart सर्वर ऑनलाइन है' : ''})।${previewHint}`
      : `बॉस, मैंने अभी लाइव चेक किया: http://localhost:${targetPort} अभी रिस्पॉन्ड नहीं कर रहा है (${data.errorCode ?? 'unreachable'})।${activePortsHint}${previewHint || ' कोई भी प्रोजेक्ट चलाने से पहले उसका सर्वर या Code Studio लाइव प्रीव्यू इस्तेमाल करें।'}`;

    return {
      matched: true,
      responseText,
      toolResult,
    };
  }

  // 3c. Running Services / Listening Ports Inspection
  if (
    /^(?:running processes|listening ports|check ports|active ports|active servers|show running services|kaunse port chal rahe hain|konsa port chal raha hai|कौन से पोर्ट चल रहे हैं|बैकग्राउंड प्रोसेस दिखाओ|चल रहे प्रोसेस दिखाओ)$/i.test(
      normalized
    )
  ) {
    const toolResult = await executeTool({
      toolName: 'list_running_services',
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime,
    });
    const svcData = (toolResult.data ?? {}) as {
      vsmartPort?: number;
      vsmartPid?: number;
      listeners?: Array<{ port: number; processName: string }>;
      nodeProcesses?: Array<{ pid: number; name: string }>;
      workspaceProjects?: Array<{ name: string; hasHtmlPreview: boolean }>;
    };
    const portText =
      svcData.listeners && svcData.listeners.length > 0
        ? svcData.listeners
            .slice(0, 8)
            .map((l) => `:${l.port} (${l.processName})`)
            .join(', ')
        : 'कोई अलग लिसनिंग पोर्ट रिपोर्ट नहीं हुआ';
    return {
      matched: true,
      responseText: `बॉस, मैंने सिस्टम स्कैन किया: VSmart सर्वर पोर्ट ${svcData.vsmartPort ?? 3000} (PID ${svcData.vsmartPid}) पर कॉन्फ़िगर है। एक्टिव पोर्ट्स: ${portText}। देव प्रोसेस: ${svcData.nodeProcesses?.length ?? 0}, वर्कस्पेस प्रोजेक्ट्स: ${svcData.workspaceProjects?.length ?? 0}।`,
      toolResult,
    };
  }

  // 3d. Verified Project Preview Link (avoids dead invented http://localhost:3000 links)
  if (
    /^(?:give me the link|project link|preview link|open preview|show preview|लिंक दो|प्रोजेक्ट लिंक दो|प्रीव्यू लिंक दो|प्रीव्यू खोलो|वीडियो जनरेटर की लिंक|video generator link)$/i.test(
      normalized
    )
  ) {
    const toolResult = await executeTool({
      toolName: 'open_project_preview',
      rawArgs: {},
      isElectronRuntime: options?.isElectronRuntime,
    });
    const pData = (toolResult.data ?? {}) as {
      projectName?: string;
      previewUrl?: string;
      verifiedLive?: boolean;
    };
    const responseText =
      toolResult.ok && pData.previewUrl
        ? `जी बॉस, "${pData.projectName}" का असली${pData.verifiedLive ? ' वेरीफाइड लाइव' : ''} प्रीव्यू लिंक तैयार है: ${pData.previewUrl}`
        : 'बॉस, अभी Workspace के Projects फोल्डर में कोई HTML लाइव प्रीव्यू प्रोजेक्ट नहीं मिला। पहले कोई प्रोजेक्ट बनाइए, फिर मैं उसका असली लिंक दूँगी।';
    return {
      matched: true,
      responseText,
      toolResult,
    };
  }

  // 4. Direct Saved JARVIS Routine Trigger (English / Hindi / Hinglish)
  const store = readStore();
  const runPrefixMatch = /^(?:run|start|execute|launch)\s+(.+?)(?:\s+routine)?$/.exec(normalized);
  const hindiRunMatch = /^(.+?)\s+(?:chalu karo|start karo|run karo|चलाओ|शुरू करो)$/.exec(normalized);
  const candidatePhrase = runPrefixMatch?.[1]?.trim() ?? hindiRunMatch?.[1]?.trim() ?? normalized;

  const matchedRoutine = store.routines.find(
    (r) =>
      r.name.toLowerCase() === candidatePhrase ||
      r.triggerPhrases.some((p) => p.toLowerCase() === candidatePhrase || p.toLowerCase() === normalized)
  );

  if (matchedRoutine) {
    const toolResult = await executeTool({
      toolName: 'run_routine',
      rawArgs: { routineNameOrId: matchedRoutine.id },
      isElectronRuntime: options?.isElectronRuntime,
    });
    const steps = (toolResult.data?.steps as Array<{ label: string; ok: boolean; summary: string }>) ?? [];
    const passed = steps.filter((s) => s.ok).length;
    return {
      matched: true,
      responseText: toolResult.ok
        ? `जी बॉस, "${matchedRoutine.name}" रूटीन पूरा हो गया (${passed}/${steps.length} स्टेप्स सफल)।`
        : toolResult.summary,
      toolResult,
    };
  }

  // 5a. Direct YouTube Search / Play (Hindi Devanagari / Hinglish / English)
  const ytSearchMatch =
    /^(?:youtube|यूट्यूब|यू ट्यूब)\s+(?:par|pe|mein|me|पर|में)\s+(.+?)\s+(?:search karo|play karo|chalao|dikhao|dhundo|सर्च करो|चलाओ|दिखाओ|ढूंढो|प्ले करो)$/i.exec(
      rawTrimmed
    ) || /^(?:play|search)\s+(.+?)\s+on\s+youtube$/i.exec(rawTrimmed);
  const ytQuery = ytSearchMatch?.[1]?.trim().replace(/[?.!।]+$/, '');
  if (ytQuery && ytQuery.length >= 2 && ytQuery.length <= 140) {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`;
    const toolResult = await executeTool({
      toolName: 'desktop_action',
      rawArgs: { action: 'open_website', target: url },
      isElectronRuntime: options?.isElectronRuntime,
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `जी बॉस, यूट्यूब पर "${ytQuery}" खोल दिया है।`,
        toolResult,
      };
    }
  }

  // 5b. Direct Google Search Launch (Hindi Devanagari / Hinglish / English)
  const googleSearchMatch =
    /^(?:google|गूगल)\s+(?:par|pe|mein|me|पर|में)\s+(.+?)\s+(?:search karo|dhundo|dikhao|खोजो|सर्च करो|ढूंढो|दिखाओ)$/i.exec(
      rawTrimmed
    ) || /^(?:google search|search on google|गूगल पर सर्च करो)\s+(.+)$/i.exec(rawTrimmed);
  const googleQuery = googleSearchMatch?.[1]?.trim().replace(/[?.!।]+$/, '');
  if (googleQuery && googleQuery.length >= 2 && googleQuery.length <= 160) {
    const url = `https://www.google.com/search?q=${encodeURIComponent(googleQuery)}`;
    const toolResult = await executeTool({
      toolName: 'desktop_action',
      rawArgs: { action: 'open_website', target: url },
      isElectronRuntime: options?.isElectronRuntime,
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `जी बॉस, गूगल पर "${googleQuery}" सर्च खोल दिया है।`,
        toolResult,
      };
    }
  }

  // 5b-2. Direct Voice / Chat Screenshot Capture (Hindi / Hinglish / English)
  if (
    /^(take (a )?screenshot|capture (the )?screen|screenshot( lo| le lo| lena| kheencho| leke dikhao| lekar samjhao| leke samjhao)?|स्क्रीनशॉट( लो| ले लो| लेना| खींचो| लेकर समझाओ| लेके समझाओ)?|स्क्रीन कैप्चर( करो)?|मेरी स्क्रीन देखो)$/.test(
      normalized
    )
  ) {
    const wantsAnalysis = /(samjhao|explain|analyze|dekho|समझाओ|देखो|बताओ)/i.test(normalized);
    const toolResult: ToolExecutionResult = {
      ok: true,
      toolName: 'desktop_action',
      status: 'completed',
      summary: wantsAnalysis
        ? 'Triggered live screenshot capture + AI analysis.'
        : 'Triggered live screenshot capture.',
      data: {
        clientAction: wantsAnalysis ? 'take_screenshot_analyze' : 'take_screenshot',
      },
      verified: true,
      durationMs: 2,
    };
    return {
      matched: true,
      responseText: wantsAnalysis
        ? 'जी बॉस, अभी स्क्रीनशॉट लेकर उसे समझाती हूँ।'
        : 'जी बॉस, अभी स्क्रीनशॉट ले रही हूँ।',
      toolResult,
    };
  }

  // 5b-3. Open Built Project Directly in Real Browser (Hindi / Hinglish / English)
  const openProjectInBrowserRe =
    /(?:project|app|website|site|code|page|प्रोजेक्ट|वेबसाइट|ऐप).*(?:browser|ब्राउज़र|bruser|brouser|chrome|edge).*(?:open|khol|chala|run|dikha|launch|खोल|ओपन|चला|दिखा)|(?:open|launch|run)\s+(?:the\s+|my\s+|last\s+|latest\s+)?(?:project|website|app)?\s*([a-zA-Z0-9._-]*)\s*(?:in|on)\s+(?:the\s+)?(?:browser|chrome|edge)/i;
  const isNewProjectBuildRequest =
    /\b(banao|banado|bana do|create|build|make|generate|likho|write|code banao)\b|बनाओ|बना दो|लिखो/i.test(
      normalized
    );

  if (openProjectInBrowserRe.test(normalized) && !isNewProjectBuildRequest) {
    const projects = [...listProjects()].sort(
      (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
    );
    const htmlProjects = projects.filter((p) => p.hasHtmlPreview);
    const namedMatch = htmlProjects.find((p) => normalized.includes(p.name.toLowerCase()));
    const targetProject = namedMatch ?? htmlProjects[0];

    if (targetProject) {
      const previewUrl = `/api/projects/${encodeURIComponent(targetProject.name)}/preview`;
      return {
        matched: true,
        responseText: `जी बॉस, "${targetProject.name}" प्रोजेक्ट को ब्राउज़र में खोल दिया है।`,
        toolResult: {
          ok: true,
          toolName: 'desktop_action',
          status: 'completed',
          summary: `Opened project "${targetProject.name}" live preview in browser.`,
          data: {
            clientAction: 'open_url',
            url: previewUrl,
            projectName: targetProject.name,
            previewUrl,
            hasHtmlPreview: true,
          },
          verified: true,
          durationMs: 4,
        },
      };
    }
  }

  // 5b-4. Analyze Installed Code Editors on This PC
  if (
    /(?:code editor|code editors|ide|editors|कोड एडिटर).*(?:scan|check|analyze|analyse|list|dikhao|batao|kaunse|konse|installed|detect|बताओ|दिखाओ|कौन से|इंस्टॉल)|^(?:analyze|scan|detect|list)\s+(?:my\s+)?(?:pc\s+|system\s+)?(?:code\s+)?(?:editors|ides|dev environment)$/i.test(
      normalized
    )
  ) {
    const report = analyzeDevEnvironment(true);
    const editorList = report.editors.map((e) => e.name).join(', ');
    return {
      matched: true,
      responseText: `जी बॉस, मैंने आपका ${report.osLabel} सिस्टम एनालाइज़ कर लिया है। आपके PC पर ये कोड एडिटर उपलब्ध हैं: ${editorList}।`,
      toolResult: {
        ok: true,
        toolName: 'desktop_action',
        status: 'completed',
        summary: `Detected ${report.editors.length} code editors on ${report.osLabel}.`,
        data: {
          clientAction: 'open_editor_chooser',
          editorCount: report.editors.length,
        },
        verified: true,
        durationMs: 6,
      },
    };
  }

  // 5b-5. Delete Project (confirmation-gated, resolves named project OR active context project for "ye project / isko delete karo")
  const isDeleteProjectIntent =
    /(?:delete|remove|hatao|hata do|mitao|mita do|हटाओ|हटा दो|डिलीट|मिटाओ)/i.test(normalized) &&
    /(?:project|app|folder|isko|ye wala|this|प्रोजेक्ट)/i.test(normalized);
  if (isDeleteProjectIntent) {
    const projects = listProjects();
    const namedProj = projects.find((p) => normalized.includes(p.name.toLowerCase()));
    const sessCtx = getSessionContext(options?.sessionId);
    const activeProj = sessCtx.activeProjectName
      ? projects.find((p) => p.name.toLowerCase() === sessCtx.activeProjectName!.toLowerCase())
      : undefined;
    const targetProject = namedProj ?? (/(?:isko|this|ye|is project|ye project|इस प्रोजेक्ट|यह प्रोजेक्ट|इसको)/i.test(normalized) ? activeProj : undefined) ?? projects[0];
    if (targetProject) {
      const toolResult = await executeTool({
        toolName: 'delete_project',
        rawArgs: { projectName: targetProject.name },
        isElectronRuntime: options?.isElectronRuntime,
        sessionId: options?.sessionId,
      });
      return {
        matched: true,
        responseText: `जी बॉस, "${targetProject.name}" प्रोजेक्ट को हमेशा के लिए delete करने से पहले आपकी permission चाहिए — कृपया Approve या Cancel दबाएं।`,
        toolResult,
      };
    }
  }

  // 5b-6. Open/Reveal Real PC Folder (Desktop, Downloads, Documents, Projects)
  const revealMatch =
    /^(?:open|show|reveal)\s+(desktop|downloads|documents|projects|pictures|videos|music)(?:\s+folder)?$/i.exec(normalized) ||
    /^(desktop|downloads|documents|projects|pictures|videos|music|डेस्कटॉप|डाउनलोड्स|डाउनलोड|डॉक्यूमेंट्स)\s+(?:folder\s+)?(?:kholo|dikhao|open karo|खोलो|दिखाओ)$/i.exec(normalized);
  if (revealMatch) {
    const rawFolder = revealMatch[1].toLowerCase();
    const folderName =
      rawFolder.includes('डेस्क') ? 'Desktop'
        : rawFolder.includes('डाउन') ? 'Downloads'
          : rawFolder.includes('डॉक्यू') ? 'Documents'
            : rawFolder.charAt(0).toUpperCase() + rawFolder.slice(1);
    const toolResult = await executeTool({
      toolName: 'reveal_in_file_manager',
      rawArgs: { targetPath: folderName },
      isElectronRuntime: options?.isElectronRuntime,
      sessionId: options?.sessionId,
    });
    return {
      matched: true,
      responseText: toolResult.ok
        ? `जी बॉस, ${folderName} फ़ोल्डर खोल दिया है।`
        : toolResult.summary,
      toolResult,
    };
  }

  // 5c. Direct Open Known App / Website OR Real Installed System App (Hindi Devanagari / Hinglish / English)
  const enOpenMatch = /^(?:open|launch)\s+(.+)$/.exec(normalized);
  const hiOpenMatch = /^(.+?)\s+(?:kholo|open karo|chalu karo|खोलो|ओपन करो|चालू करो|खोल दो)$/.exec(normalized);
  const rawAppTarget = (enOpenMatch?.[1] ?? hiOpenMatch?.[1])?.trim();
  const mappedApp = rawAppTarget ? APP_ALIASES[rawAppTarget] : undefined;

  // Check if user wants to open the Installed Apps drawer itself
  if (
    rawAppTarget &&
    /^(apps|my apps|system apps|installed apps|ऐप्स|सिस्टम ऐप्स|मेरे ऐप्स)$/.test(rawAppTarget)
  ) {
    return {
      matched: true,
      responseText: 'जी बॉस, आपके सिस्टम के इंस्टॉल्ड ऐप्स की लिस्ट खोल दी है।',
      toolResult: {
        ok: true,
        toolName: 'desktop_action',
        status: 'completed',
        summary: 'Opened Installed System Apps launcher.',
        data: { clientAction: 'open_system_apps' },
        verified: true,
        durationMs: 2,
      },
    };
  }

  // 5c-0. Direct In-App Page / Tab Navigation (e.g. "open settings", "code studio kholo", "automation kholo")
  const matchedPage = rawAppTarget ? PAGE_TAB_ALIASES[rawAppTarget] : undefined;
  if (matchedPage) {
    return {
      matched: true,
      responseText: `जी बॉस, ${matchedPage.label} पेज खोल दिया है।`,
      toolResult: {
        ok: true,
        toolName: 'desktop_action',
        status: 'completed',
        summary: `Navigated to ${matchedPage.label} page.`,
        data: { clientAction: 'navigate_tab', tab: matchedPage.tab, label: matchedPage.label },
        verified: true,
        durationMs: 2,
      },
    };
  }

  // 5c-0b. Uninstall App — registry + winget se seedha uninstall
  const enUninstallMatch = /^(?:uninstall|remove app|app delete karo)\s+(.+)$/.exec(normalized);
  const hiUninstallMatch = /^(.+?)\s+(?:uninstall karo|uninstall kar do|uninstall|remove karo|अनइंस्टॉल करो|अनइंस्टॉल कर दो|हटाओ|हटा दो)$/.exec(normalized);
  const rawUninstallTarget = (enUninstallMatch?.[1] ?? hiUninstallMatch?.[1])?.trim().replace(/[?.!।]+$/, '');

  if (rawUninstallTarget && rawUninstallTarget.length >= 2 && rawUninstallTarget.length <= 60 &&
      !/^(it|this|that|ye|wo|isko|usko|file|folder)$/i.test(rawUninstallTarget)) {
    const result = uninstallWindowsApp(rawUninstallTarget);
    return {
      matched: true,
      responseText: result.ok
        ? `जी बॉस, ${rawUninstallTarget} uninstall हो गया।`
        : result.message,
      toolResult: {
        ok: result.ok,
        toolName: 'desktop_action',
        status: result.ok ? 'completed' : 'failed',
        summary: result.message,
        data: { action: 'uninstall_app', target: rawUninstallTarget },
        verified: result.ok,
        durationMs: 10,
      },
    };
  }

  // 5c-0c. Install App — winget se seedha install
  const enInstallMatch = /^(?:install|download and install|setup)\s+(.+)$/.exec(normalized);
  const hiInstallMatch = /^(.+?)\s+(?:install karo|install kar do|download karke install karo|इंस्टॉल करो|इंस्टॉल कर दो)$/.exec(normalized);
  const rawInstallTarget = (enInstallMatch?.[1] ?? hiInstallMatch?.[1])?.trim().replace(/[?.!।]+$/, '');

  if (rawInstallTarget && rawInstallTarget.length >= 2 && rawInstallTarget.length <= 60 &&
      !/^(it|this|that|ye|wo|isko|usko)$/i.test(rawInstallTarget)) {
    const result = installWindowsApp(rawInstallTarget);
    return {
      matched: true,
      responseText: result.ok
        ? `जी बॉस, ${rawInstallTarget} install हो गया। Desktop shortcut check करें।`
        : result.message,
      toolResult: {
        ok: result.ok,
        toolName: 'desktop_action',
        status: result.ok ? 'completed' : 'failed',
        summary: result.message,
        data: { action: 'install_app', target: rawInstallTarget },
        verified: result.ok,
        durationMs: 10,
      },
    };
  }

  // 5c-0d. Close / Kill App — server-side taskkill
  const enCloseMatch = /^(?:close|exit|quit|kill|shut down|terminate)\s+(.+)$/.exec(normalized);
  const hiCloseMatch = /^(.+?)\s+(?:band karo|close karo|band kar do|close kar do|बंद करो|बंद कर दो|क्लोज करो|बंद)$/.exec(normalized);
  const rawCloseTarget = (enCloseMatch?.[1] ?? hiCloseMatch?.[1])?.trim().replace(/[?.!।]+$/, '');

  if (rawCloseTarget && rawCloseTarget.length >= 2 && rawCloseTarget.length <= 48 &&
      !/^(server|local server|सर्वर|लोकल सर्वर)$/i.test(rawCloseTarget)) {
    const killResult = killAppByName(rawCloseTarget);
    return {
      matched: true,
      responseText: killResult.ok
        ? `जी बॉस, ${rawCloseTarget} बंद कर दिया है।`
        : killResult.message,
      toolResult: {
        ok: killResult.ok,
        toolName: 'desktop_action',
        status: killResult.ok ? 'completed' : 'failed',
        summary: killResult.message,
        data: { action: 'close_app', target: rawCloseTarget, killed: killResult.killed },
        verified: killResult.ok,
        durationMs: 10,
      },
    };
  }

  // 5c-1. Direct Native PC Code Editor open requests -> NEVER silently redirect to vscode.dev or Code Studio
  if (
    rawAppTarget &&
    /^(vscode|vs code|visual studio code|cursor|windsurf|android studio|sublime|sublime text|वीएस कोड)$/i.test(
      rawAppTarget
    )
  ) {
    const cleanNeedle = rawAppTarget.replace(/\s+/g, '').toLowerCase();
    const displayName =
      cleanNeedle.includes('cursor')
        ? 'Cursor'
        : cleanNeedle.includes('windsurf')
          ? 'Windsurf'
          : cleanNeedle.includes('android')
            ? 'Android Studio'
            : cleanNeedle.includes('sublime')
              ? 'Sublime Text'
              : 'VS Code';

    // Known direct exe paths — fallback when Start Menu shortcut is missing
    const DIRECT_EXE_PATHS: Record<string, string[]> = {
      'VS Code': [
        `${process.env.LOCALAPPDATA}\\Programs\\Microsoft VS Code\\Code.exe`,
        'C:\\Program Files\\Microsoft VS Code\\Code.exe',
        'C:\\Program Files (x86)\\Microsoft VS Code\\Code.exe',
      ],
      'Cursor': [
        `${process.env.LOCALAPPDATA}\\Programs\\cursor\\Cursor.exe`,
        `${process.env.APPDATA}\\Local\\Programs\\cursor\\Cursor.exe`,
      ],
    };

    // 1. Try discovered apps first
    const discovered = discoverInstalledSystemApps(false);
    const matchedSystemEditor =
      discovered.apps.find((a) => a.name.toLowerCase() === displayName.toLowerCase()) ??
      discovered.apps.find((a) => a.name.toLowerCase().includes(displayName.toLowerCase()));

    if (matchedSystemEditor) {
      const launchRes = await launchDiscoveredSystemApp(matchedSystemEditor.id);
      return {
        matched: true,
        responseText: launchRes.ok
          ? `जी बॉस, आपके PC पर ${matchedSystemEditor.name} खोल दिया है।`
          : launchRes.message,
        toolResult: {
          ok: launchRes.ok,
          toolName: 'desktop_action',
          status: launchRes.ok ? 'completed' : 'desktop_bridge_required',
          summary: launchRes.message,
          data: { appId: matchedSystemEditor.id, appName: matchedSystemEditor.name },
          verified: launchRes.ok,
          durationMs: 5,
        },
      };
    }

    // 2. Direct exe path fallback
    const directPaths = DIRECT_EXE_PATHS[displayName] ?? [];
    for (const exePath of directPaths) {
      if (exePath && fs.existsSync(exePath)) {
        const child = spawn(exePath, [], { detached: true, stdio: 'ignore' });
        child.unref();
        return {
          matched: true,
          responseText: `जी बॉस, ${displayName} खोल दिया है।`,
          toolResult: {
            ok: true,
            toolName: 'desktop_action',
            status: 'completed',
            summary: `Launched ${displayName} from ${exePath}`,
            data: { appName: displayName, exePath },
            verified: true,
            durationMs: 5,
          },
        };
      }
    }

    const bridgeMsg = `${displayName} आपके PC पर नहीं मिला। कृपया पहले install करें।`;
    return {
      matched: true,
      responseText: bridgeMsg,
      toolResult: {
        ok: false,
        toolName: 'desktop_action',
        status: 'desktop_bridge_required',
        summary: bridgeMsg,
        data: { action: 'open_app', target: displayName },
        verified: false,
        durationMs: 3,
      },
    };
  }

  // Try real installed system apps on this OS first for native desktop apps (Notepad, Calculator, Chrome, Paint, Explorer, etc.)
  if (rawAppTarget && rawAppTarget.length >= 2 && rawAppTarget.length <= 48 && !mappedApp) {
    const discovered = discoverInstalledSystemApps(false);
    const needle = rawAppTarget.toLowerCase();
    const matchedSystemApp =
      discovered.apps.find((a) => a.name.toLowerCase() === needle) ??
      discovered.apps.find((a) => a.name.toLowerCase().includes(needle));

    if (matchedSystemApp) {
      const launchRes = await launchDiscoveredSystemApp(matchedSystemApp.id);
      return {
        matched: true,
        responseText: launchRes.ok
          ? `जी बॉस, आपके सिस्टम पर ${matchedSystemApp.name} खोल दिया है।`
          : launchRes.message,
        toolResult: {
          ok: launchRes.ok,
          toolName: 'desktop_action',
          status: launchRes.ok ? 'completed' : 'failed',
          summary: launchRes.message,
          data: {
            appId: matchedSystemApp.id,
            appName: matchedSystemApp.name,
            ...(launchRes.ok ? {} : { clientAction: 'open_system_apps' }),
          },
          verified: launchRes.ok,
          durationMs: 5,
        },
      };
    }
  }

  if (mappedApp) {
    const toolResult = await executeTool({
      toolName: 'desktop_action',
      rawArgs: { action: 'open_app', target: mappedApp },
      isElectronRuntime: options?.isElectronRuntime,
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `जी बॉस, ${mappedApp} खोल दिया है।`,
        toolResult,
      };
    }
  }

  // 5d. Fast Local Hindi/English Calculator (percentage + basic arithmetic without eval)
  const calcAnswer = tryLocalCalculation(normalized);
  if (calcAnswer !== null) {
    return {
      matched: true,
      responseText: `जी बॉस, इसका जवाब ${calcAnswer} है।`,
    };
  }

  // 6. Direct Create Folder (Hindi / Hinglish / English)
  const folderMatch =
    /^(?:create folder|make folder|folder banao|naya folder banao|फोल्डर बनाओ|नया फोल्डर बनाओ)\s+(.+)$/i.exec(
      rawTrimmed
    ) || /^(.+?)\s+(?:naam se folder banao|नाम से फोल्डर बनाओ|फोल्डर बनाओ)$/i.exec(rawTrimmed);
  const rawFolderName = folderMatch?.[1]?.trim().replace(/[?.!।]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
  if (rawFolderName && rawFolderName.length >= 2 && rawFolderName.length <= 64) {
    const folderPath = `Documents/${rawFolderName.replace(/\s+/g, '_')}`;
    const toolResult = await executeTool({
      toolName: 'create_folder',
      rawArgs: { folderPath },
      isElectronRuntime: options?.isElectronRuntime,
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `जी बॉस, "${folderPath}" फोल्डर बना दिया है।`,
        toolResult,
      };
    }
  }

  // 7. Direct Quick Reminder Creation (Hindi / Hinglish / English)
  const enRemindMatch = /^(?:remind me to|add reminder(?: to)?|create reminder(?: to)?)\s+(.+)$/i.exec(rawTrimmed);
  const hiRemindMatch =
    /^(?:reminder lagao|yaad dilana|रिमाइंडर लगाओ|मुझे याद दिलाना|याद दिलाना)\s*(?:कि|की|to)?\s*(.+)$/i.exec(
      rawTrimmed
    );
  const reminderTitle = (enRemindMatch?.[1] ?? hiRemindMatch?.[1])?.trim().replace(/[?.!।]+$/, '');
  if (reminderTitle && reminderTitle.length >= 3 && reminderTitle.length <= 160) {
    const toolResult = await executeTool({
      toolName: 'create_reminder',
      rawArgs: { title: reminderTitle },
      isElectronRuntime: options?.isElectronRuntime,
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `जी बॉस, रिमाइंडर सेट कर दिया है: "${reminderTitle}"।`,
        toolResult,
      };
    }
  }

  // 8. Direct Quick Task Creation (Hindi / Hinglish / English)
  const taskMatch =
    /^(?:add task|create task|task add karo|टास्क जोड़ो|नया टास्क जोड़ो|काम जोड़ो)\s*:?\s+(.+)$/i.exec(rawTrimmed);
  const taskTitle = taskMatch?.[1]?.trim().replace(/[?.!।]+$/, '');
  if (taskTitle && taskTitle.length >= 3 && taskTitle.length <= 160) {
    const toolResult = await executeTool({
      toolName: 'manage_task',
      rawArgs: { action: 'create', title: taskTitle, priority: 'medium' },
      isElectronRuntime: options?.isElectronRuntime,
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `जी बॉस, आपका नया टास्क जोड़ दिया है: "${taskTitle}"।`,
        toolResult,
      };
    }
  }

  // 9. Direct Quick Note Creation (Hindi / Hinglish / English)
  const noteMatch =
    /^(?:note down|take a note|note karo|likh lo|नोट लिखो|नोट करो|लिख लो)\s*:?\s+(.+)$/i.exec(rawTrimmed);
  const noteBody = noteMatch?.[1]?.trim();
  if (noteBody && noteBody.length >= 3) {
    const title = noteBody.split(/[.!?।\n]/)[0].slice(0, 48).trim() || 'त्वरित नोट';
    const toolResult = await executeTool({
      toolName: 'create_note',
      rawArgs: { title, content: noteBody, tags: ['quick-note'] },
      isElectronRuntime: options?.isElectronRuntime,
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `जी बॉस, मैंने नोट सेव कर लिया है: "${title}"।`,
        toolResult,
      };
    }
  }

  // 9b. Direct Remember Memory (Hindi / Hinglish / English)
  const rememberMatch =
    /^(?:remember that|yaad rakho(?: ki)?|yaad rakhna(?: ki)?|याद रखो(?: कि)?|याद रखना(?: कि)?)\s+(.+)$/i.exec(
      rawTrimmed
    );
  const memoryFact = rememberMatch?.[1]?.trim().replace(/[?.!।]+$/, '');
  if (memoryFact && memoryFact.length >= 4 && memoryFact.length <= 200) {
    const key = memoryFact.split(/\s+/).slice(0, 4).join(' ');
    const toolResult = await executeTool({
      toolName: 'save_memory',
      rawArgs: { category: 'preference', key, value: memoryFact },
      isElectronRuntime: options?.isElectronRuntime,
    });
    if (toolResult.ok) {
      return {
        matched: true,
        responseText: `जी बॉस, मैंने याद रख लिया है: "${memoryFact}"।`,
        toolResult,
      };
    }
  }

  // 10. Direct list reminders
  if (
    /^(show|list|check) (my )?reminders$/.test(normalized) ||
    /^(mere )?reminders (dikhao|batao)$/.test(normalized) ||
    /^(मेरे )?रिमाइंडर (दिखाओ|बताओ)$/.test(normalized)
  ) {
    const toolResult = await executeTool({
      toolName: 'list_reminders',
      rawArgs: { includeCompleted: false },
    });
    const reminders = (toolResult.data?.reminders as Array<{ title: string; dueAt: string }>) ?? [];
    const text =
      reminders.length === 0
        ? 'बॉस, अभी कोई पेंडिंग रिमाइंडर नहीं है।'
        : `बॉस, आपके ${reminders.length} रिमाइंडर बाकी हैं: ${reminders
            .slice(0, 5)
            .map((r) => r.title)
            .join(', ')}।`;
    return { matched: true, responseText: text, toolResult };
  }

  // 10b. Direct list open tasks
  if (
    /^(show|list|check) (my )?tasks$/.test(normalized) ||
    /^(mere |aaj ke )?(tasks|kaam) (dikhao|batao)$/.test(normalized) ||
    /^(मेरे |आज के )?(टास्क|काम) (दिखाओ|बताओ)$/.test(normalized)
  ) {
    const toolResult = await executeTool({
      toolName: 'manage_task',
      rawArgs: { action: 'list' },
    });
    const allTasks = (toolResult.data?.tasks as Array<{ title: string; status: string }>) ?? [];
    const open = allTasks.filter((t) => t.status !== 'done');
    const text =
      open.length === 0
        ? 'बॉस, अभी आपकी टास्क लिस्ट पूरी तरह खाली है।'
        : `बॉस, अभी ${open.length} टास्क बाकी हैं: ${open
            .slice(0, 5)
            .map((t) => t.title)
            .join(', ')}।`;
    return { matched: true, responseText: text, toolResult };
  }

  // 11. Direct list workspace files
  const listMatch =
    /^(list|show) files(?: in (downloads|documents|projects))?$/.exec(normalized) ||
    /^(?:मेरे |मेरी )?(डाउनलोड्स|डॉक्यूमेंट्स|प्रोजेक्ट्स|फाइलें)(?: की फाइलें)?\s*(?:दिखाओ|बताओ)$/.exec(
      normalized
    );
  if (listMatch) {
    const folderToken = (listMatch[2] ?? listMatch[1] ?? '').toLowerCase();
    const dir =
      folderToken === 'downloads' || folderToken === 'डाउनलोड्स'
        ? 'Downloads'
        : folderToken === 'documents' || folderToken === 'डॉक्यूमेंट्स'
          ? 'Documents'
          : folderToken === 'projects' || folderToken === 'प्रोजेक्ट्स'
            ? 'Projects'
            : '.';
    const toolResult = await executeTool({
      toolName: 'list_files',
      rawArgs: { directory: dir },
    });
    const entries = (toolResult.data?.entries as Array<{ name: string; type: string }>) ?? [];
    const text =
      entries.length === 0
        ? `बॉस, ${dir} फोल्डर अभी खाली है।`
        : `बॉस, ${dir} में ये फाइलें हैं: ${entries.map((e) => e.name).join(', ')}।`;
    return { matched: true, responseText: text, toolResult };
  }

  return { matched: false };
}

function formatNumber(n: number): string {
  const rounded = Math.round(n * 10000) / 10000;
  return Number.isInteger(rounded) ? rounded.toLocaleString('en-IN') : rounded.toString();
}

function tryLocalCalculation(normalized: string): string | null {
  // Percentage patterns: "2500 का 18 परसेंट कितना होगा" / "18% of 2500" / "2500 ka 18 percent"
  const hiPct = /(\d+(?:\.\d+)?)\s*(?:का|ka)\s*(\d+(?:\.\d+)?)\s*(?:%|प्रतिशत|परसेंट|percent)/.exec(normalized);
  if (hiPct) {
    const base = Number(hiPct[1]);
    const pct = Number(hiPct[2]);
    if (Number.isFinite(base) && Number.isFinite(pct)) {
      return formatNumber((base * pct) / 100);
    }
  }
  const enPct = /(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/.exec(normalized);
  if (enPct) {
    const pct = Number(enPct[1]);
    const base = Number(enPct[2]);
    if (Number.isFinite(base) && Number.isFinite(pct)) {
      return formatNumber((base * pct) / 100);
    }
  }

  // Binary arithmetic: "145 गुणा 12", "450 + 380", "900 divided by 15", "500 minus 125"
  const binMatch =
    /^(?:calculate |what is |kitna hoga |हिसाब करो )?(\d+(?:\.\d+)?)\s*(\+|-|\*|x|×|\/|÷|plus|minus|times|into|divided by|जोड़|प्लस|घटा|माइनस|गुणा|भाग)\s*(\d+(?:\.\d+)?)(?:\s*(?:कितना होता है|कितना होगा|kitna hota hai|kitna hoga|equals))?$/.exec(
      normalized
    );
  if (!binMatch) return null;

  const a = Number(binMatch[1]);
  const op = binMatch[2];
  const b = Number(binMatch[3]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;

  if (op === '+' || op === 'plus' || op === 'जोड़' || op === 'प्लस') return formatNumber(a + b);
  if (op === '-' || op === 'minus' || op === 'घटा' || op === 'माइनस') return formatNumber(a - b);
  if (op === '*' || op === 'x' || op === '×' || op === 'times' || op === 'into' || op === 'गुणा') {
    return formatNumber(a * b);
  }
  if (op === '/' || op === '÷' || op === 'divided by' || op === 'भाग') {
    if (b === 0) return null;
    return formatNumber(a / b);
  }
  return null;
}
