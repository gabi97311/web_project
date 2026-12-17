import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { useToast } from '../ToastContext';
import ChatRich from './ChatRich';
import Icon, { Fingers } from './icons';

const NEAR_BOTTOM = 80;

export default function ChatMessageList({ messages, busy, open, onSuggest, onRetry, onNavigateClose }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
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

  useLayoutEffect(() => {
    const last = messages[messages.length - 1];
    if (stickRef.current || last?.role === 'user') toBottom(true);
  }, [messages, busy]);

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

  const handleNavigate = (path) => {
    if (!path || !path.startsWith('/')) return;
    navigate(path);
    if (typeof window !== 'undefined' && window.innerWidth <= 760) {
      onNavigateClose?.();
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
          const isModel = m.role === 'model';
          const navItems = Array.isArray(m.navigation) ? m.navigation : [];
          const sources = Array.isArray(m.sources) ? m.sources : [];

          return (
            <div key={msgId} className={`qc-row qc-row--${m.role} ${m.error ? 'is-error' : ''}`}>
              {isModel && <span className="qc-ava" aria-hidden="true">AI</span>}
              <div className="qc-bubble">
                {isModel && !m.error && (
                  <div className="qc-meta">
                    <span className={`qc-aibadge ${m.service_degraded ? 'is-fallback' : ''}`}>
                      {m.service_degraded ? t('chat.fallbackBadge') : t('chat.aiBadge')}
                    </span>
                    {m.pii_redacted && (
                      <span className="qc-pii" title={t('chat.piiNotice')}>
                        {t('chat.piiBadge')}
                      </span>
                    )}
                  </div>
                )}

                {isModel && !m.error && m.notice && (m.service_degraded || m.insufficient_data) && (
                  <p className={`qc-notice ${m.service_degraded ? 'is-warn' : ''}`} role="status">
                    {m.notice}
                  </p>
                )}

                {m.role === 'user' || m.error ? <p>{m.content}</p> : <ChatRich text={m.content} />}

                {isModel && !m.error && navItems.length > 0 && (
                  <div className="qc-navs" aria-label={t('chat.navLabel')}>
                    <span className="qc-navs__label">{t('chat.navLabel')}:</span>
                    <div className="qc-navs__list">
                      {navItems.map((nav) => (
                        <button
                          key={`${nav.path}-${nav.label}`}
                          type="button"
                          className="qc-navbtn"
                          title={nav.description}
                          onClick={() => handleNavigate(nav.path)}
                        >
                          <span>{nav.label}</span>
                          <span aria-hidden="true">→</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isModel && !m.error && sources.length > 0 && (
                  <details className="qc-sources">
                    <summary>
                      {t('chat.sourcesLabel')} ({sources.length})
                    </summary>
                    <ul>
                      {sources.map((src) => (
                        <li key={src.id}>
                          <button
                            type="button"
                            className="qc-source-link"
                            onClick={() => handleNavigate(src.route)}
                          >
                            <strong>{src.title}</strong>
                          </button>
                          <span>{src.snippet}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                {isModel && !m.error && (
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
          <span className="qc-ava" aria-hidden="true">AI</span>
          <div className="qc-bubble qc-typing" role="status">
            <Fingers busy />
            <span>{t('chat.typingText')}</span>
          </div>
        </div>
      )}
    </div>
  );
}
