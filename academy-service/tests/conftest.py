"""
Fixtures for academy-service tests.

* Needs a PostgreSQL database whose name ends with "_test" (it is dropped/recreated
  and truncated by the tests). Set TEST_DATABASE_URL, e.g.
  postgresql+asyncpg://postgres:postgres@localhost:5432/academy_test
* JWT keys are generated on the fly, so certs/ and auth-service are NOT needed.
"""
import asyncio
import os

import pytest
import pytest_asyncio
from cryptography.hazmat.primitives import serialization
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

TEST_DB_URL = os.getenv(
    "TEST_DATABASE_URL",
    "postgresql+asyncpg://postgres:postgres@localhost:5432/academy_test",
)
if not TEST_DB_URL.split("?")[0].endswith("_test"):
    raise RuntimeError("TEST_DATABASE_URL must point to a database whose name ends with '_test'")

# must be set BEFORE importing anything from src (Settings reads it on import)
os.environ["ACADEMY_DATABASE_URL"] = TEST_DB_URL

from src.core import base  # noqa: E402
from src.core.config import settings  # noqa: E402
from src.main import app  # noqa: E402
from src.utils import jwt as jwt_utils  # noqa: E402
from tests.helpers import PRIVATE_KEY, make_token  # noqa: E402


# --------------------------------------------------------------- setup

@pytest.fixture(scope="session", autouse=True)
def jwt_public_key(tmp_path_factory):
    """Point the service at a freshly generated public key."""
    path = tmp_path_factory.mktemp("keys") / "public_key.pem"
    path.write_bytes(
        PRIVATE_KEY.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        )
    )
    settings.auth_jwt.public_key_path = path
    jwt_utils._public_key.cache_clear()
    yield
    jwt_utils._public_key.cache_clear()


@pytest.fixture(scope="session", autouse=True)
def schema():
    """Create tables once per test run (metadata, not alembic)."""

    async def _recreate():
        engine = create_async_engine(TEST_DB_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            await conn.run_sync(base.Base.metadata.drop_all)
            await conn.run_sync(base.Base.metadata.create_all)
        await engine.dispose()

    asyncio.run(_recreate())


@pytest_asyncio.fixture(autouse=True)
async def db_engine(schema):
    """Fresh engine for every test (own event loop) + clean tables afterwards."""
    engine = create_async_engine(TEST_DB_URL, poolclass=NullPool)
    base.AsyncSessionLocal.configure(bind=engine)
    yield engine
    async with engine.begin() as conn:
        await conn.execute(text("TRUNCATE courses, applications, practice_slots, activity_logs CASCADE"))
    await engine.dispose()


# ------------------------------------------------------------ clients

async def _client(token: str | None = None):
    cl = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
    if token:
        cl.cookies.set("access_token", token)
    return cl


@pytest_asyncio.fixture
async def client():
    """Anonymous client (no cookie)."""
    async with await _client() as cl:
        yield cl


@pytest_asyncio.fixture
async def admin():
    async with await _client(make_token("admin")) as cl:
        yield cl


@pytest_asyncio.fixture
async def instructor():
    async with await _client(make_token("instructor")) as cl:
        yield cl


@pytest_asyncio.fixture
async def student():
    async with await _client(make_token("student")) as cl:
        yield cl


@pytest.fixture
def client_with_token():
    """Factory: build a client with an arbitrary raw cookie value."""
    opened = []

    async def factory(token: str):
        cl = await _client(token)
        opened.append(cl)
        return cl

    yield factory
    # clients are in-memory only; nothing to close explicitly


# ---------------------------------------------------------- factories

@pytest_asyncio.fixture
async def course(admin):
    r = await admin.post("/courses", json={"title": "Жесты", "is_published": True})
    assert r.status_code == 201, r.text
    return r.json()


@pytest_asyncio.fixture
async def module(admin, course):
    r = await admin.post("/modules", json={"title": "Дактиль", "course_id": course["id"]})
    assert r.status_code == 201, r.text
    return r.json()


@pytest_asyncio.fixture
async def lesson(admin, module):
    r = await admin.post(
        "/lessons",
        json={"title": "Буква А", "module_id": module["id"], "target_gesture": "A", "is_interactive": True},
    )
    assert r.status_code == 201, r.text
    return r.json()
