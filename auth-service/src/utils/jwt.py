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



def encode_jwt(
    payload: dict,
    private_key: str = settings.auth_jwt.private_key_path.read_text(),
    algorithm: str = settings.auth_jwt.algorithm,
    expire_min: int = settings.auth_jwt.access_token_expire_mins,
    expire_timedelta: datetime | None = None,
):
    to_encode = payload.copy()
    now = datetime.now(timezone.utc)

    if expire_timedelta:
        expire = now + expire_timedelta
    else:
        expire = now + timedelta(minutes=expire_min)

    to_encode.update({"exp": expire, "iat": now})

    return jwt.encode(to_encode, private_key, algorithm=algorithm)


def decode_jwt(
    token,
    public_key=settings.auth_jwt.public_key_path.read_text(),
    algorithm=settings.auth_jwt.algorithm,
):

    return jwt.decode(token, public_key, algorithms=[algorithm])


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


