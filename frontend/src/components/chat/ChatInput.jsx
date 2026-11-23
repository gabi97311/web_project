import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CHAT_LIMITS } from '../../api';
import Icon from './icons';

const MAX_HEIGHT = 120; // px

/**
 * Поле ввода: Enter — отправить, Shift+Enter — новая строка.
 * Во время IME-ввода (isComposing) Enter не отправляет сообщение.
 * Поле не блокируется, пока идёт ответ — можно готовить следующий вопрос.
 */
const ChatInput = forwardRef(function ChatInput({ busy, onSend }, ref) {
  const [text, setText] = useState('');
  const taRef = useRef(null);

  useImperativeHandle(ref, () => ({ focus: () => taRef.current?.focus() }), []);

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, MAX_HEIGHT)}px`;
  }, [text]);

  const canSend = !busy && text.trim().length > 0;

  const submit = () => {
    if (!canSend) return;
    const value = text;
    setText('');
    taRef.current?.focus();
    // false — сообщение не принято (пустое / уже идёт запрос): возвращаем текст в поле.
    Promise.resolve(onSend(value)).then((accepted) => {
      if (accepted === false) setText((cur) => cur || value);
    });
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const nearLimit = text.length > CHAT_LIMITS.message * 0.8;

  return (
    <form className="qc-composer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="qc-field">
        <textarea
          ref={taRef}
          rows={1}
          value={text}
          maxLength={CHAT_LIMITS.message}
          placeholder="Напишите вопрос…"
          aria-label="Сообщение"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className="qc-send" disabled={!canSend} aria-label="Отправить">
          <Icon name="send" size={18} />
        </button>
      </div>
      <small className={nearLimit ? 'is-warn' : ''}>
        {nearLimit ? `${text.length} / ${CHAT_LIMITS.message}` : 'Enter — отправить, Shift+Enter — новая строка'}
      </small>
    </form>
  );
});

export default ChatInput;
