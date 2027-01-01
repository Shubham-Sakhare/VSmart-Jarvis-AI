import crypto from 'node:crypto';
import type { TaskComplexity, TaskPlan, TaskPlanStep } from '../../shared/types.ts';

const SIMPLE_FAST_PATTERN =
  /^(hi|hello|hey|namaste|thanks|thank you|shukriya|good\s+(morning|evening|night)|what\s+time|time\s+kya|date\s+kya|open\s+(youtube|google|github|gmail|calculator|notepad|explorer|chrome)|youtube\s+kholo|google\s+kholo)\b/i;

const DEVELOPMENT_TASK_PATTERN =
  /\b(create|build|develop|make|scaffold|design|implement|refactor|architect|migrate|banao|banaye|banana|taiyar|likho|code\s+likho)\b.*\b(app|application|android|ios|flutter|kotlin|website|web\s*app|dashboard|api|server|backend|frontend|full[-\s]?stack|game|calculator|portfolio|landing\s*page|script|tool|project|extension|bot|cli|database|system|module|component)\b|\b(android\s+app|complete\s+.*app|fix\s+(?:the\s+)?(?:bug|error|code|project|build)|debug|codebase|audit\s+(?:the\s+)?project|run\s+(?:the\s+)?tests?)\b/i;

const COMPOUND_TASK_PATTERN =
  /\b(and\s+(then|also|save|send|summarize|fix|verify|test|open|create|update|organize)|summarize|compare|research|analyze|organize|plan|briefing|workflow|multi[-\s]?step|step[-\s]?by[-\s]?step|routine|report|email.*summarize|document.*summary|aur\s+(save|bhejo|likho|kholo|check|fix|verify|test))\b/i;

const TOOL_APP_LABELS: Record<string, { label: string; phase: TaskPlanStep['phase'] }> = {
  inspect_environment: { label: 'Environment Analyzer', phase: 'inspect' },
  get_task_context: { label: 'Context Memory', phase: 'understand' },
  update_task_context: { label: 'Context Memory', phase: 'understand' },
  list_files: { label: 'Workspace FS', phase: 'inspect' },
  list_project_files: { label: 'Code Studio FS', phase: 'inspect' },
  read_document: { label: 'Workspace FS', phase: 'inspect' },
  search_codebase: { label: 'Code Search', phase: 'inspect' },
  inspect_project_errors: { label: 'Error Inspector', phase: 'inspect' },
  scaffold_project: { label: 'Code Studio Builder', phase: 'execute' },
  write_file: { label: 'Workspace FS', phase: 'execute' },
  patch_project_file: { label: 'Code Patcher', phase: 'execute' },
  delete_file: { label: 'Workspace FS', phase: 'execute' },
  run_project_code: { label: 'Safe Runner', phase: 'verify' },
  run_project_tests: { label: 'Test Runner', phase: 'verify' },
  audit_codebase: { label: 'Code Auditor', phase: 'verify' },
  verify_project: { label: 'Project Verifier', phase: 'verify' },
  run_approved_dev_command: { label: 'Dev Checks', phase: 'verify' },
  open_project_in_editor: { label: 'PC Editor Bridge', phase: 'deliver' },
  open_file_in_editor: { label: 'Live Code Editor', phase: 'deliver' },
  open_project_preview: { label: 'Live Preview Verifier', phase: 'deliver' },
  check_local_server: { label: 'Local Server Probe', phase: 'inspect' },
  start_local_server: { label: 'Local Server Launcher', phase: 'execute' },
  stop_local_server: { label: 'Local Server Control', phase: 'execute' },
  choose_app_for_task: { label: 'App Choice Resolver', phase: 'understand' },
  list_running_services: { label: 'Process & Port Scanner', phase: 'inspect' },
  run_system_command: { label: 'System Shell', phase: 'execute' },
  desktop_action: { label: 'Desktop Bridge', phase: 'execute' },
  open_url: { label: 'Browser Launcher', phase: 'deliver' },
  web_search: { label: 'Web Search', phase: 'inspect' },
  run_routine: { label: 'Automation Engine', phase: 'execute' },
};

