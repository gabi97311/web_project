import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'qolqanat:a11y';
const DEFAULT_PREFS = { highContrast: false, largeFont: false, reduceMotion: false };

function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!raw || typeof raw !== 'object') return DEFAULT_PREFS;
    return {
      highContrast: Boolean(raw.highContrast),
      largeFont: Boolean(raw.largeFont),
      reduceMotion: Boolean(raw.reduceMotion),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

const A11yContext = createContext(null);

export function A11yProvider({ children }) {
  const [prefs, setPrefs] = useState(loadPrefs);

  useEffect(() => {
    const root = document.documentElement;
    if (prefs.highContrast) root.dataset.contrast = 'high';
    else delete root.dataset.contrast;

    if (prefs.largeFont) root.dataset.font = 'large';
    else delete root.dataset.font;

    if (prefs.reduceMotion) root.dataset.motion = 'reduced';
    else delete root.dataset.motion;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* приватный режим */
    }
  }, [prefs]);

  const toggleContrast = useCallback(() => {
    setPrefs((p) => ({ ...p, highContrast: !p.highContrast }));
  }, []);

  const toggleLargeFont = useCallback(() => {
    setPrefs((p) => ({ ...p, largeFont: !p.largeFont }));
  }, []);

  const toggleReduceMotion = useCallback(() => {
    setPrefs((p) => ({ ...p, reduceMotion: !p.reduceMotion }));
  }, []);

  const reset = useCallback(() => setPrefs(DEFAULT_PREFS), []);

  const value = useMemo(
    () => ({ ...prefs, toggleContrast, toggleLargeFont, toggleReduceMotion, reset }),
    [prefs, toggleContrast, toggleLargeFont, toggleReduceMotion, reset]
  );

  return <A11yContext.Provider value={value}>{children}</A11yContext.Provider>;
}

export function useA11y() {
  const ctx = useContext(A11yContext);
  if (!ctx) throw new Error('useA11y must be used inside <A11yProvider>');
  return ctx;
}
