import { useCallback, useEffect, useState } from 'react';
import type { ClientLicenseStatus } from '../components/LicenseGateModal.tsx';

interface ElectronLicenseBridge {
  vsmartDesktop?: {
    isElectron?: boolean;
    getLicenseStatus?: (forceVerify?: boolean) => Promise<ClientLicenseStatus>;
  };
}

/**
 * Manages commercial license status across both Electron IPC and web API runtimes.
 */
export function useLicenseStatus() {
  const [licenseStatus, setLicenseStatus] = useState<ClientLicenseStatus | null>(null);
  const [previewLicenseGate, setPreviewLicenseGate] = useState(false);

  const refreshLicenseStatus = useCallback(async (forceVerify = false) => {
    try {
      const electronWin = window as unknown as ElectronLicenseBridge;
      if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.getLicenseStatus) {
        const statusData = await electronWin.vsmartDesktop.getLicenseStatus(forceVerify);
        setLicenseStatus(statusData);
        return;
      }
      const res = await fetch(forceVerify ? '/api/license/status?verify=1' : '/api/license/status');
      if (res.ok) {
        setLicenseStatus((await res.json()) as ClientLicenseStatus);
      }
    } catch {
      // Ignore transient status fetch failure
    }
  }, []);

  useEffect(() => {
    const electronWin = window as unknown as ElectronLicenseBridge;
    if (electronWin.vsmartDesktop?.isElectron && electronWin.vsmartDesktop.getLicenseStatus) {
      // Instant local HMAC check on startup — avoids blocking UI behind hidden browser challenge
      void refreshLicenseStatus(false);
      // Silent background remote verification once UI is already interactive
      const bgTimer = window.setTimeout(() => {
        void refreshLicenseStatus(true);
      }, 5000);
      return () => window.clearTimeout(bgTimer);
    }
  }, [refreshLicenseStatus]);

  return {
    licenseStatus,
    setLicenseStatus,
    previewLicenseGate,
    setPreviewLicenseGate,
    refreshLicenseStatus,
  };
}
