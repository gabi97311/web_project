import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { useToast } from '../ToastContext';
import ChatRich from './ChatRich';
import Icon, { Fingers } from './icons';

const NEAR_BOTTOM = 80;

export default function ChatMessageList({ messages, busy, open, onSuggest, onRetry }) {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const toast = useToast();
  const scrollRef = useRef(null);
  const stickRef = useRef(true);
  const [copiedId, setCopiedId] = useState(null);

  const inAcademy = pathname.startsWith('/courses') || pathname.startsWith('/learn');
  const suggestions = t(inAcademy ? 'chat.suggestionsAcademy' : 'chat.suggestionsGeneral') || [];

  const toBottom = (smooth) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  };

  // Автопрокрутка: если пользователь читает историю выше — не дёргаем его,
  // но на собственное сообщение всегда прокручиваем вниз.
  useLayoutEffect(() => {
    const last = messages[messages.length - 1];
    if (stickRef.current || last?.role === 'user') toBottom(true);
  }, [messages, busy]);

  // При открытии окна — сразу вниз, без анимации.
  useEffect(() => {
    if (open) {
      stickRef.current = true;
      toBottom(false);
    }
  }, [open]);

  const onScroll = () => {
    const el = scrollRef.current;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
  };

  const copyMessage = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success('Ответ скопирован.');
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      toast.error('Не удалось скопировать ответ.');
    }
  };

  const lastIdx = messages.length - 1;

  return (
    <div
      ref={scrollRef}
      className="qc-feed"
      onScroll={onScroll}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Переписка с Qolqanat"
    >
      {messages.length === 0 && !busy ? (
        <section className="qc-welcome">
          <Fingers size="lg" />
          <h3>{inAcademy ? t('chat.welcomeAcademy') : t('chat.welcomeGeneral')}</h3>
          <p>{inAcademy ? t('chat.welcomeDescAcademy') : t('chat.welcomeDescGeneral')}</p>
          <div className="qc-chips">
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => onSuggest(s)}>
                {s}
              </button>
            ))}
          </div>
        </section>
      ) : (
        messages.map((m, i) => {
          const msgId = m.id ?? i;
          return (
            <div key={msgId} className={`qc-row qc-row--${m.role} ${m.error ? 'is-error' : ''}`}>
              {m.role === 'model' && <span className="qc-ava" aria-hidden="true">Q</span>}
              <div className="qc-bubble">
                {m.role === 'user' || m.error ? <p>{m.content}</p> : <ChatRich text={m.content} />}
                {m.role === 'model' && !m.error && (
                  <button
                    type="button"
                    className="qc-msgcopy"
                    onClick={() => copyMessage(msgId, m.content)}
                    aria-label={t('chat.copy')}
                  >
                    <Icon name={copiedId === msgId ? 'check' : 'copy'} size={13} />
                    <span>{copiedId === msgId ? t('chat.copied') : t('chat.copy')}</span>
                  </button>
                )}
                {m.error && i === lastIdx && (
                  <button type="button" className="qc-retry" onClick={onRetry} disabled={busy}>
                    <Icon name="refresh" size={14} /> {t('chat.retry')}
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}

      {busy && (
        <div className="qc-row qc-row--model">
          <span className="qc-ava" aria-hidden="true">Q</span>
          <div className="qc-bubble qc-typing" role="status">
            <Fingers busy />
            <span>{t('chat.typingText')}</span>
          </div>
        </div>
      )}
    </div>
  );
}
