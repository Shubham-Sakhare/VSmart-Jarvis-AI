import { getProjectContext, getSessionContext, updateSessionContext } from '../contextManager.ts';
import { filterEnvironmentReport } from '../environmentAnalyzer.ts';
import { listProjects } from '../projectStudioService.ts';
import { buildSystemBriefing, getLiveSystemTelemetry } from '../systemBriefing.ts';
import { listListeningPortsAndProcesses, probeLocalServer } from '../systemDiagnosticsService.ts';
import { failResult, okResult, type ToolHandler } from './types.ts';

export const systemInfoToolHandlers: Record<string, ToolHandler> = {
  get_system_status: ({ toolName, startedAt }) => {
    const telemetry = getLiveSystemTelemetry();
    return okResult(
      toolName,
      `System online: ${telemetry.usedRamGb}/${telemetry.totalRamGb} GB RAM (${telemetry.ramUsedPercent}%), ${telemetry.cpuCores} CPU cores, load ${telemetry.loadAvg1m}, uptime ${telemetry.uptimeFormatted}.`,
      { telemetry },
      startedAt
    );
  },

  get_daily_briefing: ({ toolName, startedAt }) => {
    const briefing = buildSystemBriefing();
    return okResult(toolName, briefing.spokenSummary, { briefing }, startedAt);
  },

  inspect_environment: ({ toolName, args, startedAt }) => {
    const category = (args.category ?? 'all') as 'all' | 'editors' | 'runtimes' | 'apps' | 'projects';
    const forceRefresh = Boolean(args.forceRefresh);
    const report = filterEnvironmentReport(category, forceRefresh);
    const editorsCount = Array.isArray(report.editors) ? report.editors.length : undefined;
    const runtimesCount = Array.isArray(report.runtimes) ? report.runtimes.length : undefined;
    const summaryParts: string[] = [];
    if (typeof report.osLabel === 'string') summaryParts.push(report.osLabel);
    if (editorsCount !== undefined) summaryParts.push(`${editorsCount} editor(s)`);
    if (runtimesCount !== undefined) summaryParts.push(`${runtimesCount} runtime(s)/SDK(s)`);
    if (typeof report.installedAppsCount === 'number') summaryParts.push(`${report.installedAppsCount} OS app(s)`);
    if (Array.isArray(report.workspaceProjects)) {
      summaryParts.push(`${report.workspaceProjects.length} workspace project(s)`);
    }

    return okResult(
      toolName,
      `Environment inspected (${category}): ${summaryParts.join(', ') || 'ready'}.`,
      report,
      startedAt
    );
  },

  get_task_context: ({ toolName, args, startedAt, sessionId }) => {
    const session = getSessionContext(sessionId);
    const requestedProject =
      typeof args.projectName === 'string' && args.projectName.trim()
        ? args.projectName.trim()
        : session.activeProjectName;
    const project = getProjectContext(requestedProject);
    const summary = project
      ? `Active context: project="${project.name}"${project.framework ? `, framework="${project.framework}"` : ''}${project.preferredEditorName ? `, editor="${project.preferredEditorName}"` : ''}${project.lastStatus ? `, status="${project.lastStatus}"` : ''}.`
      : session.activeProjectName || session.preferredEditorName || session.lastFramework
        ? `Session context: project="${session.activeProjectName ?? 'none'}", editor="${session.preferredEditorName ?? 'unspecified'}", framework="${session.lastFramework ?? 'unspecified'}".`
        : 'No saved project or editor context yet for this session.';
    return okResult(toolName, summary, { session, project }, startedAt);
  },

  update_task_context: ({ toolName, args, startedAt, sessionId }) => {
    const updated = updateSessionContext(sessionId, {
      activeProjectName: typeof args.activeProjectName === 'string' ? args.activeProjectName : undefined,
      lastFramework: typeof args.framework === 'string' ? args.framework : undefined,
      preferredEditorId: typeof args.preferredEditorId === 'string' ? args.preferredEditorId : undefined,
      preferredEditorName: typeof args.preferredEditorName === 'string' ? args.preferredEditorName : undefined,
      preferredBrowserMode: typeof args.openInBrowser === 'boolean' ? args.openInBrowser : undefined,
      projectNoteKey: typeof args.noteKey === 'string' ? args.noteKey : undefined,
      projectNoteValue: typeof args.noteValue === 'string' ? args.noteValue : undefined,
    });
    return okResult(
      toolName,
      `Updated task context${updated.session.activeProjectName ? ` for "${updated.session.activeProjectName}"` : ''}${updated.session.preferredEditorName ? ` (editor: ${updated.session.preferredEditorName})` : ''}.`,
      { session: updated.session, project: updated.project },
      startedAt
    );
  },

  check_local_server: async ({ toolName, args, startedAt }) => {
    const probe = await probeLocalServer({
      url: typeof args.url === 'string' ? args.url : undefined,
      port: typeof args.port === 'number' ? args.port : undefined,
    });
    if (!probe.ok) {
      return failResult(toolName, probe.error, startedAt);
    }
    const projects = listProjects()
      .filter((p) => p.hasHtmlPreview)
      .map((p) => ({
        name: p.name,
        previewUrl: `/api/projects/${encodeURIComponent(p.name)}/preview`,
      }));
    const resData = {
      ...probe.result,
      availableProjectPreviews: projects,
    };
    if (!probe.result.reachable) {
      return {
        ok: false,
        toolName,
        status: 'failed',
        summary: probe.result.diagnosis,
        data: resData,
        verified: true,
        durationMs: Date.now() - startedAt,
      };
    }
    return okResult(toolName, probe.result.diagnosis, resData, startedAt);
  },

  list_running_services: async ({ toolName, startedAt }) => {
    const report = await listListeningPortsAndProcesses();
    return okResult(toolName, report.summary, report as unknown as Record<string, unknown>, startedAt);
  },
};
