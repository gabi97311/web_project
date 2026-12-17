import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import ChatInput from './ChatInput';
import ChatMessageList from './ChatMessageList';
import WordsTool from './WordsTool';
import Icon, { Fingers } from './icons';

export default function ChatWindow({ id, open, chat, onClose }) {
  const { t } = useI18n();
  const [tab, setTab] = useState('chat');
  const sectionRef = useRef(null);
  const inputRef = useRef(null);
  const { messages, busy, online, send, retry, clear } = chat;

  const tabs = [
    { id: 'chat', label: t('chat.tabChat') },
    { id: 'words', label: t('chat.tabWords') },
  ];

  useEffect(() => {
    if (sectionRef.current) sectionRef.current.inert = !open;
  }, [open]);

  useEffect(() => {
    if (open && tab === 'chat') {
      const tmr = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(tmr);
    }
  }, [open, tab]);

  const status = busy ? t('chat.typing') : online ? t('chat.online') : t('chat.offline');

  return (
    <section
      ref={sectionRef}
      id={id}
      className={`qc-window ${open ? 'is-open' : ''}`}
      role="dialog"
      aria-label={t('nav.assistant')}
      aria-modal="false"
      aria-hidden={!open}
    >
      <header className="qc-head">
        <span className="qc-head__mark" aria-hidden="true"><Fingers busy={busy} /></span>
        <div className="qc-head__title">
          <strong>Qolqanat</strong>
          <span className={`qc-status ${busy ? 'is-busy' : online ? 'is-ok' : 'is-off'}`}>
            <i aria-hidden="true" />{status}
          </span>
        </div>
        {tab === 'chat' && messages.length > 0 && (
          <button type="button" className="qc-iconbtn" onClick={clear} aria-label={t('chat.newChat')} title={t('chat.newChat')}>
            <Icon name="plus" size={18} />
          </button>
        )}
        <button type="button" className="qc-iconbtn" onClick={onClose} aria-label={t('chat.minimize')} title={t('chat.minimize')}>
          <Icon name="down" size={20} />
        </button>
      </header>

      <div className="qc-tabs" role="tablist" aria-label="Mode">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            role="tab"
            id={`${id}-tab-${tb.id}`}
            aria-selected={tab === tb.id}
            aria-controls={`${id}-panel-${tb.id}`}
            className={tab === tb.id ? 'is-on' : ''}
            onClick={() => setTab(tb.id)}
          >
            {tb.label}
          </button>
        ))}
      </div>

      <div
        className="qc-panel"
        role="tabpanel"
        id={`${id}-panel-chat`}
        aria-labelledby={`${id}-tab-chat`}
        hidden={tab !== 'chat'}
      >
        <ChatMessageList
          messages={messages}
          busy={busy}
          open={open && tab === 'chat'}
          onSuggest={send}
          onRetry={retry}
          onNavigateClose={onClose}
        />
        <ChatInput ref={inputRef} busy={busy} onSend={send} />
      </div>

      <div
        className="qc-panel"
        role="tabpanel"
        id={`${id}-panel-words`}
        aria-labelledby={`${id}-tab-words`}
        hidden={tab !== 'words'}
      >
        <WordsTool />
      </div>
    </section>
  );
}
