import { useCallback, useEffect, useState } from 'react';
import {
  applyUiTheme,
  loadUiTheme,
  saveUiTheme,
  type VsmartUiTheme,
} from '../services/uiTheme.ts';

/**
 * Manages persisted VSmart UI theme selection and applies CSS theme variables reactively.
 */
export function useUiThemeState() {
  const [uiTheme, setUiTheme] = useState<VsmartUiTheme>(() => loadUiTheme());

  useEffect(() => {
    applyUiTheme(uiTheme);
  }, [uiTheme]);

  const handleChangeUiTheme = useCallback((nextTheme: VsmartUiTheme) => {
    setUiTheme(nextTheme);
    applyUiTheme(nextTheme);
    saveUiTheme(nextTheme);
  }, []);

  return { uiTheme, handleChangeUiTheme };
}
