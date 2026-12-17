import { useCallback, useEffect, useRef, useState } from 'react';
import { assistant, CHAT_LIMITS } from '../../api';
import { chatErrorMessage, isOfflineError, loadMessages, saveMessages, toHistory, uid } from './chatUtils';

/**
 * Состояние и логика чата: история (в localStorage, отдельная для каждого пользователя),
 * отправка, отмена, повтор. UI про fetch ничего не знает.
 *
 * @param {{ storageKey: string, onReply?: () => void }} opts
 */
export function useChat({ storageKey, onReply }) {
  const [messages, setMessages] = useState(() => loadMessages(storageKey));
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);

  const messagesRef = useRef(messages);
  const busyRef = useRef(false);
  const ctrlRef = useRef(null);
  const seqRef = useRef(0);
  const onReplyRef = useRef(onReply);
  onReplyRef.current = onReply;

  const commit = useCallback(
    (next) => {
      messagesRef.current = next;
      setMessages(next);
      saveMessages(storageKey, next);
    },
    [storageKey]
  );

  const abort = useCallback(() => {
    seqRef.current += 1; // все запоздавшие ответы будут проигнорированы
    ctrlRef.current?.abort();
    busyRef.current = false;
    setBusy(false);
  }, []);

  useEffect(() => () => ctrlRef.current?.abort(), []);

  /** base — сообщения, после которых добавляем вопрос (нужно для «Повторить»). */
  const run = useCallback(
    async (text, base) => {
      const message = text.trim().slice(0, CHAT_LIMITS.message);
      if (!message || busyRef.current) return false;

      const history = toHistory(base);
      const id = ++seqRef.current;
      const ctrl = new AbortController();
      ctrlRef.current = ctrl;
      busyRef.current = true;
      setBusy(true);
      commit([...base, { id: uid(), role: 'user', content: message }]);

      try {
        const current_path = typeof window !== 'undefined' ? window.location.pathname : undefined;
        const data = await assistant.chat({ message, history, current_path }, ctrl.signal);
        if (id !== seqRef.current) return true;
        const reply = (data?.reply ?? '').trim() || 'Не удалось сформировать ответ. Попробуйте переформулировать вопрос.';
        commit([
          ...messagesRef.current,
          {
            id: uid(),
            role: 'model',
            content: reply,
            ai_generated: data?.ai_generated !== false,
            model: data?.model || '',
            sources: Array.isArray(data?.sources) ? data.sources : [],
            navigation: Array.isArray(data?.navigation) ? data.navigation : [],
            insufficient_data: Boolean(data?.insufficient_data),
            service_degraded: Boolean(data?.service_degraded),
            pii_redacted: Boolean(data?.pii_redacted),
            notice: data?.notice || '',
          },
        ]);
        setOnline(!data?.service_degraded);
        onReplyRef.current?.();
      } catch (e) {
        if (e?.name === 'AbortError' || id !== seqRef.current) return true;
        if (isOfflineError(e)) setOnline(false);
        commit([...messagesRef.current, { id: uid(), role: 'model', error: true, content: chatErrorMessage(e) }]);
      } finally {
        if (id === seqRef.current) {
          busyRef.current = false;
          setBusy(false);
        }
      }
      return true;
    },
    [commit]
  );

  const send = useCallback((text) => run(text, messagesRef.current), [run]);

  const retry = useCallback(() => {
    const list = messagesRef.current;
    const lastUserIdx = list.map((m) => m.role).lastIndexOf('user');
    if (lastUserIdx < 0) return;
    run(list[lastUserIdx].content, list.slice(0, lastUserIdx));
  }, [run]);

  const clear = useCallback(() => {
    abort();
    commit([]);
  }, [abort, commit]);

  return { messages, busy, online, send, retry, clear };
}
