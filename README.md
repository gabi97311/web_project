<div align="center">

# Qolqanat

**Assistive-technology LMS & AI platform for people with hearing and speech impairments.**

*«Қолқанат» — Kazakh for "wing of support".*

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-async-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18%20%7C%20Vite-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

</div>

---

## Table of Contents

1. [Project Objective & Domain Context](#1-project-objective--domain-context)
2. [System Architecture](#2-system-architecture)
3. [Tech Stack](#3-tech-stack)
4. [Database Schema (ER Diagrams)](#4-database-schema-er-diagrams)
5. [User Roles, RBAC & Multi-Factor Security (2FA / 3FA)](#5-user-roles-rbac--multi-factor-security-2fa--3fa)
6. [Getting Started & Demo Data Preparation](#6-getting-started--demo-data-preparation)
7. [Complete List of Implemented Features (24 Features)](#7-complete-list-of-implemented-features-24-features)
8. [Test Plan & Failure Scenarios (15 Scenarios)](#8-test-plan--failure-scenarios-15-scenarios)
9. [Running Automated Tests](#9-running-automated-tests)
10. [Project Structure](#10-project-structure)

---

## 1. Project Objective & Domain Context

**Qolqanat** removes communication and educational barriers for deaf, hard-of-hearing, and non-speaking people, their families, and sign-language instructors.

- **Academy (LMS):** Sign-language & smart-glove courses organized into categories, modules, video lessons (with mirror/speed/loop gesture study controls), S3 media library, and PostgreSQL-persisted per-user learning progress.
- **Practice Hub:** Concurrent booking of live sign-language / smart-glove lab slots (`SELECT ... FOR UPDATE`) and multi-stage applications (training, instructor status, certification).
- **Analytics & Auditability:** Interactive progress analytics with period/category/scope filters plus a full staff activity audit trail with working **Undo**.
- **AI Assistant with Hybrid RAG:** Contextual sign-language & platform helper built on Google Gemini + curated trilingual knowledge base + live `academy-service` catalog indexing, offering in-app navigation buttons, cited sources, automatic PII redaction, and graceful outage fallback.
- **Accessibility First (No Voice Control):** Because the target audience includes non-speaking and deaf users, **voice control is intentionally excluded**. Instead, the UI focuses on WCAG 2.1 AA/AAA visual accessibility: High-Contrast mode, Large Font mode, Reduced Motion mode, full keyboard navigation (focus-trapped modals, WAI-ARIA tablists, skip-links), and trilingual **RU / KZ / EN** localization.

---

## 2. System Architecture

The system consists of three independent asynchronous FastAPI microservices and a React/Vite SPA behind Nginx. Services share no cross-database foreign keys; authentication is stateless via **ES256 JWT** (`auth-service` signs with private key, `academy-service` verifies locally with public key).

```mermaid
flowchart LR
    Client["Web Client (React + Vite)<br/>http://localhost:3200"]

    subgraph Microservices
        Auth["auth-service<br/>:8200 (internal :8000)"]
        Academy["academy-service<br/>:8201 (internal :8001)"]
        ML["ml-service (AI / RAG)<br/>:8202 (internal :8002)"]
    end

    AuthDB[("PostgreSQL :5455<br/>glove_auth_database")]
    AcademyDB[("PostgreSQL :5455<br/>academy_database")]
    Redis[("Redis :6399<br/>rate-limit · 2FA/3FA<br/>challenges · verify codes")]
    Gemini["Google Gemini API"]
    S3["AWS S3 (optional media)"]

    Client --> Auth
    Client --> Academy
    Client --> ML
    Auth --> AuthDB
    Auth --> Redis
    Academy --> AcademyDB
    Academy -.-> S3
    ML --> Academy
    ML --> Gemini
```

| Container (`qolqanat-course`) | Host Port | Internal Port | Responsibility |
|---|---|---|---|
| `qolqanat-course-frontend` | `3200` | `80` | React 18 SPA (Nginx), responsive UI, A11y modes, RU/KZ/EN i18n |
| `qolqanat-course-auth` | `8200` | `8000` | Registration, login, JWT ES256 cookies, refresh, logout, rate-limit, RBAC, 2FA (TOTP), 3FA (WebAuthn), CSV export |
| `qolqanat-course-academy` | `8201` | `8001` | Courses, categories, archive, modules, lessons, CSV import, DB progress, bookings, applications, analytics, activity Undo |
| `qolqanat-course-ml` | `8202` | `8002` | Hybrid RAG assistant, in-app navigation, PII sanitizer, Gemini sentence structuring & graceful fallback |
| `qolqanat-course-postgres` | `5455` | `5432` | PostgreSQL 17 (`glove_auth_database` + `academy_database`) |
| `qolqanat-course-redis` | `6399` | `6379` | Login rate-limiting, verification codes, 2FA login tokens, WebAuthn challenges, single-use 3FA tokens |

---

## 3. Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, `pydantic-settings` |
| **Database & Cache** | PostgreSQL 17, SQLAlchemy 2.0 (async), `asyncpg`, Alembic, Redis 7 |
| **Security & MFA** | ES256 JWT in `httpOnly` cookies, Argon2id (`pwdlib`), TOTP (`pyotp` + `qrcode`), FIDO2/WebAuthn Biometrics (`webauthn`) |
| **AI & RAG** | Google Gemini (`google-genai`), Hybrid lexical + live-catalog RAG, regex PII sanitizer |
| **Frontend** | React 18, React Router v6, Vite 5, custom CSS design system (responsive + High Contrast + Large Font) |
| **Testing & DevOps** | `pytest`, `pytest-asyncio`, `httpx`, Docker Compose (isolated stack `qolqanat-course`) |

---

## 4. Database Schema (ER Diagrams)

### 4.1 `glove_auth_database` (`auth-service`)

```mermaid
erDiagram
    users ||--o{ webauthn_credentials : "has biometric keys"

    users {
        uuid id PK
        string username UK
        string email UK
        string hashed_password
        string google_id UK
        string first_name
        string last_name
        string avatar_url
        enum role "student | instructor | admin"
        boolean is_active
        boolean is_verified
        string totp_secret
        boolean totp_enabled
        timestamptz created_at
        timestamptz updated_at
    }

    webauthn_credentials {
        uuid id PK
        uuid user_id FK
        string credential_id UK
        bytea public_key
        bigint sign_count
        string device_name
        string transports
        timestamptz created_at
        timestamptz last_used_at
    }
```

### 4.2 `academy_database` (`academy-service`)

```mermaid
erDiagram
    storage ||--o{ courses : "cover_file_id"
    storage ||--o{ lessons : "video_file_id"
    storage ||--o{ lesson_media : "file_id"
    courses ||--o{ modules : "contains (CASCADE)"
    modules ||--o{ lessons : "contains (CASCADE)"
    lessons ||--o{ lesson_media : "attachments (CASCADE)"
    lessons ||--o{ lesson_progress : "tracked per user (CASCADE)"
    courses ||--o{ applications : "optional course_id (SET NULL)"
    courses ||--o{ practice_slots : "optional course_id (SET NULL)"
    practice_slots ||--o{ slot_bookings : "reservations (CASCADE)"

    courses {
        uuid id PK
        string title
        text description
        uuid cover_file_id FK
        string cover_url
        string category "basics | dactyl | everyday | glove | pedagogy"
        boolean is_published
        boolean is_archived
        timestamptz created_at
        timestamptz updated_at
    }

    modules {
        uuid id PK
        uuid course_id FK
        string title
        int order_index
    }

    lessons {
        uuid id PK
        uuid module_id FK
        string title
        text content
        uuid video_file_id FK
        string video_url
        string target_gesture
        boolean is_interactive
        int order_index
    }

    lesson_media {
        uuid id PK
        uuid lesson_id FK
        string media_type
        uuid file_id FK
        string media_url
    }

    lesson_progress {
        uuid user_id PK
        uuid lesson_id PK, FK
        timestamptz completed_at
    }

    storage {
        uuid id PK
        uuid owner_id
        enum kind "image | video"
        string key UK
        string filename
        string content_type
        bigint size
        enum status "pending | uploaded"
        timestamptz created_at
    }

    applications {
        uuid id PK
        uuid user_id
        string applicant_name
        string application_type "glove_training | instructor_role | certification"
        uuid course_id FK
        text motivation
        string status "submitted | under_review | approved | rejected | withdrawn"
        uuid reviewer_id
        text reviewer_comment
        timestamptz created_at
        timestamptz updated_at
    }

    practice_slots {
        uuid id PK
        string title
        text description
        string instructor_name
        string location
        uuid course_id FK
        timestamptz starts_at
        timestamptz ends_at
        int capacity
        boolean is_active
        timestamptz created_at
    }

    slot_bookings {
        uuid id PK
        uuid slot_id FK
        uuid user_id
        string participant_name
        string status "confirmed | cancelled (partial unique on slot_id, user_id)"
        timestamptz created_at
    }

    activity_logs {
        uuid id PK
        uuid actor_id
        string actor_role
        string entity_type "course | module | lesson | application"
        uuid entity_id
        string entity_title
        string action "create | update | archive | unarchive | transition | delete | undo"
        jsonb before_data
        jsonb after_data
        timestamptz undone_at
        uuid undone_by
        timestamptz created_at
    }
```

---

## 5. User Roles, RBAC & Multi-Factor Security (2FA / 3FA)

### Role Matrix

| Capability | `student` | `instructor` | `admin` |
|---|:---:|:---:|:---:|
| Browse published courses, search/filter by category, complete lessons (DB progress) | Yes | Yes | Yes |
| Edit own profile (`username`, `first_name`, `last_name`, `avatar_url`), manage own 2FA/3FA | Yes | Yes | Yes |
| Book/cancel practice slots, submit & withdraw own applications | Yes | Yes | Yes |
| View personal learning analytics (`scope=me`) & use AI RAG Assistant | Yes | Yes | Yes |
| Create/edit/archive courses, modules, lessons, S3 media, Bulk CSV lesson import | — | Yes | Yes |
| Create/delete practice slots, review/approve/reject applications | — | Yes | Yes |
| View platform-wide analytics (`scope=platform`) & Activity History with **Undo** | — | Yes | Yes |
| List all users, activate/deactivate accounts (`PATCH /users/{id}/status`) | — | — | Yes |
| Change user roles (`PATCH /users/{id}/role`) & Export users CSV (`GET /users/export`) | — | — | **Yes + 3FA** |

### Multi-Factor Security Architecture

- **2FA on Login (TOTP):** Configured via QR code in `Profile -> Security` (`/profile?tab=security`). Uses RFC 6238 6-digit codes (`pyotp`) with Redis replay protection and short-lived challenge token on `/auth/login/2fa`.
- **3FA on Sensitive Actions:** Required for **changing a user's role** (`action="change_role"`) and **exporting the users CSV** (`action="export_users"`). Server verifies **all three independent factors simultaneously**:
  1. **Knowledge:** Current account password (Argon2id hash).
  2. **Possession:** Fresh 6-digit TOTP authenticator code (with replay guard).
  3. **Inherence (Biometric):** Device biometric verification (Face ID / Touch ID / Windows Hello) via FIDO2/WebAuthn (`require_user_verification=True`). Raw biometric templates never leave the user's device; only cryptographic public keys are stored in `webauthn_credentials`.
- On success, `POST /auth/3fa/verify` issues a single-use `X-3FA-Token` bound to `(user_id, action)` in Redis (TTL 180s), atomically consumed on the target endpoint.

---

## 6. Getting Started & Demo Data Preparation

### 6.1 Prerequisites

- Docker Desktop (Docker + Docker Compose v2)
- OpenSSL (to generate an ES256 key pair if not already created)
- Optional: Google Gemini API key (without a real key, the AI assistant automatically works in **degraded RAG knowledge-base fallback mode**)

### 6.2 Generate ES256 Keys & Configure `.env` Files

All `.env` files and `certs/*.pem` keys are gitignored and must stay local.

```bash
# 1. Generate ES256 key pair
mkdir -p auth-service/certs academy-service/certs
openssl ecparam -name prime256v1 -genkey -noout -out auth-service/certs/private_key.pem
openssl ec -in auth-service/certs/private_key.pem -pubout -out auth-service/certs/public_key.pem
cp auth-service/certs/public_key.pem academy-service/certs/public_key.pem
```

Create local `.env` files for each service:

- **`auth-service/.env`**: `DATABASE_URL=postgresql+asyncpg://postgres:postgres@postgres:5432/glove_auth_database`, `REDIS_URL=redis://redis:6379/0`, `WEBAUTHN_RP_ID=localhost`, `WEBAUTHN_ORIGIN=http://localhost:3200`, SMTP variables (`CHANGE_ME_*` if not sending real emails).
- **`academy-service/.env`**: `DATABASE_URL=postgresql+asyncpg://postgres:postgres@postgres:5432/academy_database`, optional AWS S3 variables.
- **`ml-service/.env`**: `GEMINI_API_KEY=<your-key-or-placeholder>`, `GEMINI_MODEL=gemini-2.5-flash`, `ACADEMY_SERVICE_URL=http://academy-service:8001`.
- **`frontend/.env`**: `VITE_AUTH_API_URL=http://localhost:8200`, `VITE_ACADEMY_API_URL=http://localhost:8201`, `VITE_ML_API_URL=http://localhost:8202`.

### 6.3 Launch the Isolated Docker Stack

```bash
docker compose up -d --build
```

Alembic migrations run automatically on startup for both `auth-service` and `academy-service`.

| Service | URL |
|---|---|
| **Web Application (Frontend)** | http://localhost:3200 |
| **Auth Service Swagger UI** | http://localhost:8200/docs |
| **Academy Service Swagger UI** | http://localhost:8201/docs |
| **ML / AI Service Swagger UI** | http://localhost:8202/docs |

### 6.4 Demo Data Preparation

1. **Register 2–3 accounts** at `http://localhost:3200/register` (e.g., `admin_demo`, `instructor_demo`, `student_demo`).
2. **Promote the initial admin account** directly in PostgreSQL (since self-elevation via API is blocked by design):
   ```bash
   docker exec -it qolqanat-course-postgres psql -U postgres -d glove_auth_database \
     -c "UPDATE users SET role = 'admin', is_verified = true WHERE username = 'admin_demo';"
   ```
3. **Configure 2FA & Biometrics for `admin_demo`**: log in at `http://localhost:3200/login` -> `Profile -> Security` -> enable TOTP (scan QR with Google Authenticator / Authy) -> register device biometric passkey (Windows Hello / Touch ID / Face ID).
4. **Promote `instructor_demo` via UI + 3FA**: open `/admin/users`, change `instructor_demo` role to `instructor`, complete the 3FA modal (password + TOTP + device biometrics).
5. **Create demo LMS content**: open `/studio` -> create a course with category (e.g., `basics` / `glove`) -> add a module -> either add lessons manually or import a CSV batch in the **Импорт CSV** tab (a sample CSV template can be downloaded directly from the UI).
6. **Create a practice slot**: open `/practice` -> click **Новый слот** with `capacity = 1` to demonstrate concurrent booking conflict (`409`).

---

## 7. Complete List of Implemented Features (24 Features)

| # | Feature Name | Allowed Role(s) | How to Test |
|---|---|---|---|
| 1 | **User Registration & Validation** | Guest | Open `/register`, submit valid email/username/password; verify weak password or duplicate email returns field-level validation error (`422`/`409`). |
| 2 | **Login (Email or Username) & `httpOnly` Cookies** | Guest | Sign in at `/login` using either email or username; verify `access_token` and `refresh_token` cookies are set and user lands on `/courses`. |
| 3 | **Silent Token Refresh & Logout** | Any authenticated | Wait/expire access token or call `POST /auth/refresh` (verifies fresh access cookie); click **Logout** in header menu and verify cookies are cleared and `/profile` redirects to `/login`. |
| 4 | **Redis Login Brute-Force Rate Limiting** | Guest | Submit wrong password 5 times in a row for the same account; verify 6th attempt returns `429 Too Many Requests` with `Retry-After` header. |
| 5 | **Email Verification Code (Redis TTL)** | Any authenticated | Open `/profile?tab=email`, send verification code and submit 6-digit code; verify account status switches to Verified. |
| 6 | **Profile Editing with Privilege-Escalation Guard** | Any authenticated | Open `/profile?tab=edit`, update name/username/avatar URL and save. Attempt `PATCH /users/me` with `{"role":"admin"}` via API and verify `422` rejection (`extra="forbid"`). |
| 7 | **2FA (TOTP) Setup, Enable, Disable & Login Gate** | Any authenticated | Open `/profile?tab=security`, generate QR secret, confirm with 6-digit TOTP code. Log out and log back in — verify second step prompts for 6-digit TOTP code (`/auth/login/2fa`). |
| 8 | **WebAuthn Device Biometrics Registration** | Any authenticated | Open `/profile?tab=security`, register a biometric passkey (Windows Hello / Touch ID / Face ID); verify credential appears in list and can be removed. |
| 9 | **3FA Verification for Sensitive Admin Actions** | `admin` (with 2FA + Biometrics) | Open `/admin/users`, change a user's role or click **Export CSV** -> complete 3FA modal (password + TOTP + biometric prompt) -> verify action succeeds with single-use `X-3FA-Token`. |
| 10 | **Admin User Directory, Status Toggle & Safe CSV Export** | `admin` | Open `/admin/users`, search/filter users, deactivate/reactivate another user (`PATCH /users/{id}/status`), verify self-deactivation/self-demotion is blocked (`422`), export CSV via 3FA. |
| 11 | **Course Catalog with Categories, Search & Filtering** | Any authenticated | Open `/courses`, filter by category chips (`basics`, `dactyl`, `everyday`, `glove`, `pedagogy`), progress chips, and search query; verify live filtering. |
| 12 | **Course Archiving & Unarchiving** | `instructor`, `admin` | Open `/studio`, archive a course -> verify it disappears from student catalog and appears under **Архив** tab in Studio -> restore it via **Восстановить**. |
| 13 | **Course Studio & S3 Media Uploader** | `instructor`, `admin` | Open `/studio`, create/edit course, add/reorder modules & lessons, attach video/images via S3 uploader or URL, preview student view. |
| 14 | **Video Lesson Player with Gesture Study Tools** | Any authenticated | Open `/learn/:courseId/:lessonId`, test **Mirror** mode, playback speed chips, loop toggle, image gallery lightbox, and mobile thumb-dock. |
| 15 | **DB-Backed Learning Progress (Idempotent)** | Any authenticated | Mark lessons complete/incomplete in `/learn/...`; reload page or sign in on another browser — verify progress rings and streak calendar persist in PostgreSQL (`lesson_progress`). |
| 16 | **Advanced #1: Multi-Stage Application Workflow** | `student` (submit/withdraw), `instructor`/`admin` (review) | Open `/practice?tab=applications`, submit application (`submitted`) -> staff moves `submitted -> under_review -> approved/rejected` with reviewer comment; verify invalid state jumps return `409`. |
| 17 | **Advanced #2: Concurrent Practice Slot Booking** | `student` (book/cancel), `instructor`/`admin` (manage slots) | Open `/practice`, create slot (`capacity=1`), book seat as user A, verify user B receives `409` (seat taken) via PostgreSQL `SELECT ... FOR UPDATE` row lock; cancel and re-book. |
| 18 | **Advanced #3: Bulk CSV Lesson Import with Row Errors** | `instructor`, `admin` | Open `/studio/courses/:id` -> **Импорт CSV** tab -> select target module -> upload CSV containing both valid and invalid rows -> verify valid lessons import and exact `row_number` error table is returned. |
| 19 | **Creative #1: Interactive Analytics Dashboard** | Any (`me`), `instructor`/`admin` (`platform`) | Open `/analytics`, switch time ranges (`7 / 30 / 90 / 365 days`), filter by category or click category bars, inspect interactive SVG bar chart tooltips, switch `me` vs `platform` scope (staff). |
| 20 | **Creative #2: Activity History Audit Trail & Undo** | `instructor`, `admin` | Edit or archive a course in `/studio` -> open **История (Undo)** tab (or `/analytics?tab=history`) -> inspect before/after field diff -> click **Откатить (Undo)** -> verify previous state is restored in DB. |
| 21 | **AI Assistant with Hybrid RAG & Cited Sources** | Guest / Authenticated | Open Qolqanat AI chat widget, ask about courses, 2FA/3FA, or practice slots -> verify explicit **ИИ-ответ (RAG)** badge, expandable cited sources, and real catalog data. |
| 22 | **AI In-App Navigation Actions & Gesture Sentence Builder** | Guest / Authenticated | Ask AI *"Как включить 3FA?"* or *"Где записаться на практику?"* -> click generated navigation buttons (e.g., `/profile?tab=security`, `/practice`) -> verify instant SPA navigation; test **Слова -> фраза** tab. |
| 23 | **AI Safety: PII Redaction, Honest Refusal & Outage Fallback** | Guest / Authenticated | Send a query containing email/phone/password -> verify **ПДн скрыты** badge; ask off-topic question (e.g., Mars weather / Bitcoin rate) -> verify honest refusal; disable Gemini key -> verify graceful RAG fallback. |
| 24 | **Responsive Layout, WCAG Accessibility & RU/KZ/EN i18n** | All users | Switch languages (`RU`/`KZ`/`EN`), toggle **High Contrast**, **Large Font**, **Reduced Motion** in header A11y menu; navigate tabs with `ArrowLeft`/`ArrowRight` and modals with `Tab`/`Esc`; test mobile (`360px`), tablet (`820px`), and desktop (`1280px`) viewports. |

---

## 8. Test Plan & Failure Scenarios (15 Scenarios)

| # | Scenario | Category | Steps / Input | Expected Result | Automated Verification |
|---|---|---|---|---|---|
| 1 | **Invalid or expired 2FA TOTP code** | Auth / 2FA Failure | Log in with 2FA-enabled user, submit wrong code `000000` (or reuse an already-used TOTP code) to `POST /auth/login/2fa` | Returns `401 Unauthorized`; no session cookies issued; replay code rejected | `auth-service/tests/test_step2_mfa_2fa_3fa.py` (**PASSED**) |
| 2 | **Unauthorized RBAC action** | Security / RBAC Failure | Authenticated `student` requests `GET /users`, `PATCH /users/{id}/role`, `POST /courses`, or `GET /activity` | Returns `403 Forbidden`; no data leaked or mutated | `test_step1_auth_rbac.py`, `test_auth.py`, `test_step5_creative_features.py` (**PASSED**) |
| 3 | **Failed 3FA verification** | Security / 3FA Failure | `admin` invokes `PATCH /users/{id}/role` or `GET /users/export` without `X-3FA-Token`, or submits wrong password / bad TOTP / reuses a consumed `X-3FA-Token` | Returns `403` (missing/reused/wrong-action token) or `401` (invalid password/TOTP); sensitive action blocked | `auth-service/tests/test_step2_mfa_2fa_3fa.py` (**PASSED**) |
| 4 | **Login brute-force rate limit** | Security / Abuse | Send 5 failed `POST /auth/login` requests for the same email/username, then a 6th attempt | 6th attempt returns `429 Too Many Requests` with `Retry-After` header | `auth-service/tests/test_step1_auth_rbac.py` (**PASSED**) |
| 5 | **Privilege escalation & refresh-token misuse** | Security / JWT | Send `{"role": "admin"}` to `PATCH /users/me`; use `refresh_token` as `access_token` on `GET /users/me` | `PATCH /users/me` returns `422` (`extra="forbid"`); refresh token returns `401` | `auth-service/tests/test_step1_auth_rbac.py` (**PASSED**) |
| 6 | **Self-demotion & self-deactivation guard** | Admin Safety | Admin attempts to change own role to `student` or set own `is_active = false` | Returns `422 Unprocessable Entity` | `auth-service/tests/test_step1_auth_rbac.py` (**PASSED**) |
| 7 | **AI service unavailable / invalid API key** | AI Failure | Stop Gemini connectivity or configure placeholder key -> send `POST /gemini/chat` and `POST /gemini/structure-sentence` | `/gemini/chat` gracefully falls back to verified local RAG knowledge base (`service_degraded: true`, `200`); `/gemini/structure-sentence` returns `503 Service Unavailable` with clear message | `ml-service/tests/test_ai_rag_and_safety.py` (**PASSED**) |
| 8 | **AI insufficient data (out-of-domain)** | AI Safety | Ask *"Какая завтра погода на Марсе и курс биткоина?"* | Returns honest refusal (`insufficient_data: true`, `sources: []`) without calling Gemini or hallucinating | `ml-service/tests/test_ai_rag_and_safety.py` (**PASSED**) |
| 9 | **AI PII redaction before external LLM call** | AI Privacy | Send message containing password, 2FA code, email, phone number, or JWT | PII sanitizer masks all sensitive tokens (`[REDACTED_*]`) before contacting Gemini and sets `pii_redacted: true` | `ml-service/tests/test_ai_rag_and_safety.py` (**PASSED**) |
| 10 | **Advanced #1 Failure: Invalid application transition / unauthorized review** | Multi-Stage App Failure | Attempt `submitted -> approved` skipping `under_review`, or withdraw an already `approved` application, or review as `student` | Invalid transition returns `409 Conflict`; student review returns `403 Forbidden` | `academy-service/tests/test_step4_advanced_features.py` (**PASSED**) |
| 11 | **Advanced #2 Failure: Concurrent booking race & double booking** | Concurrency Failure | Two users simultaneously `POST /slots/{id}/book` on a slot with `capacity = 1` (`asyncio.gather`); same user books twice | Exactly one succeeds (`201`) and one receives `409 Conflict` (no overbooking); duplicate user booking returns `409` | `academy-service/tests/test_step4_advanced_features.py` (**PASSED**) |
| 12 | **Advanced #3 Failure: Malformed rows in Bulk CSV import** | Bulk Import Failure | Upload CSV to `POST /lessons/import` containing valid rows alongside rows with empty title, invalid `is_interactive`, or bad URL | Valid rows import (`imported_count > 0`); invalid rows reported in `row_errors` with exact `row_number` and reason; non-CSV file returns `422` | `academy-service/tests/test_step4_advanced_features.py` (**PASSED**) |
| 13 | **Course archive visibility & idempotent progress** | Core LMS | Archive a published course; mark the same lesson complete twice | Archived course excluded from default student catalog; duplicate completion returns `200`/`201` without duplicate rows | `academy-service/tests/test_step3_progress_and_courses.py` (**PASSED**) |
| 14 | **Creative #1: Analytics scope & category filtering** | Analytics | Student requests `scope=platform` (forced to `me` or restricted); filter by `days=7` and `category=glove` | Returns accurate aggregated KPIs, daily completion series, and category breakdown matching DB records | `academy-service/tests/test_step5_creative_features.py` (**PASSED**) |
| 15 | **Creative #2: Activity History Undo & double-undo protection** | Audit / Undo | Update/archive a course -> call `POST /activity/{id}/undo` -> call `Undo` a second time | First Undo restores exact `before_data` snapshot and logs an `undo` record; second Undo returns `409 Conflict` | `academy-service/tests/test_step5_creative_features.py` (**PASSED**) |

---

## 9. Running Automated Tests

### `auth-service` (7 tests — Auth, RBAC, Rate-Limit, 2FA, 3FA WebAuthn)

```bash
pytest auth-service/tests -v
```

### `ml-service` (5 tests — PII Sanitizer, Hybrid RAG, Navigation, Refusal, Outage Fallback)

```bash
pytest ml-service/tests -v
```

### `academy-service` (62 integration tests against real PostgreSQL `academy_test`)

Requires PostgreSQL running (`docker compose up -d postgres`):

```bash
cd academy-service
pytest -v
```

### `frontend` (Vite Production Build Check)

```bash
npm --prefix frontend run build
```

---

## 10. Project Structure

```text
.
├── auth-service/          # Auth, JWT ES256, Redis rate-limit, RBAC, 2FA (TOTP), 3FA (WebAuthn), CSV export
│   ├── alembic/           # DB migrations (users + webauthn_credentials)
│   ├── src/               # auth/, mfa/, user/, core/, utils/
│   └── tests/             # Step 1 & Step 2 pytest suites
├── academy-service/       # LMS courses, categories, archive, progress, bookings, applications, analytics, Undo
│   ├── alembic/           # DB migrations
│   ├── src/               # courses/, modules/, lesssons/, progress/, applications/, bookings/, analytics/, activity/, storage/
│   └── tests/             # 62 PostgreSQL integration tests (core + Steps 3–5)
├── ml-service/            # Hybrid RAG AI assistant, navigation, PII sanitizer, Gemini integration
│   ├── src/               # gemini/, rag/, core/
│   └── tests/             # AI & RAG safety pytest suite
├── frontend/              # React 18 + Vite responsive SPA (WCAG A11y, RU/KZ/EN i18n)
│   └── src/               # pages/, components/, hooks/, i18n/, styles.css
├── docker-compose.yml     # Isolated stack (qolqanat-course, ports 3200/8200/8201/8202/5455/6399)
└── init-db.sql            # PostgreSQL multi-database bootstrap script
```
