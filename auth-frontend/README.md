# Auth frontend (React + Vite)

Фронтенд для `auth-service`: регистрация, вход, профиль (`GET /users/me`).

## Запуск

```bash
npm install
cp .env.example .env     # при необходимости поменяйте API_URL
npm run dev              # http://localhost:3000
```

Бэкенд должен работать на `http://localhost:8000` (или на адресе из `API_URL`).

## Как это работает

- Запросы идут на `/api/...`, Vite проксирует их на бэкенд (`vite.config.js`) и убирает префикс `/api`.
  Для браузера всё живёт на одном origin, поэтому httpOnly-cookie `access_token` / `refresh_token` работают без CORS.
- Сессия определяется запросом `GET /users/me` при загрузке страницы.
- После регистрации выполняется автоматический вход.
- Выход вызывает `POST /auth/logout` — на бэкенде такого эндпоинта пока нет (см. ниже).

## Эндпоинты, которые использует фронт

| Метод | Путь | Назначение |
|-------|------|------------|
| POST | `/auth/register` | регистрация |
| POST | `/auth/login` | вход, ставит cookie |
| GET | `/users/me` | текущий пользователь |
| POST | `/auth/logout` | выход (нужно добавить на бэкенде) |

## Структура

```
src/
  api.js            fetch-обёртка, разбор ошибок FastAPI
  AuthContext.jsx   состояние пользователя, login / register / logout
  App.jsx           маршруты и защита страниц
  validation.js     проверки полей (те же лимиты, что в pydantic-схемах)
  pages/            Login, Register, Profile
  components/       Field, AuthLayout
  config.js         название приложения
  styles.css
```
