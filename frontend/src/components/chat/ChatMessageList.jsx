import { useEffect, useLayoutEffect, useRef } from 'react';
import ChatRich from './ChatRich';
import Icon, { Fingers } from './icons';

const SUGGESTIONS = [
  'Что такое Qolqanat и как работает перчатка?',
  'Из чего состоит аппаратная часть?',
  'Какие микросервисы есть в проекте?',
  'Qolqanat деген не?',
];

const NEAR_BOTTOM = 80; // px: ближе этого к низу — «прилипаем» к новым сообщениям

export default function ChatMessageList({ messages, busy, open, onSuggest, onRetry }) {
  const scrollRef = useRef(null);
  const stickRef = useRef(true);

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
          <h3>Спросите про Qolqanat</h3>
          <p>Как перчатка читает жесты, из чего она сделана и как устроены сервисы. Можно писать по-русски, қазақша или in English.</p>
          <div className="qc-chips">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => onSuggest(s)}>
                {s}
              </button>
            ))}
          </div>
        </section>
      ) : (
        messages.map((m, i) => (
          <div key={m.id ?? i} className={`qc-row qc-row--${m.role} ${m.error ? 'is-error' : ''}`}>
            {m.role === 'model' && <span className="qc-ava" aria-hidden="true">Q</span>}
            <div className="qc-bubble">
              {m.role === 'user' || m.error ? <p>{m.content}</p> : <ChatRich text={m.content} />}
              {m.error && i === lastIdx && (
                <button type="button" className="qc-retry" onClick={onRetry} disabled={busy}>
                  <Icon name="refresh" size={14} /> Повторить
                </button>
              )}
            </div>
          </div>
        ))
      )}

      {busy && (
        <div className="qc-row qc-row--model">
          <span className="qc-ava" aria-hidden="true">Q</span>
          <div className="qc-bubble qc-typing" role="status">
            <Fingers busy />
            <span>Qolqanat печатает…</span>
          </div>
        </div>
      )}
    </div>
  );
}
