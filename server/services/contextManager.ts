import fs from 'node:fs';
import path from 'node:path';
import type { ProjectContextRecord, SessionTaskContext } from '../../shared/types.ts';
import { sanitizeProjectName } from './projectStudioService.ts';

interface ContextStoreSchema {
  sessions: Record<string, SessionTaskContext>;
  projects: Record<string, ProjectContextRecord>;
}

const BASE_WRITABLE_DIR = process.env.VSMART_USER_DATA_DIR?.trim()
  ? path.resolve(process.env.VSMART_USER_DATA_DIR.trim())
  : process.cwd();
const DATA_DIR = path.resolve(BASE_WRITABLE_DIR, 'server', 'data');
const CONTEXT_STORE_PATH = path.join(DATA_DIR, 'vsmart_context.json');

const MAX_SESSIONS = 60;
const MAX_PROJECTS = 60;
const MAX_COMPLETED_OPS = 20;
const MAX_KEY_FILES = 30;

function emptyStore(): ContextStoreSchema {
  return { sessions: {}, projects: {} };
}

function readContextStore(): ContextStoreSchema {
  try {
    if (!fs.existsSync(CONTEXT_STORE_PATH)) {
      return emptyStore();
    }
    const raw = fs.readFileSync(CONTEXT_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ContextStoreSchema>;
    return {
      sessions: parsed && typeof parsed.sessions === 'object' && parsed.sessions ? parsed.sessions : {},
      projects: parsed && typeof parsed.projects === 'object' && parsed.projects ? parsed.projects : {},
    };
  } catch {
    return emptyStore();
  }
}

function writeContextStore(store: ContextStoreSchema): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  // Trim oldest records to keep context file bounded and fast
  const sessionEntries = Object.entries(store.sessions).sort((a, b) =>
    (b[1].updatedAt || '').localeCompare(a[1].updatedAt || '')
  );
  const projectEntries = Object.entries(store.projects).sort((a, b) =>
    (b[1].updatedAt || '').localeCompare(a[1].updatedAt || '')
  );

  const bounded: ContextStoreSchema = {
    sessions: Object.fromEntries(sessionEntries.slice(0, MAX_SESSIONS)),
    projects: Object.fromEntries(projectEntries.slice(0, MAX_PROJECTS)),
  };

  const tmpPath = `${CONTEXT_STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(bounded, null, 2), 'utf8');
  fs.renameSync(tmpPath, CONTEXT_STORE_PATH);
}

export function sanitizeSessionId(raw?: string): string {
  const cleaned = String(raw ?? 'default')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  return cleaned || 'default';
}

export function getSessionContext(sessionId?: string): SessionTaskContext {
  const sid = sanitizeSessionId(sessionId);
  const store = readContextStore();
  return (
    store.sessions[sid] ?? {
      sessionId: sid,
      completedOperations: [],
      answeredPreferences: {},
      updatedAt: new Date().toISOString(),
    }
  );
}

export function getProjectContext(projectName?: string): ProjectContextRecord | null {
  if (!projectName?.trim()) return null;
  const slug = sanitizeProjectName(projectName);
  if (!slug) return null;
  const store = readContextStore();
  return store.projects[slug] ?? null;
}

export function listProjectContexts(): ProjectContextRecord[] {
  const store = readContextStore();
  return Object.values(store.projects).sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
}

export function clearSessionContext(sessionId?: string): boolean {
  const sid = sanitizeSessionId(sessionId);
  const store = readContextStore();
  if (!store.sessions[sid]) return false;
  delete store.sessions[sid];
  writeContextStore(store);
  return true;
}

export interface EditorPreferenceMatch {
  editorId: string;
  editorName: string;
  source: 'message' | 'project_context' | 'session_context';
}

const EDITOR_PATTERNS: Array<{ regex: RegExp; id: string; name: string }> = [
  { regex: /\b(android\s*studio)\b/i, id: 'android_studio', name: 'Android Studio' },
  { regex: /\b(visual\s*studio\s*code|vs\s*code|vscode)\b/i, id: 'vscode', name: 'VS Code' },
  { regex: /\b(cursor\s*(?:ide|editor)?)\b/i, id: 'cursor', name: 'Cursor' },
  { regex: /\b(windsurf)\b/i, id: 'windsurf', name: 'Windsurf' },
  { regex: /\b(sublime\s*text|sublime)\b/i, id: 'sublime', name: 'Sublime Text' },
  { regex: /\b(webstorm)\b/i, id: 'webstorm', name: 'WebStorm' },
  { regex: /\b(pycharm)\b/i, id: 'pycharm', name: 'PyCharm' },
  { regex: /\b(intellij)\b/i, id: 'intellij', name: 'IntelliJ IDEA' },
  { regex: /\b(code\s*studio|vsmart\s*studio|built[-\s]?in\s*editor|in[-\s]?app\s*editor)\b/i, id: 'vsmart_code_studio', name: 'VSmart Code Studio' },
  { regex: /\b(notepad\+\+|notepadpp)\b/i, id: 'notepadpp', name: 'Notepad++' },
];

const FRAMEWORK_PATTERNS: Array<{ regex: RegExp; label: string; type: ProjectContextRecord['projectType'] }> = [
  { regex: /\b(android|kotlin|jetpack\s*compose|apk|gradle)\b/i, label: 'Android / Kotlin', type: 'android' },
  { regex: /\b(flutter|dart)\b/i, label: 'Flutter / Dart', type: 'flutter' },
  { regex: /\b(react\s*native|expo)\b/i, label: 'React Native', type: 'android' },
  { regex: /\b(next\.?js)\b/i, label: 'Next.js', type: 'web' },
  { regex: /\b(react|vite)\b/i, label: 'React / Vite', type: 'web' },
  { regex: /\b(vue|nuxt)\b/i, label: 'Vue', type: 'web' },
  { regex: /\b(django|fastapi|flask|python)\b/i, label: 'Python', type: 'python' },
  { regex: /\b(express|node\.?js|typescript)\b/i, label: 'Node.js / TypeScript', type: 'node' },
  { regex: /\b(electron)\b/i, label: 'Electron', type: 'desktop' },
  { regex: /\b(html|css|javascript|website|web\s*app|portfolio|landing\s*page|dashboard|calculator|game)\b/i, label: 'HTML / CSS / JS', type: 'web' },
];

export function detectEditorInText(text: string): { id: string; name: string } | null {
  for (const pat of EDITOR_PATTERNS) {
    if (pat.regex.test(text)) {
      return { id: pat.id, name: pat.name };
    }
  }
  return null;
}

export function detectFrameworkInText(
  text: string
): { label: string; type: ProjectContextRecord['projectType'] } | null {
  for (const pat of FRAMEWORK_PATTERNS) {
    if (pat.regex.test(text)) {
      return { label: pat.label, type: pat.type };
    }
  }
  return null;
}

export function extractExplicitProjectName(text: string): string | null {
  const patterns = [
    /(?:project(?:\s+name)?|app(?:\s+name)?|folder(?:\s+name)?|website(?:\s+name)?)\s*(?:is|called|named|ka\s+naam|name\s*[:=]|[:=])\s*["'`]?([a-zA-Z0-9][a-zA-Z0-9_-]{1,40})["'`]?/i,
    /(?:naam|name)\s+["'`]([a-zA-Z0-9][a-zA-Z0-9_-]{1,40})["'`]/i,
    /["'`]([a-zA-Z0-9][a-zA-Z0-9_-]{2,36})["'`]\s+(?:project|app|folder|website)\b/i,
    /\b(?:in|for|update|fix|open|audit|test)\s+project\s+["'`]?([a-zA-Z0-9][a-zA-Z0-9_-]{1,40})["'`]?/i,
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (match?.[1]) {
      const candidate = match[1].trim();
      if (!/^(the|this|that|new|my|ek|ye|mera|code|web|app|android|react|html|css|js|file)$/i.test(candidate)) {
        const sanitized = sanitizeProjectName(candidate);
        if (sanitized) return sanitized;
      }
    }
  }
  return null;
}

export function resolvePreferredEditorFromContext(
  sessionId: string | undefined,
  userMessage: string,
  activeProjectName?: string
): EditorPreferenceMatch | null {
  const inline = detectEditorInText(userMessage);
  if (inline) {
    return { editorId: inline.id, editorName: inline.name, source: 'message' };
  }

  const projCtx = getProjectContext(activeProjectName);
  if (projCtx?.preferredEditorId && projCtx.preferredEditorName) {
    return {
      editorId: projCtx.preferredEditorId,
      editorName: projCtx.preferredEditorName,
      source: 'project_context',
    };
  }

  const sessCtx = getSessionContext(sessionId);
  if (sessCtx.preferredEditorId && sessCtx.preferredEditorName) {
    return {
      editorId: sessCtx.preferredEditorId,
      editorName: sessCtx.preferredEditorName,
      source: 'session_context',
    };
  }

  return null;
}

export function resolvePreferredApp(
  sessionId: string | undefined,
  category: string,
  activeProjectName?: string
): { appId: string; appName: string; source: 'project_context' | 'session_context' } | null {
  const normCat = category.trim().toLowerCase();
  if (normCat === 'code_editor' || normCat === 'editor') {
    const editorMatch = resolvePreferredEditorFromContext(sessionId, '', activeProjectName);
    if (editorMatch && editorMatch.source !== 'message') {
      return {
        appId: editorMatch.editorId,
        appName: editorMatch.editorName,
        source: editorMatch.source,
      };
    }
  }
  const sessCtx = getSessionContext(sessionId);
  if (normCat === 'browser' && sessCtx.preferredBrowserId && sessCtx.preferredBrowserName) {
    return {
      appId: sessCtx.preferredBrowserId,
      appName: sessCtx.preferredBrowserName,
      source: 'session_context',
    };
  }
  const saved = sessCtx.preferredApps?.[normCat];
  if (saved?.appId && saved?.appName) {
    return {
      appId: saved.appId,
      appName: saved.appName,
      source: 'session_context',
    };
  }
  return null;
}

export function setPreferredApp(
  sessionId: string | undefined,
  category: string,
  appId: string,
  appName: string,
  activeProjectName?: string
): SessionTaskContext {
  const normCat = category.trim().toLowerCase();
  const patch: Parameters<typeof updateSessionContext>[1] = {
    activeProjectName,
    preferredAppCategory: normCat,
    preferredAppId: appId,
    preferredAppName: appName,
  };
  if (normCat === 'code_editor' || normCat === 'editor') {
    patch.preferredEditorId = appId;
    patch.preferredEditorName = appName;
  } else if (normCat === 'browser') {
    patch.preferredBrowserId = appId;
    patch.preferredBrowserName = appName;
  }
  return updateSessionContext(sessionId, patch).session;
}

export function updateSessionContext(
  sessionId: string | undefined,
  patch: Partial<{
    activeProjectName: string;
    preferredEditorId: string;
    preferredEditorName: string;
    preferredBrowserId: string;
    preferredBrowserName: string;
    preferredBrowserMode: boolean;
    preferredAppCategory: string;
    preferredAppId: string;
    preferredAppName: string;
    lastFramework: string;
    lastIntent: string;
    lastError: string | null;
    completedOperation: string;
    preferenceKey: string;
    preferenceValue: string;
    projectType: ProjectContextRecord['projectType'];
    keyFiles: string[];
    projectStatus: ProjectContextRecord['lastStatus'];
    projectNoteKey: string;
    projectNoteValue: string;
  }>
): { session: SessionTaskContext; project: ProjectContextRecord | null } {
  const sid = sanitizeSessionId(sessionId);
  const now = new Date().toISOString();
  const store = readContextStore();

  const session: SessionTaskContext = store.sessions[sid] ?? {
    sessionId: sid,
    completedOperations: [],
    answeredPreferences: {},
    updatedAt: now,
  };

  if (patch.activeProjectName?.trim()) {
    const slug = sanitizeProjectName(patch.activeProjectName);
    if (slug) {
      session.activeProjectSlug = slug;
      session.activeProjectName = slug;
    }
  }
  if (patch.preferredEditorId) {
    session.preferredEditorId = patch.preferredEditorId.trim();
    session.answeredPreferences.editor = patch.preferredEditorName || patch.preferredEditorId;
  }
  if (patch.preferredEditorName) {
    session.preferredEditorName = patch.preferredEditorName.trim();
    session.answeredPreferences.editor = patch.preferredEditorName.trim();
  }
  if (patch.preferredBrowserId) {
    session.preferredBrowserId = patch.preferredBrowserId.trim();
    session.answeredPreferences.browser = patch.preferredBrowserName || patch.preferredBrowserId;
  }
  if (patch.preferredBrowserName) {
    session.preferredBrowserName = patch.preferredBrowserName.trim();
    session.answeredPreferences.browser = patch.preferredBrowserName.trim();
  }
  if (patch.preferredAppCategory && patch.preferredAppId && patch.preferredAppName) {
    const normCat = patch.preferredAppCategory.trim().toLowerCase().slice(0, 40);
    session.preferredApps = {
      ...(session.preferredApps ?? {}),
      [normCat]: {
        appId: patch.preferredAppId.trim(),
        appName: patch.preferredAppName.trim(),
        updatedAt: now,
      },
    };
    session.answeredPreferences[`app_${normCat}`] = patch.preferredAppName.trim();
  }
  if (typeof patch.preferredBrowserMode === 'boolean') {
    session.preferredBrowserMode = patch.preferredBrowserMode;
    session.answeredPreferences.open_in_browser = patch.preferredBrowserMode ? 'yes' : 'no';
  }
  if (patch.lastFramework) {
    session.lastFramework = patch.lastFramework.trim();
    session.answeredPreferences.framework = patch.lastFramework.trim();
  }
  if (patch.lastIntent) {
    session.lastIntent = patch.lastIntent.trim().slice(0, 240);
  }
  if (patch.lastError === null) {
    delete session.lastError;
  } else if (patch.lastError) {
    session.lastError = patch.lastError.trim().slice(0, 300);
  }
  if (patch.completedOperation?.trim()) {
    const op = patch.completedOperation.trim().slice(0, 140);
    session.completedOperations = [
      ...session.completedOperations.filter((item) => item !== op),
      op,
    ].slice(-MAX_COMPLETED_OPS);
  }
  if (patch.preferenceKey && patch.preferenceValue) {
    session.answeredPreferences[patch.preferenceKey.trim().slice(0, 48)] = patch.preferenceValue
      .trim()
      .slice(0, 160);
  }
  session.updatedAt = now;
  store.sessions[sid] = session;

  let project: ProjectContextRecord | null = null;
  const projectSlug = session.activeProjectSlug;
  if (projectSlug) {
    project = store.projects[projectSlug] ?? {
      slug: projectSlug,
      name: projectSlug,
      keyFiles: [],
      notes: {},
      updatedAt: now,
    };
    if (patch.lastFramework) project.framework = patch.lastFramework.trim();
    if (patch.projectType) project.projectType = patch.projectType;
    if (patch.preferredEditorId) project.preferredEditorId = patch.preferredEditorId.trim();
    if (patch.preferredEditorName) project.preferredEditorName = patch.preferredEditorName.trim();
    if (typeof patch.preferredBrowserMode === 'boolean') {
      project.openInBrowser = patch.preferredBrowserMode;
    }
    if (patch.keyFiles && patch.keyFiles.length > 0) {
      const merged = new Set([...project.keyFiles, ...patch.keyFiles.map((f) => f.trim()).filter(Boolean)]);
      project.keyFiles = Array.from(merged).slice(-MAX_KEY_FILES);
    }
    if (patch.projectStatus) {
      project.lastStatus = patch.projectStatus;
      if (patch.projectStatus === 'verified') {
        project.lastVerifiedAt = now;
        delete project.lastError;
      }
    }
    if (patch.lastError === null) {
      delete project.lastError;
    } else if (patch.lastError) {
      project.lastError = patch.lastError.trim().slice(0, 300);
    }
    if (patch.projectNoteKey && patch.projectNoteValue) {
      project.notes[patch.projectNoteKey.trim().slice(0, 48)] = patch.projectNoteValue
        .trim()
        .slice(0, 200);
    }
    project.updatedAt = now;
    store.projects[projectSlug] = project;
  }

  writeContextStore(store);
  return { session, project };
}

export function extractAndPersistContextFromUserMessage(
  sessionId: string | undefined,
  userMessage: string,
  activeProjectHint?: string
): { session: SessionTaskContext; project: ProjectContextRecord | null } {
  const explicitProject = extractExplicitProjectName(userMessage);
  const editor = detectEditorInText(userMessage);
  const framework = detectFrameworkInText(userMessage);
  const wantsBrowser =
    /\b(browser\s*(?:me|mein|m|in)?\s*(?:open|khol|dikhao|chala|run)|open\s+in\s+browser|live\s+preview)\b/i.test(
      userMessage
    )
      ? true
      : /\b(no\s+browser|without\s+browser|browser\s+nahi)\b/i.test(userMessage)
        ? false
        : undefined;

  return updateSessionContext(sessionId, {
    activeProjectName: explicitProject ?? activeProjectHint,
    preferredEditorId: editor?.id,
    preferredEditorName: editor?.name,
    preferredBrowserMode: wantsBrowser,
    lastFramework: framework?.label,
    projectType: framework?.type,
    lastIntent: userMessage.slice(0, 180),
  });
}

export function recordToolOutcomeInContext(
  sessionId: string | undefined,
  toolName: string,
  args: Record<string, unknown>,
  ok: boolean,
  summary: string,
  data?: Record<string, unknown>
): void {
  const projRaw =
    (typeof data?.projectName === 'string' ? data.projectName : undefined) ??
    (typeof args.projectName === 'string' ? args.projectName : undefined);

  const filesFromData: string[] = [];
  if (Array.isArray(data?.files)) {
    for (const f of data.files) {
      if (typeof f === 'string') filesFromData.push(f);
      else if (f && typeof f === 'object' && 'path' in f && typeof (f as { path: unknown }).path === 'string') {
        filesFromData.push((f as { path: string }).path);
      }
    }
  }
  if (typeof args.filePath === 'string') filesFromData.push(args.filePath);
  if (typeof data?.filePath === 'string') filesFromData.push(data.filePath);

  const editorId = typeof data?.editorId === 'string' ? data.editorId : undefined;
  const editorName = typeof data?.editorName === 'string' ? data.editorName : undefined;

  let projectStatus: ProjectContextRecord['lastStatus'] | undefined;
  if (toolName === 'verify_project' || toolName === 'run_project_tests') {
    projectStatus = ok ? 'verified' : 'needs_fixes';
  } else if (toolName === 'audit_codebase') {
    const errCount = typeof data?.errorCount === 'number' ? data.errorCount : 0;
    projectStatus = ok && errCount === 0 ? 'verified' : 'needs_fixes';
  } else if (toolName === 'scaffold_project') {
    projectStatus = ok ? 'created' : 'failed';
  } else if (toolName === 'patch_project_file' && ok) {
    projectStatus = 'active';
  }

  updateSessionContext(sessionId, {
    activeProjectName: projRaw,
    preferredEditorId: editorId,
    preferredEditorName: editorName,
    keyFiles: filesFromData,
    projectStatus,
    completedOperation: ok ? `${toolName}${projRaw ? `(${projRaw})` : ''}` : undefined,
    lastError: ok ? null : `${toolName}: ${summary}`,
  });
}

export function buildContextPromptBlock(sessionId: string | undefined, activeProjectHint?: string): string {
  const session = getSessionContext(sessionId);
  const targetProject = activeProjectHint?.trim() || session.activeProjectName;
  const project = getProjectContext(targetProject);

  const lines: string[] = [];
  if (session.activeProjectName) {
    lines.push(`- Active project: ${session.activeProjectName}`);
  }
  if (project?.framework || session.lastFramework) {
    lines.push(`- Known stack/framework: ${project?.framework ?? session.lastFramework}`);
  }
  if (project?.preferredEditorName || session.preferredEditorName) {
    lines.push(
      `- Preferred editor: ${project?.preferredEditorName ?? session.preferredEditorName} (id: ${project?.preferredEditorId ?? session.preferredEditorId})`
    );
  }
  if (typeof (project?.openInBrowser ?? session.preferredBrowserMode) === 'boolean') {
    lines.push(
      `- Open in browser preference: ${(project?.openInBrowser ?? session.preferredBrowserMode) ? 'yes' : 'no'}`
    );
  }
  if (project?.keyFiles && project.keyFiles.length > 0) {
    lines.push(`- Known project files (${project.keyFiles.length}): ${project.keyFiles.slice(-12).join(', ')}`);
  }
  if (project?.lastStatus) {
    lines.push(`- Project last status: ${project.lastStatus}${project.lastVerifiedAt ? ` (verified ${project.lastVerifiedAt})` : ''}`);
  }
  if (project?.notes && Object.keys(project.notes).length > 0) {
    const noteSummary = Object.entries(project.notes)
      .slice(-8)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
    lines.push(`- Saved project facts: ${noteSummary}`);
  }
  if (session.completedOperations.length > 0) {
    lines.push(`- Recent completed actions: ${session.completedOperations.slice(-8).join(' -> ')}`);
  }
  if (project?.lastError || session.lastError) {
    lines.push(`- Last unresolved error: ${project?.lastError ?? session.lastError}`);
  }

  if (lines.length === 0) return '';
  return [
    'ACTIVE TASK & PROJECT CONTEXT (reuse this automatically; NEVER ask the user again for information already present here, and keep separate projects isolated):',
    ...lines,
  ].join('\n');
}
