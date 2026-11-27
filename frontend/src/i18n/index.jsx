import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LESSONS, MODULES, plural } from '../format';
import { LANGS, TRANSLATIONS } from './translations';

const STORAGE_KEY = 'qolqanat:lang';

function loadLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGS.some((l) => l.id === saved)) return saved;
  } catch {
    /* ignore */
  }
  return 'ru';
}

function resolveKey(obj, path) {
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(loadLang);

  const meta = LANGS.find((l) => l.id === lang) || LANGS[0];

  useEffect(() => {
    document.documentElement.lang = meta.htmlLang;
    document.title = TRANSLATIONS[lang]?.meta?.title || TRANSLATIONS.ru.meta.title;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
  }, [lang, meta.htmlLang]);

  const setLang = useCallback((next) => {
    if (LANGS.some((l) => l.id === next)) setLangState(next);
  }, []);

  const t = useCallback(
    (key, vars) => {
      let val = resolveKey(TRANSLATIONS[lang], key);
      if (val === undefined) val = resolveKey(TRANSLATIONS.ru, key);
      if (typeof val !== 'string') return val ?? key;
      if (!vars) return val;
      return val.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
    },
    [lang]
  );

  const countModules = useCallback(
    (n) => {
      if (lang === 'kz') return `${n} модуль`;
      if (lang === 'en') return `${n} ${n === 1 ? 'module' : 'modules'}`;
      return plural(n, MODULES);
    },
    [lang]
  );

  const countLessons = useCallback(
    (n) => {
      if (lang === 'kz') return `${n} сабақ`;
      if (lang === 'en') return `${n} ${n === 1 ? 'lesson' : 'lessons'}`;
      return plural(n, LESSONS);
    },
    [lang]
  );

  const value = useMemo(
    () => ({ lang, setLang, t, locale: meta.locale, langs: LANGS, countModules, countLessons }),
    [lang, setLang, t, meta.locale, countModules, countLessons]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
