import jwt
from datetime import datetime, timedelta, timezone
from enum import StrEnum
from uuid import UUID
from typing import Any
from fastapi import Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from src.core.config import settings
from src.user.scheme import UserScheme
from src.user.model import User

class TokenType(StrEnum):
    ACCESS = "access"
    REFRESH = "refresh"

TOKEN_TYPE_CLAIM: str = "type"



def _get_private_key() -> str:
    return settings.auth_jwt.private_key_path.read_text()


def _get_public_key() -> str:
    return settings.auth_jwt.public_key_path.read_text()


def encode_jwt(
    payload: dict,
    private_key: str | None = None,
    algorithm: str = settings.auth_jwt.algorithm,
    expire_min: int = settings.auth_jwt.access_token_expire_mins,
    expire_timedelta: timedelta | None = None,
):
    to_encode = payload.copy()
    now = datetime.now(timezone.utc)

    if expire_timedelta:
        expire = now + expire_timedelta
    else:
        expire = now + timedelta(minutes=expire_min)

    to_encode.update({"exp": expire, "iat": now})
    key = private_key if private_key is not None else _get_private_key()

    return jwt.encode(to_encode, key, algorithm=algorithm)


def decode_jwt(
    token: str,
    public_key: str | None = None,
    algorithm: str = settings.auth_jwt.algorithm,
) -> dict[str, Any]:
    key = public_key if public_key is not None else _get_public_key()
    return jwt.decode(token, key, algorithms=[algorithm])


def create_access_token(
    user: User | str, extra_claims: dict[str, Any] | None = None
) -> str:
    payload: dict[str, Any] = {
        "sub": str(user.id),
        'role': str(user.role.value),
        TOKEN_TYPE_CLAIM: TokenType.ACCESS.value,
    }
    if extra_claims:
        payload.update(extra_claims)

    return encode_jwt(payload, expire_min=settings.auth_jwt.access_token_expire_mins)


def create_refresh_token(
    user: User | str, extra_claims: dict[str, Any] | None = None
) -> str:
    payload: dict[str, Any] = {
        "sub": str(user.id),
        TOKEN_TYPE_CLAIM: TokenType.REFRESH.value,
    }

    if extra_claims:
        payload.update(extra_claims)

    return encode_jwt(payload, expire_timedelta=timedelta(days=settings.auth_jwt.refresh_token_expire_days))


