import type { ToolExecutionResult } from '../../../shared/types.ts';

export interface ToolHandlerContext {
  toolName: string;
  args: Record<string, unknown>;
  startedAt: number;
  sessionId?: string;
  isElectronRuntime?: boolean;
}

export type ToolHandler = (ctx: ToolHandlerContext) => Promise<ToolExecutionResult> | ToolExecutionResult;

export function okResult(
  toolName: string,
  summary: string,
  data: Record<string, unknown>,
  startedAt: number
): ToolExecutionResult {
  return {
    ok: true,
    toolName,
    status: 'completed',
    summary,
    data,
    verified: true,
    durationMs: Date.now() - startedAt,
  };
}

export function failResult(
  toolName: string,
  summary: string,
  startedAt: number,
  data?: Record<string, unknown>
): ToolExecutionResult {
  return {
    ok: false,
    toolName,
    status: 'failed',
    summary,
    ...(data ? { data } : {}),
    verified: false,
    durationMs: Date.now() - startedAt,
  };
}
