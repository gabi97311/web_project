import jwt
from enum import StrEnum
from functools import lru_cache

from src.core.config import settings


class TokenType(StrEnum):
    ACCESS = "access"
    REFRESH = "refresh"


TOKEN_TYPE_CLAIM: str = "type"

# Re-exported so callers can catch every JWT failure (bad signature, expired, malformed)
InvalidTokenError = jwt.InvalidTokenError


@lru_cache(maxsize=1)
def _public_key() -> str:
    return settings.auth_jwt.public_key_path.read_text()


def decode_jwt(token: str) -> dict:
    return jwt.decode(
        token,
        _public_key(),
        algorithms=[settings.auth_jwt.algorithm],
    )
