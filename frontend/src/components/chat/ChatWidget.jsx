import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../AuthContext';
import ChatWindow from './ChatWindow';
import Icon from './icons';
import { migrateKey } from './chatUtils';
import { OPEN_ASSISTANT_EVENT } from './assistantBus';
import { useChat } from './useChat';

const WINDOW_ID = 'qc-window';

/**
 * Плавающий виджет Qolqanat в правом нижнем углу.
 * Монтируется один раз в SiteLayout с key={user?.id ?? 'guest'}: при смене аккаунта
 * виджет пересоздаётся, и история одного пользователя не попадает к другому.
 */
export default function ChatWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const launcherRef = useRef(null);
  const openRef = useRef(false);
  openRef.current = open;

  // Перенос истории из старого ключа qurt-chat:* (однократно, до инициализации useChat).
  const [storageKey] = useState(() => {
    const k = `qolqanat-chat:${user?.id ?? 'guest'}`;
    migrateKey(`qurt-chat:${user?.id ?? 'guest'}`, k);
    return k;
  });

  const chat = useChat({
    storageKey,
    onReply: () => {
      if (!openRef.current) setUnread((n) => n + 1);
    },
  });

  const toggle = useCallback(() => {
    setOpen((v) => !v);
    setUnread(0);
  }, []);

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) launcherRef.current?.focus();
  }, []);

  // Открытие из шапки / нижнего таб-бара: window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT)).
  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      setUnread(0);
    };
    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpen);
  }, []);

  // Esc закрывает открытый виджет.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  return (
    <div className="qc-root">
      <ChatWindow id={WINDOW_ID} open={open} chat={chat} onClose={() => close()} />

      <button
        ref={launcherRef}
        type="button"
        className={`qc-launcher ${open ? 'is-open' : ''}`}
        onClick={toggle}
        aria-expanded={open}
        aria-controls={WINDOW_ID}
        aria-label={open ? 'Свернуть чат' : unread ? `Открыть чат Qolqanat, новых ответов: ${unread}` : 'Открыть чат Qolqanat'}
      >
        <span className="qc-launcher__icon qc-launcher__icon--chat"><Icon name="chat" size={26} /></span>
        <span className="qc-launcher__icon qc-launcher__icon--close"><Icon name="down" size={28} /></span>
        {unread > 0 && !open && <span className="qc-badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>
    </div>
  );
}