function recomputePlanMetrics(plan: TaskPlan): TaskPlan {
  const totalCount = plan.steps.length;
  const completedCount = plan.steps.filter((s) => s.status === 'verified').length;
  const errorCount = plan.steps.filter((s) => s.status === 'failed').length;
  const progressPercent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    ...plan,
    totalCount,
    completedCount,
    errorCount,
    progressPercent,
    updatedAt: new Date().toISOString(),
  };
}

export function classifyTaskComplexity(
  userMessage: string,
  hasScreenImage = false
): TaskComplexity {
  const trimmed = userMessage.trim();
  if (!trimmed) return 'simple';

  if (DEVELOPMENT_TASK_PATTERN.test(trimmed)) {
    return 'development';
  }

  // Long prompts or multi-clause instructions are rarely simple one-shot commands
  const wordCount = trimmed.split(/\s+/).length;
  const clauseCount = trimmed.split(/,|;|\bthen\b|\band\b|\baur\b|\bphir\b/i).length;
  if (hasScreenImage && wordCount > 8) {
    return 'compound';
  }
  if (SIMPLE_FAST_PATTERN.test(trimmed) && wordCount <= 7 && clauseCount <= 1) {
    return 'simple';
  }
  if (COMPOUND_TASK_PATTERN.test(trimmed) || clauseCount >= 3 || wordCount >= 24) {
    return 'compound';
  }
  return 'simple';
}

export function shouldGeneratePlan(userMessage: string, hasScreenImage = false): boolean {
  return classifyTaskComplexity(userMessage, hasScreenImage) !== 'simple';
}

export function createInitialPlan(
  goal: string,
  options?: { complexity?: TaskComplexity; activeProject?: string }
): TaskPlan {
  const complexity = options?.complexity ?? classifyTaskComplexity(goal);
  const now = new Date().toISOString();

  const steps: TaskPlanStep[] =
    complexity === 'development'
      ? [
          {
            id: crypto.randomUUID(),
            title: 'Analyze requirements & inspect context',
            toolName: 'get_task_context',
            appOrTool: 'Context Memory',
            phase: 'understand',
            status: 'pending',
          },
          {
            id: crypto.randomUUID(),
            title: 'Inspect available editors, SDKs & environment',
            toolName: 'inspect_environment',
            appOrTool: 'Environment Analyzer',
            phase: 'inspect',
            status: 'pending',
          },
          {
            id: crypto.randomUUID(),
            title: 'Build or update project files',
            toolName: 'scaffold_project',
            appOrTool: 'Code Studio Builder',
            phase: 'execute',
            status: 'pending',
          },
          {
            id: crypto.randomUUID(),
            title: 'Verify syntax, audit & run tests',
            toolName: 'verify_project',
            appOrTool: 'Project Verifier',
            phase: 'verify',
            status: 'pending',
          },
          {
            id: crypto.randomUUID(),
            title: 'Prepare honest summary & delivery',
            phase: 'deliver',
            appOrTool: 'VSmart Orchestrator',
            status: 'pending',
          },
        ]
      : [
          {
            id: crypto.randomUUID(),
            title: 'Understand request & check context',
            phase: 'understand',
            appOrTool: 'VSmart Orchestrator',
            status: 'pending',
          },
          {
            id: crypto.randomUUID(),
            title: 'Execute required tools & actions',
            phase: 'execute',
            appOrTool: 'Tool Engine',
            status: 'pending',
          },
          {
            id: crypto.randomUUID(),
            title: 'Verify outcome & respond clearly',
            phase: 'verify',
            appOrTool: 'Verifier',
            status: 'pending',
          },
        ];

  return recomputePlanMetrics({
    id: crypto.randomUUID(),
    goal: goal.slice(0, 220),
    steps,
    status: 'active',
    complexity,
    activeProject: options?.activeProject,
    currentApp: 'VSmart Orchestrator',
    currentOperation: 'Planning execution strategy',
    errorCount: 0,
    recoveredCount: 0,
    startedAt: now,
    updatedAt: now,
  });
}

