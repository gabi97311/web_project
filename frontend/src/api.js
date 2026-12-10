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
  if (status === 422) {
    if (typeof data?.detail === 'string') return data.detail;
    if (Array.isArray(data?.detail) && typeof data.detail[0]?.msg === 'string') {
      return data.detail[0].msg.replace(/^Value error,\s*/i, '');
    }
    return 'Проверьте введённые данные.';
  }
  if (status === 429) return 'Слишком много запросов. Попробуйте чуть позже.';
  if (status >= 500) {
    if (typeof data?.detail === 'string' && data.detail !== 'Internal server error') return data.detail;
    return 'Ошибка на сервере. Попробуйте ещё раз чуть позже.';
  }
  if (typeof data?.detail === 'string') return data.detail;
  return 'Что-то пошло не так. Попробуйте ещё раз.';
}

/**
 * Единый fetch-клиент для всех FastAPI-сервисов.
 * - cookie (access_token / refresh_token) уходят автоматически: credentials: 'include';
 * - принимает AbortSignal, отмену не превращает в ApiError;
 * - при 401 шлёт UNAUTHORIZED_EVENT (если не передан silentAuth).
 */
function makeClient(base) {
  return async function request(path, { method = 'GET', body, query, signal, silentAuth = false } = {}) {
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
        if (res.status === 401 && !silentAuth) {
          window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
        } else if (!silentAuth && (res.status === 403 || res.status >= 500)) {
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

/** Лимиты и разрешённые типы файлов из academy-service (src/storage/scheme.py). */
export const STORAGE_LIMITS = {
  video: {
    maxSize: 500 * 1024 * 1024,
    maxLabel: '500 МБ',
    accept: '.mp4,.webm,.mov,video/mp4,video/webm,video/quicktime',
    allowedTypes: ['video/mp4', 'video/webm', 'video/quicktime'],
    mimeByExt: { '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' },
    extsLabel: 'MP4, WebM, MOV',
  },
  image: {
    maxSize: 10 * 1024 * 1024,
    maxLabel: '10 МБ',
    accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
    allowedTypes: ['image/jpeg', 'image/png', 'image/webp'],
    mimeByExt: { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' },
    extsLabel: 'JPG, PNG, WebP',
  },
};

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  const units = ['Б', 'КБ', 'МБ', 'ГБ'];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  return `${val >= 10 || i === 0 ? Math.round(val) : val.toFixed(1)} ${units[i]}`;
}

export function resolveStorageFileMeta(kind, file) {
  const cfg = STORAGE_LIMITS[kind];
  if (!cfg) throw new ApiError(422, 'Неподдерживаемый тип файла.');
  if (!file || !file.name) throw new ApiError(422, 'Выберите файл для загрузки.');
  if (file.size <= 0) throw new ApiError(422, 'Файл пустой.');
  if (file.size > cfg.maxSize) {
    throw new ApiError(422, `Файл слишком большой (${formatBytes(file.size)}). Максимум — ${cfg.maxLabel}.`);
  }

  const cleanName = file.name.replace(/[/\\]/g, '_').replace(/\.\.+/g, '.').trim();
  const dot = cleanName.lastIndexOf('.');
  const ext = dot >= 0 ? cleanName.slice(dot).toLowerCase() : '';
  const inferredMime = cfg.mimeByExt[ext];

  if (!inferredMime) {
    throw new ApiError(422, `Неподдерживаемое расширение «${ext || 'без расширения'}». Разрешены: ${cfg.extsLabel}.`);
  }

  // На Windows браузер иногда не определяет MIME для .mov/.webp — берём каноничный по расширению.
  const contentType = cfg.allowedTypes.includes(file.type) ? file.type : inferredMime;
  if (cfg.mimeByExt[ext] !== contentType) {
    // Например, .png с MIME image/jpeg → используем MIME по расширению, если совпадает с бэкенд-правилом.
    return { filename: cleanName, content_type: inferredMime, size: file.size };
  }
  return { filename: cleanName, content_type: contentType, size: file.size };
}

/** Прямая загрузка в S3 по presigned POST с прогрессом (0..100) и отменой через AbortSignal. */
function postToS3(uploadUrl, fields, file, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    for (const [k, v] of Object.entries(fields || {})) {
      formData.append(k, v);
    }
    // В AWS S3 presigned POST поле `file` обязательно должно идти последним.
    formData.append('file', file);

    const onAbort = () => xhr.abort();
    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Upload aborted', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve();
      } else {
        reject(new ApiError(xhr.status || 502, `S3 отклонил загрузку файла (код ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new ApiError(
          0,
          'Не удалось загрузить файл в S3. Проверьте интернет-соединение или настройки CORS у бакета.'
        )
      );
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException('Upload aborted', 'AbortError'));
    };

    xhr.open('POST', uploadUrl);
    xhr.send(formData);
  });
}

const storageUrlCache = new Map();

export function invalidateStorageUrl(fileId) {
  if (fileId) storageUrlCache.delete(fileId);
}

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

  storage: {
    initVideoUpload: (body, signal) =>
      academyRequest('/storage/videos/uploads', { method: 'POST', body, signal }),
    initImageUpload: (body, signal) =>
      academyRequest('/storage/images/uploads', { method: 'POST', body, signal }),
    confirm: (fileId, signal) =>
      academyRequest(`/storage/files/${fileId}/confirm`, { method: 'POST', signal }),
    listFiles: (query, signal) =>
      academyRequest('/storage/files', { query: { limit: 100, ...query }, signal }),
    getFile: (fileId, signal) =>
      academyRequest(`/storage/files/${fileId}`, { signal }),
    getUrl: async (fileId, { download = false, signal, silentAuth = false, force = false } = {}) => {
      if (!download && !force) {
        const cached = storageUrlCache.get(fileId);
        if (cached && cached.expiresAt > Date.now() + 60_000) {
          return cached.data;
        }
      }
      const data = await academyRequest(`/storage/files/${fileId}/url`, {
        query: download ? { download: true } : undefined,
        signal,
        silentAuth,
      });
      if (!download && data?.url) {
        storageUrlCache.set(fileId, {
          data,
          expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
        });
      }
      return data;
    },
    remove: async (fileId) => {
      await academyRequest(`/storage/files/${fileId}`, { method: 'DELETE' });
      storageUrlCache.delete(fileId);
    },

    /** Полный 3-шаговый сценарий: init presigned POST → загрузка в S3 → confirm. */
    async uploadFile(kind, file, { onProgress, onStage, signal } = {}) {
      const meta = resolveStorageFileMeta(kind, file);
      onStage?.('init');
      const init =
        kind === 'image'
          ? await academy.storage.initImageUpload(meta, signal)
          : await academy.storage.initVideoUpload(meta, signal);

      onStage?.('uploading');
      onProgress?.(0);
      await postToS3(init.upload_url, init.fields, file, { onProgress, signal });

      onStage?.('confirming');
      const confirmed = await academy.storage.confirm(init.file_id, signal);
      onStage?.('done');
      return confirmed;
    },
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
