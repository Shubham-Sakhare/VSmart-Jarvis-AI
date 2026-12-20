import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { DevEnvironmentReport, EnvironmentCapabilities } from '../../shared/types.ts';
import { analyzeDevEnvironment } from './codeEditorService.ts';
import { listProjects } from './projectStudioService.ts';
import { discoverInstalledSystemApps } from './systemAppsService.ts';

interface ExtendedCache {
  at: number;
  report: DevEnvironmentReport;
}

const CACHE_TTL_MS = 45_000;
let cachedEnv: ExtendedCache | null = null;

function probeCommandVersion(cmd: string, args: string[], timeoutMs = 1100): string | null {
  try {
    const out = execFileSync(cmd, args, {
      timeout: timeoutMs,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const firstLine = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean);
    return firstLine ? firstLine.slice(0, 80) : 'installed';
  } catch (err) {
    // Tools like `java -version` write version info to stderr
    const stderr = (err as { stderr?: Buffer | string })?.stderr;
    if (stderr) {
      const text = stderr.toString('utf8');
      const firstLine = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find(Boolean);
      if (firstLine && /version|openjdk|java|python|rustc|go\s/i.test(firstLine)) {
        return firstLine.slice(0, 80);
      }
    }
    return null;
  }
}

function detectAndroidSdkPresent(): { present: boolean; label: string } {
  const envHome = process.env.ANDROID_HOME?.trim() || process.env.ANDROID_SDK_ROOT?.trim();
  if (envHome && fs.existsSync(envHome)) {
    const hasPlatformTools = fs.existsSync(path.join(envHome, 'platform-tools'));
    return {
      present: true,
      label: hasPlatformTools ? 'SDK + platform-tools detected' : 'SDK directory detected',
    };
  }
  const adbVer = probeCommandVersion('adb', ['version']);
  if (adbVer) {
    return { present: true, label: adbVer };
  }
  return { present: false, label: '' };
}

export function getFullEnvironmentReport(forceRefresh = false): DevEnvironmentReport {
  if (!forceRefresh && cachedEnv && Date.now() - cachedEnv.at < CACHE_TTL_MS) {
    return cachedEnv.report;
  }

  const base = analyzeDevEnvironment(forceRefresh);
  const apps = discoverInstalledSystemApps(false);
  const projects = listProjects();

  const runtimeMap = new Map<string, string>();
  for (const rt of base.runtimes) {
    runtimeMap.set(rt.name.toLowerCase(), rt.version);
  }

  const extraRuntimeProbes: Array<{ name: string; cmd: string; args: string[] }> = [
    { name: 'npm', cmd: process.platform === 'win32' ? 'npm.cmd' : 'npm', args: ['--version'] },
    { name: 'TypeScript (tsc)', cmd: process.platform === 'win32' ? 'tsc.cmd' : 'tsc', args: ['--version'] },
    { name: 'Java / JDK', cmd: 'java', args: ['-version'] },
    { name: 'Gradle', cmd: process.platform === 'win32' ? 'gradle.bat' : 'gradle', args: ['--version'] },
    { name: 'Flutter', cmd: process.platform === 'win32' ? 'flutter.bat' : 'flutter', args: ['--version'] },
    { name: 'Dart', cmd: 'dart', args: ['--version'] },
    { name: 'Go', cmd: 'go', args: ['version'] },
    { name: 'Rust', cmd: 'rustc', args: ['--version'] },
    { name: 'Docker', cmd: 'docker', args: ['--version'] },
    { name: 'sqlite3', cmd: 'sqlite3', args: ['--version'] },
  ];

  const mergedRuntimes = [...base.runtimes];
  const sdks: Array<{ name: string; version: string; status: 'ready' | 'partial' }> = [];

  for (const probe of extraRuntimeProbes) {
    if (runtimeMap.has(probe.name.toLowerCase())) continue;
    const version = probeCommandVersion(probe.cmd, probe.args);
    if (version) {
      mergedRuntimes.push({ name: probe.name, version });
      runtimeMap.set(probe.name.toLowerCase(), version);
      if (/java|gradle|flutter|dart|docker|go|rust/i.test(probe.name)) {
        sdks.push({ name: probe.name, version, status: 'ready' });
      }
    }
  }

  const android = detectAndroidSdkPresent();
  if (android.present) {
    sdks.push({
      name: 'Android SDK',
      version: android.label,
      status: runtimeMap.has('java / jdk') ? 'ready' : 'partial',
    });
  }

  const hasJava = runtimeMap.has('java / jdk');
  const hasGradle = runtimeMap.has('gradle');
  const hasAndroidStudio = base.editors.some((e) => e.id === 'android_studio');
  const hasFlutter = runtimeMap.has('flutter');
  const hasNode = [...runtimeMap.keys()].some((k) => k.includes('node'));
  const hasPython = [...runtimeMap.keys()].some((k) => k.includes('python'));
  const hasGit = [...runtimeMap.keys()].some((k) => k.includes('git'));
  const hasDocker = runtimeMap.has('docker');
  const hasExternalEditors = base.editors.some((e) => e.id !== 'vsmart_code_studio');

  const capabilities: EnvironmentCapabilities = {
    canBuildWeb: true,
    canBuildNodeTs: hasNode,
    canBuildPython: hasPython,
    canBuildAndroid: (android.present && hasJava) || (hasAndroidStudio && hasJava) || (hasGradle && hasJava),
    canBuildFlutter: hasFlutter,
    hasJava,
    hasGit,
    hasDocker,
    hasExternalEditors,
    hasBrowsers: base.browsers.length > 0,
    isDesktopElectronHint: Boolean(process.versions?.electron),
  };

  const report: DevEnvironmentReport = {
    ...base,
    runtimes: mergedRuntimes,
    sdks,
    capabilities,
    installedAppsCount: apps.apps.length,
    workspaceProjectsCount: projects.length,
    scannedAt: new Date().toISOString(),
  };

  cachedEnv = { at: Date.now(), report };
  return report;
}

export function buildEnvironmentSummaryForPrompt(forceRefresh = false): string {
  const report = getFullEnvironmentReport(forceRefresh);
  const runtimesStr =
    report.runtimes.length > 0
      ? report.runtimes.map((r) => `${r.name} (${r.version})`).join(', ')
      : 'None detected';
  const editorsStr =
    report.editors.length > 0
      ? report.editors.map((e) => `${e.name} [id=${e.id}]`).join(', ')
      : 'VSmart Code Studio only';
  const browsersStr = report.browsers.length > 0 ? report.browsers.join(', ') : 'Default browser';
  const caps = report.capabilities;
  const capsSummary = caps
    ? [
        `Web=yes`,
        `Node/TS=${caps.canBuildNodeTs ? 'yes' : 'no'}`,
        `Python=${caps.canBuildPython ? 'yes' : 'no'}`,
        `AndroidBuild=${caps.canBuildAndroid ? 'yes' : 'scaffold-only (JDK/Android SDK missing)'}`,
        `FlutterBuild=${caps.canBuildFlutter ? 'yes' : 'no'}`,
        `Git=${caps.hasGit ? 'yes' : 'no'}`,
        `Docker=${caps.hasDocker ? 'yes' : 'no'}`,
      ].join(', ')
    : 'Web=yes';

  return [
    `Host OS: ${report.osLabel} (${report.arch}, ${report.cpuCores} cores, ${report.totalRamGb} GB RAM)`,
    `Available Editors: ${editorsStr}`,
    `Available Browsers: ${browsersStr}`,
    `Detected Runtimes & SDKs: ${runtimesStr}`,
    `Capabilities: ${capsSummary}`,
    `Workspace Projects: ${report.workspaceProjectsCount ?? 0} · Installed OS Apps discovered: ${report.installedAppsCount ?? 0}`,
  ].join('\n');
}

export function filterEnvironmentReport(
  category: 'all' | 'editors' | 'runtimes' | 'apps' | 'projects' = 'all',
  forceRefresh = false
): Record<string, unknown> {
  const report = getFullEnvironmentReport(forceRefresh);
  if (category === 'editors') {
    return {
      osLabel: report.osLabel,
      editors: report.editors,
      browsers: report.browsers,
      capabilities: report.capabilities,
    };
  }
  if (category === 'runtimes') {
    return {
      osLabel: report.osLabel,
      runtimes: report.runtimes,
      sdks: report.sdks ?? [],
      capabilities: report.capabilities,
    };
  }
  if (category === 'apps') {
    const discovered = discoverInstalledSystemApps(forceRefresh);
    return {
      platform: discovered.platform,
      total: discovered.apps.length,
      apps: discovered.apps.slice(0, 60).map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        source: a.source,
      })),
    };
  }
  if (category === 'projects') {
    return {
      total: listProjects().length,
      projects: listProjects(),
    };
  }
  return {
    osLabel: report.osLabel,
    arch: report.arch,
    cpuCores: report.cpuCores,
    totalRamGb: report.totalRamGb,
    editors: report.editors,
    browsers: report.browsers,
    runtimes: report.runtimes,
    sdks: report.sdks ?? [],
    capabilities: report.capabilities,
    installedAppsCount: report.installedAppsCount ?? 0,
    workspaceProjects: listProjects(),
    scannedAt: report.scannedAt,
  };
}