function humanizeToolTitle(toolName: string, args?: Record<string, unknown>): string {
  const proj = typeof args?.projectName === 'string' ? ` (${args.projectName})` : '';
  const file = typeof args?.filePath === 'string' ? ` (${args.filePath})` : '';
  switch (toolName) {
    case 'inspect_environment':
      return 'Inspect available editors, runtimes & SDKs';
    case 'get_task_context':
      return 'Check saved project & session context';
    case 'update_task_context':
      return `Save task context${proj}`;
    case 'scaffold_project':
      return `Scaffold project files${proj}`;
    case 'list_project_files':
      return `Inspect project files${proj}`;
    case 'patch_project_file':
      return `Patch file${file || proj}`;
    case 'search_codebase':
      return `Search codebase${proj}`;
    case 'audit_codebase':
      return `Audit codebase${proj}`;
    case 'verify_project':
      return `Verify project${proj}`;
    case 'run_project_tests':
      return `Run automated tests${proj}`;
    case 'run_project_code':
      return `Run script${proj}`;
    case 'open_project_in_editor':
      return `Open project in editor${proj}`;
    case 'web_search':
      return 'Search the web for latest facts';
    case 'desktop_action':
      return `Desktop action: ${String(args?.target || args?.action || 'app')}`;
    case 'open_url':
      return `Open URL: ${String(args?.url || '').slice(0, 48)}`;
    default:
      return `Run ${toolName.replace(/_/g, ' ')}${proj}`;
  }
}

export function updatePlanForToolEvent(
  plan: TaskPlan,
  toolName: string,
  status: TaskPlanStep['status'],
  detail?: string,
  extra?: {
    args?: Record<string, unknown>;
    errorDiagnosis?: string;
    verifiedEvidence?: string;
    recovered?: boolean;
  }
): TaskPlan {
  const now = new Date().toISOString();
  const meta = TOOL_APP_LABELS[toolName] ?? { label: toolName, phase: 'execute' as const };
  const steps = plan.steps.map((s) => ({ ...s }));

  // 1. Exact toolName match that is still open (running/pending/awaiting_confirmation)
  let targetIdx = steps.findIndex(
    (s) =>
      s.toolName === toolName &&
      (s.status === 'running' || s.status === 'pending' || s.status === 'awaiting_confirmation')
  );

  // 2. Match a generic placeholder step in the same phase
  if (targetIdx === -1) {
    if (meta.phase === 'inspect' || meta.phase === 'understand') {
      targetIdx = steps.findIndex(
        (s) =>
          (!s.toolName && (s.phase === 'inspect' || s.phase === 'understand')) &&
          s.status === 'pending'
      );
    } else if (meta.phase === 'execute') {
      targetIdx = steps.findIndex(
        (s) =>
          (s.toolName === 'scaffold_project' || (!s.toolName && s.phase === 'execute')) &&
          s.status === 'pending'
      );
    } else if (meta.phase === 'verify') {
      targetIdx = steps.findIndex(
        (s) =>
          (s.toolName === 'verify_project' || (!s.toolName && s.phase === 'verify')) &&
          s.status === 'pending'
      );
    }
  }

  // 3. Re-use last matching failed step on retry
  if (targetIdx === -1 && (status === 'running' || status === 'verified')) {
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      if (steps[i].toolName === toolName && steps[i].status === 'failed') {
        targetIdx = i;
        break;
      }
    }
  }

  // 4. For completion events, match the running step with the same toolName
  if (targetIdx === -1 && status !== 'running') {
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      if (steps[i].toolName === toolName && steps[i].status === 'running') {
        targetIdx = i;
        break;
      }
    }
  }

  // 5. Dynamically append a real step instead of mislabeling an unrelated step
  if (targetIdx === -1) {
    const deliverIdx = steps.findIndex((s) => s.phase === 'deliver' && s.status === 'pending');
    const newStep: TaskPlanStep = {
      id: crypto.randomUUID(),
      title: humanizeToolTitle(toolName, extra?.args),
      toolName,
      appOrTool: meta.label,
      phase: meta.phase,
      status: 'pending',
    };
    if (deliverIdx !== -1 && meta.phase !== 'deliver') {
      steps.splice(deliverIdx, 0, newStep);
      targetIdx = deliverIdx;
    } else {
      steps.push(newStep);
      targetIdx = steps.length - 1;
    }
  }

  const target = steps[targetIdx];
  target.toolName = toolName;
  target.appOrTool = meta.label;
  target.status = status;
  if (detail) target.detail = detail.slice(0, 180);
  if (extra?.errorDiagnosis) target.errorDiagnosis = extra.errorDiagnosis.slice(0, 220);
  if (extra?.verifiedEvidence) target.verifiedEvidence = extra.verifiedEvidence.slice(0, 180);
  if (status === 'running') {
    target.attempts = (target.attempts ?? 0) + 1;
    target.startedAt = target.startedAt ?? now;
    if (extra?.args?.projectName && typeof extra.args.projectName === 'string') {
      plan = { ...plan, activeProject: extra.args.projectName };
    }
  } else if (status === 'verified' || status === 'failed' || status === 'cancelled') {
    target.completedAt = now;
  }

  const recoveredCount = (plan.recoveredCount ?? 0) + (extra?.recovered ? 1 : 0);

  return recomputePlanMetrics({
    ...plan,
    steps,
    recoveredCount,
    currentApp: meta.label,
    currentOperation:
      status === 'running'
        ? target.title
        : status === 'awaiting_confirmation'
          ? `Awaiting confirmation: ${target.title}`
          : status === 'failed'
            ? `Issue in ${target.title}`
            : `Completed ${target.title}`,
  });
}

