import { useEffect, useRef, useState } from 'react';
import { assistant, CHAT_LIMITS } from '../../api';
import { useI18n } from '../../i18n';
import { useToast } from '../ToastContext';
import { chatErrorMessage, migrateKey } from './chatUtils';
import Icon, { Fingers } from './icons';

const LANG_STORE = 'qolqanat-words-lang';
const LANGS = [
  { id: 'ru', label: 'Русский' },
  { id: 'kz', label: 'Қазақша' },
  { id: 'en', label: 'English' },
];
const EXAMPLES = { ru: ['я', 'хотеть', 'вода'], kz: ['мен', 'су', 'ішу'], en: ['I', 'want', 'water'] };

/* «я хочу, пить» → ['я', 'хочу', 'пить'] */
const split = (s) =>
  s
    .split(/[\s,;]+/)
    .map((w) => w.trim().slice(0, CHAT_LIMITS.word))
    .filter(Boolean);

function loadLang() {
  migrateKey('qurt-words-lang', LANG_STORE);
  try {
    const v = localStorage.getItem(LANG_STORE);
    return LANGS.some((l) => l.id === v) ? v : 'ru';
  } catch {
    return 'ru';
  }
}

/** Вторая функция сервиса: слова, распознанные перчаткой → связная фраза (/gemini/structure-sentence). */
export default function WordsTool() {
  const { t, lang: appLang } = useI18n();
  const toast = useToast();
  const [words, setWords] = useState([]);
  const [draft, setDraft] = useState('');
  const [lang, setLang] = useState(loadLang);

  useEffect(() => {
    if (LANGS.some((l) => l.id === appLang)) setLang(appLang);
  }, [appLang]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { ok, text }
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);
  const ctrlRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(LANG_STORE, lang); } catch { /* ignore */ }
  }, [lang]);
  useEffect(() => () => ctrlRef.current?.abort(), []);

  const addWords = (raw) => setWords((prev) => [...prev, ...split(raw)].slice(0, CHAT_LIMITS.words));
  const removeAt = (i) => setWords((prev) => prev.filter((_, j) => j !== i));

  const onChange = (e) => {
    const v = e.target.value;
    if (/[\s,;]$/.test(v)) {
      addWords(v);
      setDraft('');
    } else setDraft(v);
  };

  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (draft.trim()) {
        addWords(draft);
        setDraft('');
      } else submit();
    } else if (e.key === 'Backspace' && !draft && words.length) {
      removeAt(words.length - 1);
    }
  };

  const onPaste = (e) => {
    e.preventDefault();
    addWords(e.clipboardData.getData('text'));
  };

  async function submit() {
    const list = [...words, ...split(draft)].slice(0, CHAT_LIMITS.words);
    if (!list.length || busy) return;
    setWords(list);
    setDraft('');
    setBusy(true);
    setResult(null);
    setCopied(false);
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    try {
      const data = await assistant.structureSentence({ words: list, language: lang }, ctrl.signal);
      setResult({ ok: true, text: data?.sentence || 'Не удалось собрать фразу. Попробуйте другие слова.' });
    } catch (e) {
      if (e?.name === 'AbortError') return;
      setResult({ ok: false, text: chatErrorMessage(e) });
    } finally {
      if (ctrlRef.current === ctrl) setBusy(false);
    }
  }

  function clear() {
    ctrlRef.current?.abort();
    setBusy(false);
    setWords([]);
    setDraft('');
    setResult(null);
    inputRef.current?.focus();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      toast.success('Фраза скопирована в буфер обмена.');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Не удалось скопировать текст. Выделите и скопируйте его вручную.');
    }
  }

  const canSubmit = !busy && (words.length > 0 || draft.trim().length > 0);

  return (
    <div className="qc-words">
      <div className="qc-words__scroll">
        <h3>{t('chat.wordsTitle')}</h3>
        <p className="qc-lead">{t('chat.wordsLead')}</p>

        <div className="qc-seg" role="radiogroup" aria-label="Язык фразы">
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={lang === l.id}
              className={lang === l.id ? 'is-on' : ''}
              onClick={() => setLang(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div className="qc-tags" onClick={() => inputRef.current?.focus()}>
          {words.map((w, i) => (
            <span key={`${w}-${i}`} className="qc-tag">
              {w}
              <button type="button" onClick={(e) => { e.stopPropagation(); removeAt(i); }} aria-label={`Удалить слово «${w}»`}>
                <Icon name="close" size={12} />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            value={draft}
            onChange={onChange}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            placeholder={words.length ? '' : 'Например: ' + EXAMPLES[lang].join(' ')}
            aria-label="Слово"
            maxLength={CHAT_LIMITS.word}
          />
        </div>

        <div className="qc-words__actions">
          <button type="button" className="btn btn--solid btn--sm" onClick={submit} disabled={!canSubmit}>
            {busy ? t('chat.wordsBusy') : t('chat.wordsSubmit')}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={clear} disabled={busy || (!words.length && !draft && !result)}>
            {t('chat.wordsClear')}
          </button>
          {!words.length && !draft && (
            <button type="button" className="qc-link" onClick={() => setWords(EXAMPLES[lang])}>
              {t('chat.wordsExample')}
            </button>
          )}
        </div>

        <div className="qc-result" aria-live="polite">
          {busy && (
            <div className="qc-typing"><Fingers busy /><span>{t('chat.wordsBuilding')}</span></div>
          )}
          {!busy && result && (
            <div className={`qc-result__card ${result.ok ? '' : 'is-error'}`}>
              {result.ok && (
                <div className="qc-meta">
                  <span className="qc-aibadge">{t('chat.aiBadge')}</span>
                </div>
              )}
              <p>{result.text}</p>
              {result.ok && (
                <button type="button" className="qc-copy" onClick={copy}>
                  <Icon name={copied ? 'check' : 'copy'} size={14} /> {copied ? t('chat.copied') : t('chat.copy')}
                </button>
              )}
              {!result.ok && (
                <button type="button" className="qc-retry" onClick={submit}>
                  <Icon name="refresh" size={14} /> {t('chat.retry')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
