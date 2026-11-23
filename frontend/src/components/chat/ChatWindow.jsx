import { useEffect, useRef, useState } from 'react';
import ChatInput from './ChatInput';
import ChatMessageList from './ChatMessageList';
import WordsTool from './WordsTool';
import Icon, { Fingers } from './icons';

const TABS = [
  { id: 'chat', label: 'Чат' },
  { id: 'words', label: 'Слова → фраза' },
];

/**
 * Окно виджета. Остаётся смонтированным и когда закрыто (скрыто через CSS),
 * поэтому переписка, введённые слова и запросы в полёте не теряются.
 */
export default function ChatWindow({ id, open, chat, onClose }) {
  const [tab, setTab] = useState('chat');
  const inputRef = useRef(null);
  const { messages, busy, online, send, retry, clear } = chat;

  // При открытии — фокус в поле ввода (если открыта вкладка «Чат»).
  useEffect(() => {
    if (open && tab === 'chat') {
      const t = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(t);
    }
  }, [open, tab]);

  const status = busy ? 'печатает…' : online ? 'онлайн' : 'нет связи';

  return (
    <section
      id={id}
      className={`qc-window ${open ? 'is-open' : ''}`}
      role="dialog"
      aria-label="Ассистент Qolqanat"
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
          <button type="button" className="qc-iconbtn" onClick={clear} aria-label="Новый чат" title="Новый чат">
            <Icon name="plus" size={18} />
          </button>
        )}
        <button type="button" className="qc-iconbtn" onClick={onClose} aria-label="Свернуть чат" title="Свернуть (Esc)">
          <Icon name="down" size={20} />
        </button>
      </header>

      <div className="qc-tabs" role="tablist" aria-label="Режим">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${id}-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${id}-panel-${t.id}`}
            className={tab === t.id ? 'is-on' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.label}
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
        <ChatMessageList messages={messages} busy={busy} open={open && tab === 'chat'} onSuggest={send} onRetry={retry} />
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
