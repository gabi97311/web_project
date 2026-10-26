const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLogin({ username, password }) {
  const errors = {};
  if (!username.trim()) errors.username = 'Введите имя пользователя';
  if (!password) errors.password = 'Введите пароль';
  return errors;
}

export function validateRegister(v) {
  const errors = {};
  const username = v.username.trim();

  if (username.length < 3 || username.length > 50) errors.username = 'От 3 до 50 символов';
  if (!EMAIL_RE.test(v.email.trim()) || v.email.trim().length > 255) errors.email = 'Введите корректный email';
  if (v.first_name.length > 100) errors.first_name = 'Не длиннее 100 символов';
  if (v.last_name.length > 100) errors.last_name = 'Не длиннее 100 символов';
  if (v.password.length < 8 || v.password.length > 128) errors.password = 'От 8 до 128 символов';
  if (v.confirm !== v.password) errors.confirm = 'Пароли не совпадают';

  return errors;
}
