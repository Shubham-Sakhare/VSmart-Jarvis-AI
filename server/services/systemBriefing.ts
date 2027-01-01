import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SystemBriefing, SystemTelemetry } from '../../shared/types.ts';
import { readStore, WORKSPACE_ROOT } from './store.ts';

function countWorkspaceFiles(dirAbs: string): number {
  if (!fs.existsSync(dirAbs)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      count += countWorkspaceFiles(path.join(dirAbs, entry.name));
    } else {
      count += 1;
    }
  }
  return count;
}

function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function getLiveSystemTelemetry(): SystemTelemetry {
  const cpus = os.cpus();
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const totalRamGb = Math.round((totalBytes / 1024 ** 3) * 10) / 10;
  const freeRamGb = Math.round((freeBytes / 1024 ** 3) * 10) / 10;
  const usedRamGb = Math.round((usedBytes / 1024 ** 3) * 10) / 10;
  const ramUsedPercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0;
  const load = os.loadavg();

  return {
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    cpuModel: cpus[0]?.model?.trim() || 'Unknown CPU',
    cpuCores: cpus.length || 1,
    loadAvg1m: Math.round((load[0] ?? 0) * 100) / 100,
    totalRamGb,
    usedRamGb,
    freeRamGb,
    ramUsedPercent,
    uptimeFormatted: formatUptime(os.uptime()),
    workspaceFileCount: countWorkspaceFiles(WORKSPACE_ROOT),
  };
}

export function buildSystemBriefing(): SystemBriefing {
  const store = readStore();
  const telemetry = getLiveSystemTelemetry();
  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 12
      ? 'सुप्रभात बॉस।'
      : hour < 17
        ? 'नमस्ते बॉस।'
        : 'शुभ संध्या बॉस।';

  const pendingReminders = store.reminders.filter((r) => !r.completed);
  const openTasks = store.tasks.filter((t) => t.status !== 'done');
  const highPriorityTasks = openTasks.filter((t) => t.priority === 'high');

  const topReminder = pendingReminders[0]?.title;
  const topTask = highPriorityTasks[0]?.title ?? openTasks[0]?.title;

  const summaryParts = [
    greeting,
    `सिस्टम पूरी तरह ऑनलाइन है — कुल ${telemetry.totalRamGb} GB में से ${telemetry.freeRamGb} GB RAM खाली है और ${telemetry.cpuCores} CPU कोर चल रहे हैं।`,
    pendingReminders.length > 0
      ? `आपके ${pendingReminders.length} रिमाइंडर बाकी हैं, सबसे पहला है: ${topReminder}।`
      : 'अभी कोई पेंडिंग रिमाइंडर नहीं है।',
    openTasks.length > 0
      ? `आपकी लिस्ट में ${openTasks.length} टास्क बाकी हैं — मुख्य टास्क: ${topTask}।`
      : 'अभी कोई पेंडिंग टास्क नहीं है।',
    `बताइए बॉस, अभी कौन सा काम पूरा करूँ?`,
  ];

  return {
    greeting,
    generatedAt: now.toISOString(),
    spokenSummary: summaryParts.join(' '),
    telemetry,
    pendingReminders: pendingReminders.length,
    openTasks: openTasks.length,
    highPriorityTasks: highPriorityTasks.length,
    notesCount: store.notes.length,
    memoriesCount: store.memories.filter((m) => m.approved).length,
    routinesCount: store.routines.length,
  };
}
