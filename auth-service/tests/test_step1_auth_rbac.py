"""
Automated tests for Step 1 (auth-service):
- Logout clears auth cookies
- Refresh token rotates cookies and rejects access token
- Profile update (PATCH /users/me) persists allowed fields and forbids role/is_verified escalation
- Server-side RBAC: student is rejected (403) on GET /users, PATCH /users/{id}/role, PATCH /users/{id}/status
- Admin can list users, change role, deactivate user, and cannot demote/deactivate themselves
- Redis rate limiting blocks repeated failed login attempts with 429 + Retry-After
"""
from datetime import datetime, timezone
import os
import time
from typing import Any
from uuid import UUID, uuid4

# Set dummy env vars BEFORE importing src.* so Settings loads cleanly in CI/local tests.
os.environ.setdefault("AUTH_DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/auth_test")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("MAIL_USERNAME", "test@example.com")
os.environ.setdefault("MAIL_PASSWORD", "secret")
os.environ.setdefault("MAIL_FROM", "test@example.com")
os.environ.setdefault("MAIL_FROM_NAME", "Qolqanat Test")

import pytest
import pytest_asyncio
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from httpx import ASGITransport, AsyncClient

from src.auth.service import AuthService
from src.core.config import settings
from src.main import app
from src.mfa.model import WebAuthnCredential
from src.mfa.service import MfaService
from src.user.model import User, UserRole
from src.user.service import UserService
from src.utils import jwt as jwt_utils
from src.utils.dependencies import ServicesContainer
from src.utils.hash import hasher


class FakeRedis:
    """Minimal async Redis double supporting get/set/incr/expire/ttl/delete."""

    def __init__(self) -> None:
        self._store: dict[str, tuple[str, float | None]] = {}

    def _purge_expired(self, key: str) -> None:
        item = self._store.get(key)
        if item and item[1] is not None and item[1] <= time.monotonic():
            del self._store[key]

    async def get(self, key: str) -> str | None:
        self._purge_expired(key)
        item = self._store.get(key)
        return item[0] if item else None

    async def set(self, key: str, value: str, ex: int | None = None) -> bool:
        exp = time.monotonic() + ex if ex is not None else None
        self._store[key] = (str(value), exp)
        return True

    async def incr(self, key: str) -> int:
        self._purge_expired(key)
        item = self._store.get(key)
        val = int(item[0]) + 1 if item else 1
        exp = item[1] if item else None
        self._store[key] = (str(val), exp)
        return val

    async def expire(self, key: str, seconds: int) -> bool:
        item = self._store.get(key)
        if not item:
            return False
        self._store[key] = (item[0], time.monotonic() + seconds)
        return True

    async def ttl(self, key: str) -> int:
        self._purge_expired(key)
        item = self._store.get(key)
        if not item or item[1] is None:
            return -1
        return max(1, int(item[1] - time.monotonic()))

    async def delete(self, *keys: str) -> int:
        removed = 0
        for key in keys:
            if key in self._store:
                del self._store[key]
                removed += 1
        return removed


class InMemoryUserRepo:
    """In-memory repository matching UserRepo's interface for fast HTTP tests."""

    def __init__(self) -> None:
        self._users: dict[UUID, User] = {}

    def seed(self, user: User) -> User:
        self._users[user.id] = user
        return user

    async def get_user_by_id(self, user_id: UUID | str) -> User | None:
        uid = UUID(user_id) if isinstance(user_id, str) else user_id
        return self._users.get(uid)

    async def get_user_by_username(self, username: str) -> User | None:
        for u in self._users.values():
            if u.username == username:
                return u
        return None

    async def get_email(self, email: str) -> User | None:
        for u in self._users.values():
            if u.email == email:
                return u
        return None

    async def get_users(
        self,
        *,
        skip: int = 0,
        limit: int = 100,
        search: str | None = None,
        role: UserRole | None = None,
    ) -> list[User]:
        items = list(self._users.values())
        if role is not None:
            items = [u for u in items if u.role == role]
        if search:
            q = search.strip().lower()
            items = [
                u
                for u in items
                if q in (u.username or "").lower()
                or q in (u.email or "").lower()
                or q in (u.first_name or "").lower()
                or q in (u.last_name or "").lower()
            ]
        return items[skip : skip + limit]

    async def update_fields(self, user_id: UUID, values: dict[str, Any]) -> User | None:
        user = self._users.get(user_id)
        if not user:
            return None
        for k, v in values.items():
            setattr(user, k, v)
        user.updated_at = datetime.now(timezone.utc)
        return user


