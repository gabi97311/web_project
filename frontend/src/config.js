export const APP_NAME = 'Qolqanat';
// Главный экран приложения для авторизованного пользователя (куда ведёт логотип и редирект после входа).
export const HOME_AUTH = '/courses';
export const API_BASE = '/api';              // auth-service
export const ACADEMY_BASE = '/academy-api';  // academy-service
export const GEMINI_BASE = '/gemini-api';    // chat-сервис (Gemini): /gemini/chat, /gemini/structure-sentence
export const STAFF_ROLES = ['instructor', 'admin'];
export const ADMIN_ROLES = ['admin'];

// Подтверждение почты кодом (auth-service: /auth/send-code, /auth/verify-code).
export const VERIFY_PATH = '/verify-email';
export const CODE_LENGTH = 6;          // длина кода (VerifyCodeScheme.code: min=max=6)
export const RESEND_COOLDOWN_SEC = 60; // cooldown повторной отправки на бэкенде (429 раньше)
// false (по умолчанию) — подтверждение по выбору: можно пропустить при регистрации и пройти позже
// во вкладке «Подтверждение email» в профиле (/profile?tab=email).
// true — аккаунт без подтверждённой почты не попадает в защищённые разделы (/learn, /profile, /studio)
// и после входа отправляется вводить код.
export const REQUIRE_VERIFIED_EMAIL = false;
export const PROFILE_VERIFY_PATH = '/profile?tab=email';
