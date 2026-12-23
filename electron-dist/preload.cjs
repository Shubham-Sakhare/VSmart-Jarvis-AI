// electron/preload.ts
var import_electron = require("electron");
var ALLOWED_CHANNELS = /* @__PURE__ */ new Set([
  "vsmart:desktop-action",
  "vsmart:capture-screen",
  "vsmart:list-apps",
  "vsmart:launch-app",
  "vsmart:get-app-icon",
  "vsmart:analyze-dev-environment",
  "vsmart:open-project-in-editor",
  "vsmart:open-file-in-editor",
  "vsmart:reveal-path",
  "vsmart:open-external-url",
  "vsmart:hardware-info",
  "vsmart:machine-id",
  "vsmart:license-status",
  "vsmart:license-activate",
  "vsmart:license-deactivate",
  "vsmart:window-hide",
  "vsmart:window-show",
  "vsmart:tray-config",
  "vsmart:visual-type",
  "vsmart:focus-window",
  "vsmart:set-mini-mode"
]);
function safeInvoke(channel, ...args) {
  if (!ALLOWED_CHANNELS.has(channel)) {
    return Promise.reject(new Error(`Unauthorized IPC channel: ${channel}`));
  }
  return import_electron.ipcRenderer.invoke(channel, ...args);
}
import_electron.contextBridge.exposeInMainWorld("vsmartDesktop", {
  isElectron: true,
  runDesktopAction: (payload) => safeInvoke("vsmart:desktop-action", payload),
  captureScreenFrame: () => safeInvoke("vsmart:capture-screen"),
  listInstalledApps: (forceRefresh) => safeInvoke("vsmart:list-apps", Boolean(forceRefresh)),
  launchInstalledApp: (appId) => safeInvoke("vsmart:launch-app", appId),
  getAppIcon: (appId) => safeInvoke("vsmart:get-app-icon", appId),
  analyzeDevEnvironment: (forceRefresh) => safeInvoke("vsmart:analyze-dev-environment", Boolean(forceRefresh)),
  openProjectInEditor: (projectName, editorId) => safeInvoke("vsmart:open-project-in-editor", { projectName, editorId }),
  openFileInEditor: (projectName, filePath, editorId) => safeInvoke("vsmart:open-file-in-editor", { projectName, filePath, editorId }),
  revealPath: (targetPath) => safeInvoke("vsmart:reveal-path", targetPath),
  openExternalUrl: (url) => safeInvoke("vsmart:open-external-url", url),
  getHardwareInfo: () => safeInvoke("vsmart:hardware-info"),
  getMachineIdentity: () => safeInvoke("vsmart:machine-id"),
  getLicenseStatus: (forceVerify) => safeInvoke("vsmart:license-status", Boolean(forceVerify)),
  activateLicense: (licenseKey, email) => safeInvoke("vsmart:license-activate", { licenseKey, email }),
  deactivateLicense: () => safeInvoke("vsmart:license-deactivate"),
  hideToTray: () => safeInvoke("vsmart:window-hide"),
  showFromTray: () => safeInvoke("vsmart:window-show"),
  setTraySettings: (opts) => safeInvoke("vsmart:tray-config", opts),
  visualTypeText: (payload) => safeInvoke("vsmart:visual-type", payload),
  focusWindow: (windowTitleHint) => safeInvoke("vsmart:focus-window", windowTitleHint),
  setMiniMode: (enabled) => safeInvoke("vsmart:set-mini-mode", Boolean(enabled)),
  onToggleMiniBar: (callback) => {
    const handler = () => callback();
    import_electron.ipcRenderer.on("vsmart:toggle-mini-bar", handler);
    return () => import_electron.ipcRenderer.removeListener("vsmart:toggle-mini-bar", handler);
  }
});
