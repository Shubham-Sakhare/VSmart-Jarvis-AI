import type {
  ExecutionErrorCategory,
  ExecutionErrorDiagnosis,
  ToolExecutionResult,
} from '../../shared/types.ts';

function lowerSafe(value: unknown): string {
  return String(value ?? '').toLowerCase();
}

export function diagnoseToolFailure(
  toolName: string,
  result: Pick<ToolExecutionResult, 'status' | 'summary' | 'data'>
): ExecutionErrorDiagnosis {
  const combined = `${result.summary} ${JSON.stringify(result.data ?? {})}`.toLowerCase();

  if (result.status === 'desktop_bridge_required') {
    return {
      category: 'bridge_required',
      recoverable: false,
      retryableWithSameArgs: false,
      rootCause: `Action "${toolName}" requires the local Electron desktop runtime.`,
      suggestedStrategy:
        'Explain honestly that native OS control requires the VSmart Desktop app. Offer a safe web/workspace alternative (e.g., opening a preview URL or saving files in the workspace).',
    };
  }

  if (
    /path escapes|blocked for security|ssrf|private\/local|permission denied|eacces|eperm|unauthorized|forbidden/.test(
      combined
    )
  ) {
    return {
      category: 'permission_or_security',
      recoverable: false,
      retryableWithSameArgs: false,
      rootCause: 'Operation was blocked by workspace sandbox, security policy, or OS permissions.',
      suggestedStrategy:
        'Use a valid path strictly inside the allowed workspace/project directory or explain the security boundary clearly to the user.',
    };
  }

  if (/timeout|timed out|etimedout|aborted/.test(combined)) {
    return {
      category: 'timeout',
      recoverable: true,
      retryableWithSameArgs: true,
      rootCause: `Tool "${toolName}" exceeded its execution timeout.`,
      suggestedStrategy:
        'Try a narrower scope (e.g., fewer files or a single entry script), check for infinite loops, or retry once with simpler input.',
    };
  }

  if (
    /syntaxerror|unexpected token|parse error|unterminated|ts\d{4}|typeerror|referenceerror|bracket mismatch/.test(
      combined
    )
  ) {
    return {
      category: 'syntax_error',
      recoverable: true,
      retryableWithSameArgs: false,
      rootCause: 'Code syntax, typing, or runtime error detected.',
      suggestedStrategy:
        'Read the offending file lines, patch only the broken syntax/type/reference using patch_project_file, then re-verify with verify_project or run_project_tests.',
    };
  }

  if (/test failed|assertionerror|tests? failing|failCount|\bfailed\b.*test/.test(combined)) {
    return {
      category: 'test_failure',
      recoverable: true,
      retryableWithSameArgs: false,
      rootCause: 'Automated test suite reported failing assertions.',
      suggestedStrategy:
        'Inspect the failing test output and corresponding implementation file, fix the logic bug with patch_project_file, and re-run run_project_tests.',
    };
  }

  if (
    /cannot find module|module not found|enoent.*node_modules|not installed|command not found|missing sdk|android_home|gradle.*not found|flutter.*not found/.test(
      combined
    )
  ) {
    const isSdk = /android_home|gradle|flutter|java|python|adb|sdk|compiler/.test(combined);
    return {
      category: isSdk ? 'environment_missing' : 'missing_dependency',
      recoverable: !isSdk,
      retryableWithSameArgs: false,
      rootCause: isSdk
        ? 'Required local SDK, compiler, or CLI toolchain is not installed on this machine.'
        : 'Required module or dependency is missing in the project.',
      suggestedStrategy: isSdk
        ? 'Call inspect_environment to verify available tools. Generate the complete source project scaffold honestly, and clearly tell the user which local SDK is needed to compile/run natively.'
        : 'Check imports and project files; either use zero-dependency standard APIs or explain which package needs to be installed.',
    };
  }

  if (/not found|enoent|does not exist|no such file|unknown project|unknown routine/.test(combined)) {
    return {
      category: 'not_found',
      recoverable: true,
      retryableWithSameArgs: false,
      rootCause: 'Target file, project, app, or record does not exist at the requested path or name.',
      suggestedStrategy:
        'Inspect actual files/projects/apps first (list_project_files, list_files, or inspect_environment) and retry with the exact verified name or create the missing item.',
    };
  }

  if (/invalid|required|expected|must be|validation|schema|missing /.test(combined)) {
    return {
      category: 'invalid_args',
      recoverable: true,
      retryableWithSameArgs: false,
      rootCause: 'Tool received invalid or incomplete arguments.',
      suggestedStrategy:
        'Review the required parameter schema and retry with properly formatted, non-empty arguments.',
    };
  }

  if (/econnrefused|enotfound|fetch failed|network|502|503|504|offline/.test(combined)) {
    return {
      category: 'network_error',
      recoverable: true,
      retryableWithSameArgs: true,
      rootCause: 'External network or local service connection failed.',
      suggestedStrategy:
        'Retry once or switch to an offline/local alternative (e.g., workspace knowledge or web_search fallback). Report honestly if still unreachable.',
    };
  }

  const category: ExecutionErrorCategory = 'unknown';
  return {
    category,
    recoverable: true,
    retryableWithSameArgs: false,
    rootCause: result.summary || `Tool "${toolName}" failed without a specific diagnostic code.`,
    suggestedStrategy:
      'Inspect the current state/environment and try an alternative tool or approach rather than repeating the exact same failing call.',
  };
}

function stableNormalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableNormalize);
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      sorted[key] = stableNormalize(obj[key]);
    }
    return sorted;
  }
  if (typeof value === 'string') {
    return value.trim();
  }
  return value;
}

export function buildToolCallFingerprint(toolName: string, args: Record<string, unknown>): string {
  try {
    return `${toolName.toLowerCase()}::${JSON.stringify(stableNormalize(args))}`;
  } catch {
    return `${toolName.toLowerCase()}::${lowerSafe(Object.keys(args).join(','))}`;
  }
}

export interface LoopGuardDecision {
  allowed: boolean;
  reason?: string;
  diagnosis?: ExecutionErrorDiagnosis;
}

/**
 * Prevents infinite retry loops and duplicate failing tool calls while allowing
 * safe bounded retries for transient errors and fresh calls when arguments change.
 */
export class ToolLoopGuard {
  private readonly callCounts = new Map<string, number>();
  private readonly failedCounts = new Map<string, number>();
  private readonly readOnlyTools = new Set<string>([
    'list_files',
    'read_document',
    'search_memories',
    'list_reminders',
    'list_notes',
    'list_tasks',
    'list_routines',
    'list_project_files',
    'search_codebase',
    'inspect_environment',
    'get_task_context',
    'get_system_status',
    'get_morning_briefing',
    'web_search',
    'audit_codebase',
    'verify_project',
  ]);
  private readonly failedToolsSeen = new Set<string>();
  public recoveredCount = 0;

  check(toolName: string, args: Record<string, unknown>): LoopGuardDecision {
    const fp = buildToolCallFingerprint(toolName, args);
    const totalPrev = this.callCounts.get(fp) ?? 0;
    const failedPrev = this.failedCounts.get(fp) ?? 0;

    if (failedPrev >= 2) {
      return {
        allowed: false,
        reason: `Blocked duplicate failing call to "${toolName}" (already failed ${failedPrev} times with identical arguments). Try a different strategy, inspect the environment/files, or report the blocker honestly.`,
        diagnosis: {
          category: 'duplicate_call',
          recoverable: true,
          retryableWithSameArgs: false,
          rootCause: `Repeated identical failing invocation of "${toolName}".`,
          suggestedStrategy:
            'Change the tool arguments, fix the underlying file/error first, or use an alternative tool/approach.',
        },
      };
    }

    const isReadOnly = this.readOnlyTools.has(toolName);
    const maxSameCall = isReadOnly ? 3 : 2;
    if (totalPrev >= maxSameCall) {
      return {
        allowed: false,
        reason: `Blocked redundant call to "${toolName}" (already called ${totalPrev} times with identical arguments in this task). Reuse the previous result instead of repeating it.`,
        diagnosis: {
          category: 'duplicate_call',
          recoverable: true,
          retryableWithSameArgs: false,
          rootCause: `Redundant duplicate invocation of "${toolName}".`,
          suggestedStrategy: 'Proceed to the next logical step using the already-obtained result.',
        },
      };
    }

    return { allowed: true };
  }

  recordOutcome(
    toolName: string,
    args: Record<string, unknown>,
    ok: boolean
  ): { recovered: boolean } {
    const fp = buildToolCallFingerprint(toolName, args);
    this.callCounts.set(fp, (this.callCounts.get(fp) ?? 0) + 1);

    if (!ok) {
      this.failedCounts.set(fp, (this.failedCounts.get(fp) ?? 0) + 1);
      this.failedToolsSeen.add(toolName);
      return { recovered: false };
    }

    // If this tool previously failed during this task and now succeeds, count as recovered
    if (this.failedToolsSeen.has(toolName)) {
      this.failedToolsSeen.delete(toolName);
      this.recoveredCount += 1;
      return { recovered: true };
    }
    return { recovered: false };
  }
}