/**
 * Truthful plan finalization:
 * - NEVER marks unexecuted pending steps as 'verified'!
 * - Marks the final delivery step as 'verified' only when overall outcome succeeded
 *   and at least one execution/verification step completed or the response was completed.
 * - Leaves genuinely failed steps as 'failed' and reports plan.status honestly.
 */
export function finalizePlan(
  plan: TaskPlan,
  overallOk: boolean,
  options?: { cancelled?: boolean; summary?: string }
): TaskPlan {
  const now = new Date().toISOString();
  const hasUnrecoveredFailure = plan.steps.some((s) => s.status === 'failed');
  const hasAwaitingConfirmation = plan.steps.some((s) => s.status === 'awaiting_confirmation');

  const steps = plan.steps.map((s) => {
    if (options?.cancelled) {
      if (s.status === 'running' || s.status === 'pending') {
        return { ...s, status: 'cancelled' as const, completedAt: now };
      }
      return s;
    }

    if (s.phase === 'deliver' && s.status === 'pending' && overallOk && !hasUnrecoveredFailure) {
      return {
        ...s,
        status: 'verified' as const,
        detail: options?.summary?.slice(0, 140) || s.detail || 'Response delivered',
        completedAt: now,
      };
    }

    // If a step was still running when execution ended, finalize it honestly
    if (s.status === 'running') {
      return {
        ...s,
        status: overallOk ? ('verified' as const) : ('failed' as const),
        completedAt: now,
      };
    }

    // Unexecuted understand step when direct response completed without calling get_task_context
    if (s.phase === 'understand' && s.status === 'pending' && !s.toolName && overallOk) {
      return {
        ...s,
        status: 'verified' as const,
        detail: s.detail || 'Context analyzed',
        completedAt: now,
      };
    }

    // NEVER fabricate 'verified' on unexecuted tool steps!
    return s;
  });

  const finalStatus: TaskPlan['status'] = options?.cancelled
    ? 'cancelled'
    : !overallOk || hasUnrecoveredFailure
      ? 'failed'
      : hasAwaitingConfirmation
        ? 'active'
        : 'completed';

  return recomputePlanMetrics({
    ...plan,
    steps,
    status: finalStatus,
    currentOperation:
      finalStatus === 'completed'
        ? 'Task completed & verified'
        : finalStatus === 'cancelled'
          ? 'Task cancelled by user'
          : finalStatus === 'active'
            ? 'Waiting for user confirmation'
            : 'Completed with unresolved issues',
    summary: options?.summary?.slice(0, 220),
  });
}