class InMemoryWebAuthnRepo:
    def __init__(self) -> None:
        self._creds: dict[UUID, WebAuthnCredential] = {}

    async def list_for_user(self, user_id: UUID) -> list[WebAuthnCredential]:
        return [c for c in self._creds.values() if c.user_id == user_id]

    async def get_by_credential_id(self, user_id: UUID, credential_id: str) -> WebAuthnCredential | None:
        for c in self._creds.values():
            if c.user_id == user_id and c.credential_id == credential_id:
                return c
        return None

    async def create(
        self,
        *,
        user_id: UUID,
        credential_id: str,
        public_key: bytes,
        sign_count: int,
        device_name: str,
        transports: str | None = None,
    ) -> WebAuthnCredential:
        cred = WebAuthnCredential(
            id=uuid4(),
            user_id=user_id,
            credential_id=credential_id,
            public_key=public_key,
            sign_count=sign_count,
            device_name=device_name,
            transports=transports,
            created_at=datetime.now(timezone.utc),
            last_used_at=None,
        )
        self._creds[cred.id] = cred
        return cred

    async def update_usage(self, cred_pk: UUID, new_sign_count: int) -> None:
        cred = self._creds.get(cred_pk)
        if cred:
            cred.sign_count = new_sign_count
            cred.last_used_at = datetime.now(timezone.utc)

    async def delete_for_user(self, user_id: UUID, cred_pk: UUID) -> bool:
        cred = self._creds.get(cred_pk)
        if cred and cred.user_id == user_id:
            del self._creds[cred_pk]
            return True
        return False


class FakeEmailService:
    async def send_verify_message(self, request_data):
        return {"message": "ok"}


class FakeServicesContainer:
    def __init__(self, repo: InMemoryUserRepo, redis_double: FakeRedis, webauthn_repo: InMemoryWebAuthnRepo | None = None):
        self.user = UserService(repo)
        self.email = FakeEmailService()
        self.webauthn_repo = webauthn_repo or InMemoryWebAuthnRepo()
        self.mfa = MfaService(self.user, self.webauthn_repo, redis_client=redis_double)
        self.auth_service = AuthService(
            self.user,
            self.email,
            redis_client=redis_double,
            mfa_service=self.mfa,
        )


@pytest.fixture(scope="session", autouse=True)
def ephemeral_es256_keys(tmp_path_factory):
    """Generate a temporary ES256 key pair for the test session."""
    private_key = ec.generate_private_key(ec.SECP256R1())
    key_dir = tmp_path_factory.mktemp("es256_keys")
    priv_path = key_dir / "private_key.pem"
    pub_path = key_dir / "public_key.pem"
    priv_path.write_bytes(
        private_key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    pub_path.write_bytes(
        private_key.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        )
    )
    orig_priv = settings.auth_jwt.private_key_path
    orig_pub = settings.auth_jwt.public_key_path
    settings.auth_jwt.private_key_path = priv_path
    settings.auth_jwt.public_key_path = pub_path
    yield
    settings.auth_jwt.private_key_path = orig_priv
    settings.auth_jwt.public_key_path = orig_pub


@pytest_asyncio.fixture
async def test_env():
    repo = InMemoryUserRepo()
    fake_redis = FakeRedis()
    container = FakeServicesContainer(repo, fake_redis)

    now = datetime.now(timezone.utc)
    pw_hash = await hasher.hash("StrongPass1!")
    student = repo.seed(
        User(
            id=uuid4(),
            username="student_one",
            email="student@example.com",
            hashed_password=pw_hash,
            first_name="Aruzhan",
            last_name="Sadyk",
            role=UserRole.STUDENT,
            is_active=True,
            is_verified=True,
            totp_enabled=False,
            created_at=now,
            updated_at=now,
        )
    )
    admin = repo.seed(
        User(
            id=uuid4(),
            username="admin_one",
            email="admin@example.com",
            hashed_password=pw_hash,
            first_name="Dias",
            last_name="Admin",
            role=UserRole.ADMIN,
            is_active=True,
            is_verified=True,
            totp_enabled=False,
            created_at=now,
            updated_at=now,
        )
    )

    app.dependency_overrides[ServicesContainer] = lambda: container
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield {
                "client": client,
                "repo": repo,
                "redis": fake_redis,
                "student": student,
                "admin": admin,
            }
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_login_logout_and_refresh_flow(test_env):
    client: AsyncClient = test_env["client"]

    # Login by email works and sets httpOnly cookies
    resp = await client.post("/auth/login", json={"username": "student@example.com", "password": "StrongPass1!"})
    assert resp.status_code == 200
    assert "access_token" in resp.cookies
    assert "refresh_token" in resp.cookies

    # /users/me succeeds with access cookie
    me = await client.get("/users/me")
    assert me.status_code == 200
    assert me.json()["username"] == "student_one"

    # Refresh issues fresh tokens
    ref = await client.post("/auth/refresh")
    assert ref.status_code == 200
    assert "access_token" in ref.cookies

    # Logout clears cookies so /users/me becomes 401
    out = await client.post("/auth/logout")
    assert out.status_code == 200
    me_after = await client.get("/users/me")
    assert me_after.status_code == 401


