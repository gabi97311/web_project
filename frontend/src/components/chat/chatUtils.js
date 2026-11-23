import { CHAT_LIMITS } from '../../api';

/** Одноразовый перенос данных из старых ключей (бренд Qurt) в новые (Qolqanat). */
export function migrateKey(oldKey, newKey) {
  try {
    if (localStorage.getItem(newKey) === null) {
      const v = localStorage.getItem(oldKey);
      if (v !== null) localStorage.setItem(newKey, v);
    }
    localStorage.removeItem(oldKey);
  } catch {
    /* хранилище недоступно */
  }
}

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

/** Человеческие тексты вместо «Сервер ответил 422». */
export function chatErrorMessage(err) {
  switch (err?.status) {
    case 0:
      return 'Нет связи с сервером. Проверьте интернет и повторите.';
    case 401:
      return 'Сессия истекла. Войдите в аккаунт снова и повторите вопрос.';
    case 403:
      return 'Недостаточно прав для этого действия.';
    case 422:
      return `Сообщение не принято сервером. Сократите текст (до ${CHAT_LIMITS.message} символов) и повторите.`;
    case 429:
      return 'Слишком много запросов. Подождите минуту и повторите.';
    case 502:
    case 503:
    case 504:
      return 'AI-сервис временно недоступен. Повторите через минуту.';
    default:
      return err?.status >= 500
        ? 'Ошибка на сервере. Повторите чуть позже.'
        : err?.message || 'Что-то пошло не так. Повторите запрос.';
  }
}

/** Ошибки, после которых имеет смысл считать сервис «не в сети». */
export const isOfflineError = (err) => err?.status === 0 || err?.status >= 500;

/**
 * История для бэкенда (ChatRequest.history):
 * - без сообщений об ошибках и без вопросов, на которые не пришёл ответ;
 * - не больше CHAT_LIMITS.history последних, и обязательно начиная с реплики пользователя
 *   (Gemini не любит диалог, который начинается с «model»).
 */
export function toHistory(messages) {
  const out = [];
  messages.forEach((m, i) => {
    if (m.error || !m.content?.trim()) return;
    if (m.role === 'user' && messages[i + 1]?.error) return;
    out.push({ role: m.role, content: m.content });
  });
  const tail = out.slice(-CHAT_LIMITS.history);
  while (tail.length && tail[0].role !== 'user') tail.shift();
  return tail;
}

export function loadMessages(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key));
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (m) => (m?.role === 'user' || m?.role === 'model') && typeof m.content === 'string' && m.content
    );
  } catch {
    return [];
  }
}

export function saveMessages(key, messages) {
  try {
    const keep = messages.filter((m) => !m.error).slice(-100);
    if (keep.length) localStorage.setItem(key, JSON.stringify(keep));
    else localStorage.removeItem(key);
  } catch {
    /* приватный режим / переполнение — история просто не сохранится */
  }
}
