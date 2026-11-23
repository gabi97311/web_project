# Академия жестов — фронтенд (React + Vite)

Лендинг, каталог курсов, обучение, студия для преподавателей, вход/регистрация/профиль.
Работает с двумя бэкендами: `auth-service` и `academy-service`.

## Запуск

```bash
npm install
cp .env.example .env     # поправьте адреса бэкендов при необходимости
npm run dev              # http://localhost:3000
```

| Сервис | Переменная | По умолчанию | Префикс во фронте |
|--------|------------|--------------|-------------------|
| auth-service | `API_URL` | `http://localhost:8000` | `/api` |
| academy-service | `ACADEMY_API_URL` | `http://localhost:8001` | `/academy-api` |

Vite проксирует оба префикса и убирает их, поэтому для браузера всё на одном origin,
а httpOnly-cookie `access_token` уходит и в auth, и в academy без CORS.
Academy проверяет JWT из этой же cookie (публичным ключом auth-сервиса).

## Страницы

| Путь | Доступ | Что это |
|------|--------|---------|
| `/` | все | лендинг |
| `/courses`, `/courses/:id` | все | каталог (только опубликованные), программа курса |
| `/learn/:courseId/:lessonId?` | вошедшие | плеер урока: видео, текст, медиа, отметка «пройдено» |
| `/studio` | instructor, admin | список курсов: создать, опубликовать, удалить |
| `/studio/courses/:id` | instructor, admin | редактор курса: модули, уроки, медиа, порядок |
| `/profile` | вошедшие | профиль; вкладка «Подтверждение email» (`?tab=email`) — подтвердить почту кодом позже |
| `/login`, `/register` | гости | авторизация (после регистрации можно ввести код из письма или пропустить) |
| `/verify-email` | все | подтверждение почты кодом: для вошедших без подтверждения и для гостей, закрывших вкладку после регистрации |

## Что пока заглушка / ограничения бэкенда

- **Прогресс** хранится в `localStorage` (`src/progress.js`): в academy-service нет записи на курс и прогресса.
- **Умная перчатка**: интерактивный урок показывает целевой жест, но распознавания нет (нет API).
- `POST /auth/logout` в auth-service должен существовать, иначе выход только сбросит состояние на клиенте.
- `GET /courses` в academy отдаёт и черновики, если не передан `is_published`; каталог всегда передаёт `is_published=true`,
  но сами эндпоинты чтения публичны (в т.ч. неопубликованные курсы по id).

## Структура

```
src/
  api.js, config.js, AuthContext.jsx, progress.js
  hooks/useFetch.js
  components/   SiteLayout, CourseCard, Field, LessonBody, StateView, ...
  pages/        Landing, Courses, CourseDetail, Lesson, Login, Register, Profile
  pages/studio/ Studio, StudioCourse, LessonForm
  styles.css
```
