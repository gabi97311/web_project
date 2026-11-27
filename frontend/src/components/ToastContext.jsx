import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';

const ToastContext = createContext(null);

const DEFAULT_DURATION = 4500;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());
  const seq = useRef(0);

  const dismiss = useCallback((id) => {
    const t = timers.current.get(id);
    if (t) {
      clearTimeout(t);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (message, { tone = 'info', duration = DEFAULT_DURATION } = {}) => {
      if (!message) return null;
      const id = ++seq.current;
      setToasts((prev) => {
        // Не плодим одинаковые уведомления подряд (например, при пачке 401/сетевых ошибок).
        if (prev.some((t) => t.message === message && t.tone === tone)) return prev;
        return [...prev.slice(-3), { id, message, tone }];
      });
      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration);
        timers.current.set(id, timer);
      }
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  const api = useMemo(
    () => ({
      show: push,
      success: (msg, opts) => push(msg, { ...opts, tone: 'ok' }),
      error: (msg, opts) => push(msg, { ...opts, tone: 'error', duration: opts?.duration ?? 6000 }),
      info: (msg, opts) => push(msg, { ...opts, tone: 'info' }),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast toast--${t.tone}`}
            role={t.tone === 'error' ? 'alert' : 'status'}
          >
            <span className="toast__icon" aria-hidden="true">
              <Icon name={t.tone === 'ok' ? 'check' : t.tone === 'error' ? 'alert' : 'info'} size={18} />
            </span>
            <p className="toast__msg">{t.message}</p>
            <button
              type="button"
              className="toast__close"
              onClick={() => dismiss(t.id)}
              aria-label="Закрыть уведомление"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
