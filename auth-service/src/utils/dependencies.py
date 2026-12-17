from typing import Annotated
from functools import cached_property
from uuid import UUID

import jwt as pyjwt
from fastapi import Cookie, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from src.core.base import AsyncSessionDep
from src.core.redis import redis_client

from src.user.model import User, UserRole
from src.user.repo import UserRepo
from src.user.service import UserService

from src.auth.service import AuthService

from src.email.service import EmailService
from src.mfa.repo import WebAuthnCredentialRepo
from src.mfa.service import MfaService

from src.utils import jwt


oauth2_scheme = OAuth2PasswordBearer(tokenUrl='/register/login')


class ServicesContainer:
    def __init__(self, session: AsyncSessionDep):
        self.session = session

    @cached_property
    def user(self) -> UserService:
        return UserService(UserRepo(self.session))

    @cached_property
    def email(self) -> EmailService:
        return EmailService(self.user)

    @cached_property
    def mfa(self) -> MfaService:
        return MfaService(
            user_service=self.user,
            webauthn_repo=WebAuthnCredentialRepo(self.session),
            redis_client=redis_client,
        )

    @cached_property
    def auth_service(self) -> AuthService:
        return AuthService(
            self.user,
            self.email,
            redis_client=redis_client,
            mfa_service=self.mfa,
        )


ServiceDep = Annotated[ServicesContainer, Depends(ServicesContainer)]


def get_current_token_payload(
    token: str | None = Cookie(default=None, alias="access_token"),
) -> dict:
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    try:
        payload = jwt.decode_jwt(token)
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
        )
    except pyjwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        )

    if payload.get(jwt.TOKEN_TYPE_CLAIM) != jwt.TokenType.ACCESS.value:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )

    return payload


async def get_current_auth_user(
    payload: dict = Depends(get_current_token_payload),
    services: ServicesContainer = Depends(ServicesContainer),
) -> User:
    raw_user_id: str | None = payload.get("sub")
    if not raw_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token is missing subject claim",
        )

    try:
        user_id = UUID(raw_user_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identifier in token",
        )

    user = await services.user.get_user_by_id(user_id)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated",
        )

    return user


CurrentUserDep = Annotated[User, Depends(get_current_auth_user)]


def require_roles(*allowed_roles: UserRole):
    """Server-side RBAC dependency checking the user's live role from the DB."""

    async def _check_role(current_user: User = Depends(get_current_auth_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this action",
            )
        return current_user

    return _check_role


AdminOnly = Depends(require_roles(UserRole.ADMIN))
StaffOnly = Depends(require_roles(UserRole.ADMIN, UserRole.INSTRUCTOR))
AdminUserDep = Annotated[User, AdminOnly]