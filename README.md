<div align="center">

# Qolqanat

**Assistive-technology platform for people with hearing, speech and vision impairments.**

*«Қолқанат» — Kazakh for "wing of support".*

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-async-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-EC2%20%7C%20S3-FF9900?logo=amazonaws&logoColor=white)

</div>

---

## Table of Contents

- [Overview](#overview)
- [System Architecture](#system-architecture)
- [Key Design Decisions](#key-design-decisions)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [API Overview](#api-overview)
- [Testing](#testing)
- [Deployment](#deployment)
- [Project Structure](#project-structure)
- [Roadmap](#roadmap)

---

## Overview

Qolqanat removes communication barriers in education and everyday life. The ecosystem consists of three parts:

| Component | Description |
|---|---|
| **Smart gloves** | A pair of ESP32-based gloves with flex sensors and IMUs captures hand gestures. The left glove streams data to the right one over ESP-NOW; the right glove forwards it to a smartphone over BLE, where gestures are converted to text and speech. |
| **Academy (LMS)** | A learning platform where students, deaf-education teachers and relatives study sign language and glove setup through video, notes and interactive gesture checks. |
| **AI layer** | A service built on Google Gemini that assembles recognised words into a coherent sentence in Kazakh, Russian or English, and provides a conversational assistant. |

The project targets special schools, rehabilitation centres and inclusion programmes (B2B / B2G).

> **Status:** active development. The glove integration and the gesture-recognition ML models are work in progress.

---

## System Architecture

The backend is a set of independent FastAPI services. Each service owns its data; there are no cross-database foreign keys, and services are linked only by the user identifier carried in the JWT.

```mermaid
flowchart LR
    Client["Web / Mobile client"]

    subgraph Backend
        Auth["auth-service :8000"]
        Academy["academy-service :8001"]
        ML["ml-service :8002"]
    end

    AuthDB[("PostgreSQL<br/>auth DB")]
    AcademyDB[("PostgreSQL<br/>academy DB")]
    Redis[("Redis<br/>verification codes")]
    Gemini["Google Gemini API"]

    Client --> Auth
    Client --> Academy
    Client --> ML
    Auth --> AuthDB
    Auth --> Redis
    Academy --> AcademyDB
    ML --> Gemini
```

| Service | Port | Responsibility |
|---|---|---|
| `auth-service` | 8000 | Registration, login, JWT issuing, email verification |
| `academy-service` | 8001 | LMS domain: courses, modules, lessons, learning progress |
| `ml-service` | 8002 | Gemini integration: sentence structuring and AI assistant |
| `frontend` | 3000 | Web client |

Every service follows the same layered structure with a strictly one-directional dependency flow:

```
router  ->  service  ->  repository  ->  model
(HTTP)      (business     (SQL access)    (ORM)
             logic)
```

---

## Key Design Decisions

**Stateless token verification.** `auth-service` signs tokens with an ES256 private key. `academy-service` holds only the public key and verifies tokens locally, so the LMS has no runtime dependency on the auth service and no extra network hop per request.

**Tokens in httpOnly cookies.** Access and refresh tokens are delivered as `httpOnly` cookies with configurable `Secure` and `SameSite=Lax` flags, which keeps them out of reach of client-side JavaScript.

**Role-based access control.** Roles (`student`, `instructor`, `admin`) are carried in the token and enforced through FastAPI dependencies. Content mutations are restricted to staff roles.

**Transactional repositories.** A shared base repository wraps commits and rolls back automatically on failure, so service-layer code never leaves a session in a dirty state.

**Redis for short-lived state.** Email verification codes are stored with a TTL and a resend cooldown, which keeps ephemeral data out of the relational database.

**Per-user progress model.** Learning progress is modelled with a composite primary key `(user_id, lesson_id)`, which makes completion endpoints naturally idempotent. Completion percentages are computed at read time instead of being stored, so they can never drift from the source data.

**Database per service.** Each service has its own PostgreSQL database and its own Alembic migration history. Migrations run automatically on container start.

---

## Tech Stack

| Area | Technologies |
|---|---|
| Language | Python 3.11+ |
| Web | FastAPI, Uvicorn, Pydantic v2, pydantic-settings |
| Data | PostgreSQL, SQLAlchemy 2.0 (async), asyncpg, Alembic, Redis |
| Security | JWT (ES256), PBKDF2-HMAC-SHA256 password hashing |
| AI | Google Gemini (`google-genai`) |
| Testing | pytest, pytest-asyncio, httpx |
| Infrastructure | Docker, Docker Compose, AWS EC2, AWS S3 |

---

## Getting Started

### Prerequisites

- Docker and Docker Compose
- A Google Gemini API key
- An ES256 key pair: the private key for `auth-service`, the public key at `academy-service/certs/public_key.pem`

### Run the stack

```bash
git clone <repository-url>
cd glove_translator

# create .env files for each service (see Configuration)

docker compose up --build
```

The `postgres` and `redis` containers must pass their health checks before the application services start. `auth-service` and `academy-service` apply their Alembic migrations automatically.

### Endpoints after startup

| URL | Description |
|---|---|
| http://localhost:8000/docs | auth-service Swagger UI |
| http://localhost:8001/docs | academy-service Swagger UI |
| http://localhost:8002/docs | ml-service Swagger UI |
| http://localhost:3000 | Web client |

### Local development without Docker

```bash
cd <service-directory>
python -m venv venv
venv\Scripts\activate          # Windows; use `source venv/bin/activate` on Linux/macOS
pip install -r requirements.txt
uvicorn src.main:app --reload --port <port>
```

---

## Configuration

Each service reads its settings from a local `.env` file, loaded through `pydantic-settings`. The files are git-ignored and must never be committed.

| File | Purpose |
|---|---|
| `auth-service/.env` | Database and Redis connection, JWT keys and token lifetimes, SMTP settings, cookie flags, CORS |
| `academy-service/.env` | Database connection, JWT public key settings, CORS |
| `ml-service/.env` | `GEMINI_API_KEY`, `GEMINI_MODEL`, CORS |

The authoritative list of variables is in `src/core/config.py` of each service.

> **Production note:** the credentials in `docker-compose.yml` are development defaults. Replace them and move secrets out of the repository before deploying.

---

## API Overview

Full, interactive documentation is available in each service's Swagger UI.

**auth-service**

| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | Register a user |
| POST | `/auth/login` | Authenticate and set token cookies |
| POST | `/auth/send-code` | Send an email verification code |
| POST | `/auth/verify-code` | Verify the code and activate the account |

**academy-service**

CRUD for courses, modules and lessons. Reads are available to authenticated users; writes require the `instructor` or `admin` role.

**ml-service**

| Method | Path | Description |
|---|---|---|
| POST | `/gemini/structure-sentence` | Build a coherent sentence from recognised words |
| POST | `/gemini/chat` | Converse with the project assistant |

Error responses use consistent HTTP semantics: `401` for missing or invalid tokens, `403` for insufficient role, `404` for missing resources and `422` for validation errors.

---

## Testing

`academy-service` ships with 54 integration tests that run against a real PostgreSQL instance rather than mocks.

```bash
cd academy-service
pip install -r requirements.txt
pytest
```

Coverage areas:

- CRUD for courses, modules and lessons
- `404` and `422` error paths
- Cascade deletion across the course -> module -> lesson hierarchy
- Role-based access control
- Invalid JWT handling: expired, forged, refresh token used as access token, missing `role` claim

---

## Deployment

The stack is containerised: every service has its own `Dockerfile`, and `docker-compose.yml` describes the full environment with health checks and startup ordering. The project is deployed to an AWS EC2 instance using Docker Compose.

---

## Project Structure

```
.
├── auth-service/        Authentication, users, email verification
├── academy-service/     LMS: courses, modules, lessons, progress
├── ml-service/          Gemini integration and AI assistant
├── frontend/            Web client
├── docker-compose.yml   Full environment definition
└── init-db.sql          Database bootstrap script
```

---

## Roadmap

- [ ] Glove integration: ESP32, ESP-NOW, BLE, smartphone, backend
- [ ] Gesture and word recognition models (scikit-learn, PyTorch) with ONNX export
- [ ] Real-time telemetry ingestion and validation
- [ ] AWS S3 storage for LMS media (gesture illustrations, course covers, lesson materials)
- [ ] Learning progress and activity endpoints
- [ ] "Ақылды көру" computer-vision module for visually impaired users
- [ ] API gateway as a single entry point for all services
- [ ] CI pipeline for tests and image builds

---

## License

Not specified yet. Add a `LICENSE` file before publishing.
