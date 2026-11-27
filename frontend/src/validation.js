const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLogin({ username, password }) {
  const errors = {};
  if (!username.trim()) errors.username = 'Введите логин';
  if (!password) errors.password = 'Введите пароль';
  return errors;
}

export function validateRegister(v) {
  const errors = {};
  const username = v.username.trim();

  if (username.length < 3 || username.length > 50) errors.username = 'Логин должен быть от 3 до 50 символов';
  if (!EMAIL_RE.test(v.email.trim()) || v.email.trim().length > 255) errors.email = 'Введите корректный email';
  if (v.password.length < 8 || v.password.length > 128) errors.password = 'Пароль должен быть от 8 до 128 символов';
  if (v.confirm !== v.password) errors.confirm = 'Пароли не совпадают';

  return errors;
}

export function validateEmail(value) {
  const email = value.trim();
  return !EMAIL_RE.test(email) || email.length > 255 ? 'Введите корректный email' : '';
}

export function validateOptionalUrl(value) {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (trimmed.length > 512) return 'Ссылка не должна превышать 512 символов';
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return 'Ссылка должна начинаться с http:// или https://';
    }
    return '';
  } catch {
    return 'Введите корректный URL (например, https://example.com/...)';
  }
}
