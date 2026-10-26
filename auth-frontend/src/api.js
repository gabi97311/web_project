import { API_BASE } from './config';

export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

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
  if (status === 422) return 'Проверьте введённые данные.';
  if (status >= 500) return 'Ошибка на сервере. Попробуйте ещё раз чуть позже.';
  if (typeof data?.detail === 'string') return data.detail;
  return 'Что-то пошло не так. Попробуйте ещё раз.';
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте, что бэкенд запущен.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* пустой или не-JSON ответ */
  }

  if (!res.ok) throw new ApiError(res.status, parseMessage(res.status, data), parseFields(data));
  return data;
}

export const api = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/users/me'),
};