@pytest.mark.asyncio
async def test_refresh_token_cannot_be_used_as_access_token(test_env):
    client: AsyncClient = test_env["client"]
    student: User = test_env["student"]

    refresh_tok = jwt_utils.create_refresh_token(student)
    client.cookies.set("access_token", refresh_tok)
    resp = await client.get("/users/me")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_profile_edit_and_escalation_blocked(test_env):
    client: AsyncClient = test_env["client"]
    student: User = test_env["student"]
    client.cookies.set("access_token", jwt_utils.create_access_token(student))

    # Valid profile update
    res = await client.patch(
        "/users/me",
        json={"first_name": "Dana", "last_name": "K.", "avatar_url": "https://example.com/a.png"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["first_name"] == "Dana"
    assert body["avatar_url"] == "https://example.com/a.png"

    # Privilege escalation attempts are rejected with 422 (extra="forbid")
    esc_role = await client.patch("/users/me", json={"role": "admin"})
    assert esc_role.status_code == 422

    esc_verified = await client.patch("/users/me", json={"is_verified": True})
    assert esc_verified.status_code == 422


@pytest.mark.asyncio
async def test_rbac_blocks_student_and_allows_admin(test_env):
    client: AsyncClient = test_env["client"]
    student: User = test_env["student"]
    admin: User = test_env["admin"]

    # Student attempts admin actions -> 403 Forbidden
    client.cookies.set("access_token", jwt_utils.create_access_token(student))
    assert (await client.get("/users")).status_code == 403
    assert (await client.patch(f"/users/{student.id}/role", json={"role": "admin"})).status_code == 403
    assert (await client.patch(f"/users/{admin.id}/status", json={"is_active": False})).status_code == 403

    # Admin lists users -> 200 OK
    client.cookies.set("access_token", jwt_utils.create_access_token(admin))
    users_resp = await client.get("/users")
    assert users_resp.status_code == 200
    assert len(users_resp.json()) == 2

    # Role change without 3FA token is rejected with 403
    no_3fa = await client.patch(f"/users/{student.id}/role", json={"role": "instructor"})
    assert no_3fa.status_code == 403

    # With a valid server-issued 3FA grant token, role change succeeds -> 200 OK
    import json as _json
    await test_env["redis"].set(
        "three_fa_grant:tok-change-1",
        _json.dumps({"user_id": str(admin.id), "action": "change_role"}),
        ex=120,
    )
    role_resp = await client.patch(
        f"/users/{student.id}/role",
        json={"role": "instructor"},
        headers={"X-3FA-Token": "tok-change-1"},
    )
    assert role_resp.status_code == 200
    assert role_resp.json()["role"] == "instructor"

    # Admin cannot demote or deactivate themselves -> 422
    await test_env["redis"].set(
        "three_fa_grant:tok-change-self",
        _json.dumps({"user_id": str(admin.id), "action": "change_role"}),
        ex=120,
    )
    self_demote = await client.patch(
        f"/users/{admin.id}/role",
        json={"role": "student"},
        headers={"X-3FA-Token": "tok-change-self"},
    )
    assert self_demote.status_code == 422
    self_disable = await client.patch(f"/users/{admin.id}/status", json={"is_active": False})
    assert self_disable.status_code == 422


@pytest.mark.asyncio
async def test_failed_login_rate_limiting(test_env):
    client: AsyncClient = test_env["client"]

    for _ in range(settings.LOGIN_RATE_LIMIT_MAX_ATTEMPTS):
        r = await client.post("/auth/login", json={"username": "student_one", "password": "WrongPassword1!"})
        assert r.status_code == 401

    blocked = await client.post("/auth/login", json={"username": "student_one", "password": "StrongPass1!"})
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
