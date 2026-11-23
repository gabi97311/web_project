import { HOME_AUTH, REQUIRE_VERIFIED_EMAIL, VERIFY_PATH } from './config';

/**
 * Куда отправить пользователя после входа / регистрации:
 * туда, откуда его отправили на /login (state.from), иначе — в рабочее пространство.
 */
export function afterAuthPath(location) {
  const from = location?.state?.from;
  if (from?.pathname && !['/login', '/register', VERIFY_PATH].includes(from.pathname)) {
    return `${from.pathname}${from.search || ''}${from.hash || ''}`;
  }
  return HOME_AUTH;
}

/** Нужно ли пользователю сначала подтвердить почту. */
export function needsVerification(user) {
  return REQUIRE_VERIFIED_EMAIL && !!user && !user.is_verified;
}

/** Куда вести сразу после входа: на ввод кода (если почта не подтверждена) или обратно/в рабочее пространство. */
export function postAuthPath(user, location) {
  return needsVerification(user) ? VERIFY_PATH : afterAuthPath(location);
}
