import { useI18n } from '../i18n';

/**
 * Переключатель языка интерфейса: RU / KZ / EN.
 * tone: 'dark' (на тёмной шапке/герое) | 'light' (на светлой карточке).
 */
export default function LangSwitch({ tone = 'dark' }) {
  const { lang, setLang, langs, t } = useI18n();

  return (
    <div
      className={`langsw ${tone === 'light' ? 'langsw--light' : ''}`}
      role="group"
      aria-label={t('nav.langLabel')}
    >
      {langs.map((l) => (
        <button
          key={l.id}
          type="button"
          className={`langsw__btn ${lang === l.id ? 'is-on' : ''}`}
          aria-pressed={lang === l.id}
          aria-label={l.label}
          title={l.label}
          onClick={() => setLang(l.id)}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}
