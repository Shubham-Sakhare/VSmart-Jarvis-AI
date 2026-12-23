// Electron Preload Bridge (Context-Isolated, Zero Direct Node.js Exposure)
// Used when launching VSmart AI inside Electron Desktop runtime.

import { contextBridge, ipcRenderer } from 'electron';

const ALLOWED_CHANNELS = new Set([
  'vsmart:desktop-action',
  'vsmart:capture-screen',
  'vsmart:list-apps',
  'vsmart:launch-app',
  'vsmart:get-app-icon',
  'vsmart:analyze-dev-environment',
  'vsmart:open-project-in-editor',
  'vsmart:open-file-in-editor',
  'vsmart:reveal-path',
  'vsmart:open-external-url',
  'vsmart:hardware-info',
  'vsmart:machine-id',
  'vsmart:license-status',
  'vsmart:license-activate',
  'vsmart:license-deactivate',
  'vsmart:window-hide',
  'vsmart:window-show',
  'vsmart:tray-config',
  'vsmart:visual-type',
  'vsmart:focus-window',
  'vsmart:set-mini-mode',
  'vsmart:window-control',
  'vsmart:pick-folder',
]);

function safeInvoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  if (!ALLOWED_CHANNELS.has(channel)) {
    return Promise.reject(new Error(`Unauthorized IPC channel: ${channel}`));
  }
  return ipcRenderer.invoke(channel, ...args);
}

contextBridge.exposeInMainWorld('vsmartDesktop', {
  isElectron: true,
  // Window controls for frameless mode
  windowMinimize: () => safeInvoke('vsmart:window-control', 'minimize'),
  windowMaximize: () => safeInvoke('vsmart:window-control', 'maximize'),
  windowClose: () => safeInvoke('vsmart:window-control', 'close'),
  // Open native folder picker dialog
  pickFolder: () => safeInvoke<{ ok: boolean; canceled?: boolean; folderPath?: string }>('vsmart:pick-folder'),
  runDesktopAction: (payload: { action: string; target?: string; value?: number }) =>
    safeInvoke('vsmart:desktop-action', payload),
  captureScreenFrame: () => safeInvoke('vsmart:capture-screen'),
  listInstalledApps: (forceRefresh?: boolean) =>
    safeInvoke('vsmart:list-apps', Boolean(forceRefresh)),
  launchInstalledApp: (appId: string) => safeInvoke('vsmart:launch-app', appId),
  getAppIcon: (appId: string) => safeInvoke<string | null>('vsmart:get-app-icon', appId),
  analyzeDevEnvironment: (forceRefresh?: boolean) =>
    safeInvoke('vsmart:analyze-dev-environment', Boolean(forceRefresh)),
  openProjectInEditor: (projectName: string, editorId: string) =>
    safeInvoke('vsmart:open-project-in-editor', { projectName, editorId }),
  openFileInEditor: (projectName: string, filePath: string, editorId: string) =>
    safeInvoke('vsmart:open-file-in-editor', { projectName, filePath, editorId }),
  revealPath: (targetPath: string) => safeInvoke('vsmart:reveal-path', targetPath),
  openExternalUrl: (url: string) => safeInvoke('vsmart:open-external-url', url),
  getHardwareInfo: () => safeInvoke('vsmart:hardware-info'),
  getMachineIdentity: () => safeInvoke('vsmart:machine-id'),
  getLicenseStatus: (forceVerify?: boolean) =>
    safeInvoke('vsmart:license-status', Boolean(forceVerify)),
  activateLicense: (licenseKey: string, email?: string) =>
    safeInvoke('vsmart:license-activate', { licenseKey, email }),
  deactivateLicense: () => safeInvoke('vsmart:license-deactivate'),
  hideToTray: () => safeInvoke('vsmart:window-hide'),
  showFromTray: () => safeInvoke('vsmart:window-show'),
  setTraySettings: (opts: { minimizeToTray: boolean }) =>
    safeInvoke('vsmart:tray-config', opts),
  visualTypeText: (payload: { text: string; windowTitleHint?: string; pressEnter?: boolean; delayMs?: number }) =>
    safeInvoke('vsmart:visual-type', payload),
  focusWindow: (windowTitleHint: string) =>
    safeInvoke('vsmart:focus-window', windowTitleHint),
  setMiniMode: (enabled: boolean) => safeInvoke('vsmart:set-mini-mode', Boolean(enabled)),
  onToggleMiniBar: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('vsmart:toggle-mini-bar', handler);
    return () => ipcRenderer.removeListener('vsmart:toggle-mini-bar', handler);
  },
});
