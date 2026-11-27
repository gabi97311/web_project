import { ACADEMY_BASE, API_BASE, GEMINI_BASE } from './config';

export class ApiError extends Error {
  constructor(status, message, fields = {}, detail = '') {
    super(message);
    this.status = status;
    this.fields = fields;
    this.detail = detail; // «сырой» detail бэкенда (строка), если он был
  }
}

/** Событие, которое AuthContext слушает, чтобы сбросить пользователя при 401. */
export const UNAUTHORIZED_EVENT = 'auth:unauthorized';
/** Событие для централизованных toast-уведомлений о критических ошибках API (403/5xx/сеть). */
export const API_ERROR_EVENT = 'api:error';

function parseFields(data) {
  // FastAPI отдаёт 422 как { detail: [{ loc: ['body', 'email'], msg: '...' }] }
  const fields = {};
  if (Array.isArray(data?.detail)) {
    for (const item of data.detail) {
      const name = item.loc?.[item.loc.length - 1];
      if (typeof name === 'string') fields[name] = 'Проверьте значение этого поля';
    }
  }
  return fields;
}

function parseMessage(status, data) {
  if (status === 401) return typeof data?.detail === 'string' ? data.detail : 'Нужно войти в аккаунт.';
  if (status === 403) return 'Недостаточно прав для этого действия.';
  if (status === 404) return 'Не найдено.';
  if (status === 422) return 'Проверьте введённые данные.';
  if (status === 429) return 'Слишком много запросов. Попробуйте чуть позже.';
  if (status >= 500) return 'Ошибка на сервере. Попробуйте ещё раз чуть позже.';
  if (typeof data?.detail === 'string') return data.detail;
  return 'Что-то пошло не так. Попробуйте ещё раз.';
}

/**
 * Единый fetch-клиент для всех FastAPI-сервисов.
 * - cookie (access_token / refresh_token) уходят автоматически: credentials: 'include';
 * - принимает AbortSignal, отмену не превращает в ApiError;
 * - при 401 шлёт UNAUTHORIZED_EVENT.
 */
function makeClient(base) {
  return async function request(path, { method = 'GET', body, query, signal } = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query || {})) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const url = `${base}${path}${qs.size ? `?${qs}` : ''}`;

    let res;
    try {
      res = await fetch(url, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal,
      });
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      throw new ApiError(0, 'Нет связи с сервером. Проверьте, что бэкенд запущен.');
    }

    let data = null;
    try {
      data = await res.json();
    } catch {
      /* пустой (204) или не-JSON ответ */
    }

    if (!res.ok) {
      const error = new ApiError(
        res.status,
        parseMessage(res.status, data),
        parseFields(data),
        typeof data?.detail === 'string' ? data.detail : ''
      );
      if (typeof window !== 'undefined') {
        if (res.status === 401) {
          window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
        } else if (res.status === 403 || res.status >= 500) {
          window.dispatchEvent(new CustomEvent(API_ERROR_EVENT, { detail: error }));
        }
      }
      throw error;
    }
    return data;
  };
}

const authRequest = makeClient(API_BASE);
const academyRequest = makeClient(ACADEMY_BASE);
const geminiRequest = makeClient(GEMINI_BASE);

export const api = {
  register: (payload) => authRequest('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => authRequest('/auth/login', { method: 'POST', body: payload }),
  // ВНИМАНИЕ: в auth-service пока нет POST /auth/logout (и /auth/refresh) —
  // без logout httpOnly-cookie остаётся и сессия «воскресает». См. BACKEND_FIXES.md.
  logout: () => authRequest('/auth/logout', { method: 'POST' }),
  me: () => authRequest('/users/me'),
  // Код подтверждения почты: бэкенд отдаёт 429 при повторе до конца 60-секундного cooldown.
  requestCode: (payload) => authRequest('/auth/send-code', { method: 'POST', body: payload }),
  verifyCode: (payload) => authRequest('/auth/verify-code', { method: 'POST', body: payload }),
};

const crud = (resource) => ({
  list: (query) => academyRequest(`/${resource}`, { query: { limit: 100, ...query } }),
  get: (id) => academyRequest(`/${resource}/${id}`),
  create: (body) => academyRequest(`/${resource}`, { method: 'POST', body }),
  update: (id, body) => academyRequest(`/${resource}/${id}`, { method: 'PATCH', body }),
  remove: (id) => academyRequest(`/${resource}/${id}`, { method: 'DELETE' }),
});

export const academy = {
  courses: crud('courses'),
  modules: crud('modules'),
  lessons: {
    ...crud('lessons'),
    addMedia: (lessonId, body) =>
      academyRequest(`/lessons/${lessonId}/media`, { method: 'POST', body }),
    removeMedia: (lessonId, mediaId) =>
      academyRequest(`/lessons/${lessonId}/media/${mediaId}`, { method: 'DELETE' }),
  },

  // Курс целиком: курс → модули → уроки (бэкенд отдаёт их отдельными запросами).
  async tree(courseId) {
    const [course, modules] = await Promise.all([
      academy.courses.get(courseId),
      academy.modules.list({ course_id: courseId }),
    ]);
    const lessons = await Promise.all(
      modules.map((m) => academy.lessons.list({ module_id: m.id }))
    );
    return { course, modules: modules.map((m, i) => ({ ...m, lessons: lessons[i] })) };
  },
};

/** Лимиты из pydantic-схем chat-сервиса (src/gemini/scheme.py). */
export const CHAT_LIMITS = { message: 2000, history: 20, words: 200, word: 30 };

export const assistant = {
  /** POST /gemini/chat  { message: str(1..2000), history: [{role: 'user'|'model', content}] } → { reply } */
  chat: ({ message, history }, signal) =>
    geminiRequest('/gemini/chat', { method: 'POST', body: { message, history }, signal }),

  /** POST /gemini/structure-sentence  { words: str[](≥1), language: 'ru'|'kz'|'en' } → { sentence } */
  structureSentence: ({ words, language }, signal) =>
    geminiRequest('/gemini/structure-sentence', { method: 'POST', body: { words, language }, signal }),
};
