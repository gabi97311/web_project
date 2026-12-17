from dataclasses import dataclass
import secrets
from uuid import UUID

import jwt as pyjwt
from fastapi import HTTPException, status

from src.auth.scheme import LoginScheme, RegisterScheme, TokenInfo
from src.core.config import settings
from src.core.exceptions import (
    AccountInactiveError,
    AlreadyExistsError,
    InvalidCredentialsException,
    RateLimitExceededError,
)
from src.core.redis import redis_client as default_redis_client
from src.email.scheme import RequestCodeScheme
from src.email.service import EmailService
from src.mfa.service import MfaService
from src.user.scheme import UserCreate
from src.user.service import UserService
from src.utils import jwt
from src.utils.hash import hasher

LOGIN_2FA_TTL_SEC = 300


@dataclass
class Login2FAChallenge:
    challenge_token: str


class AuthService:
    def __init__(
        self,
        user_service: UserService,
        email_service: EmailService,
        redis_client=None,
        mfa_service: MfaService | None = None,
    ):
        self._user_service = user_service
        self._email_serivce = email_service
        self._redis = redis_client if redis_client is not None else default_redis_client
        self._mfa_service = mfa_service

    async def _check_login_rate_limit(self, identifier: str, client_ip: str | None) -> None:
        max_attempts = settings.LOGIN_RATE_LIMIT_MAX_ATTEMPTS
        window_sec = settings.LOGIN_RATE_LIMIT_WINDOW_SEC
        keys = [f"login_fail:id:{identifier.strip().lower()}"]
        if client_ip:
            keys.append(f"login_fail:ip:{client_ip}")

        for key in keys:
            raw = await self._redis.get(key)
            if raw is not None and int(raw) >= max_attempts:
                ttl = await self._redis.ttl(key)
                retry_after = ttl if ttl and ttl > 0 else window_sec
                raise RateLimitExceededError(retry_after=retry_after)

    async def _record_login_failure(self, identifier: str, client_ip: str | None) -> None:
        window_sec = settings.LOGIN_RATE_LIMIT_WINDOW_SEC
        keys = [f"login_fail:id:{identifier.strip().lower()}"]
        if client_ip:
            keys.append(f"login_fail:ip:{client_ip}")

        for key in keys:
            count = await self._redis.incr(key)
            if count == 1:
                await self._redis.expire(key, window_sec)

    async def _clear_login_failures(self, identifier: str, client_ip: str | None) -> None:
        keys = [f"login_fail:id:{identifier.strip().lower()}"]
        if client_ip:
            keys.append(f"login_fail:ip:{client_ip}")
        await self._redis.delete(*keys)

    async def register(self, register_data: RegisterScheme):
        user = await self._user_service.get_user_by_username(register_data.username)
        email = await self._user_service.get_user_by_email(register_data.email)

        if user:
            raise AlreadyExistsError(register_data.username)

        if email:
            raise AlreadyExistsError(register_data.email)

        hashed_password = await hasher.hash(register_data.password)

        user_create = UserCreate(
            **register_data.model_dump(), hashed_password=hashed_password
        )

        user = await self._user_service.create(user_create)

        request_scheme = RequestCodeScheme(email=user.email)

        await self._email_serivce.send_verify_message(request_scheme)

        return user

    async def login(
        self, login_data: LoginScheme, client_ip: str | None = None
    ) -> TokenInfo | Login2FAChallenge:
        identifier = login_data.username.strip()
        await self._check_login_rate_limit(identifier, client_ip)

        user = await self._user_service.get_user_by_username(identifier)
        if user is None and "@" in identifier:
            user = await self._user_service.get_user_by_email(identifier)

        if user is None or not user.hashed_password:
            await self._record_login_failure(identifier, client_ip)
            raise InvalidCredentialsException()

        if not await hasher.verify(user.hashed_password, login_data.password):
            await self._record_login_failure(identifier, client_ip)
            raise InvalidCredentialsException()

        if not user.is_active:
            raise AccountInactiveError("Account is deactivated. Contact an administrator.")

        await self._clear_login_failures(identifier, client_ip)

        if getattr(user, "totp_enabled", False) and getattr(user, "totp_secret", None):
            challenge_token = secrets.token_urlsafe(32)
            await self._redis.set(f"login_2fa:{challenge_token}", str(user.id), ex=LOGIN_2FA_TTL_SEC)
            return Login2FAChallenge(challenge_token=challenge_token)

        access_token = jwt.create_access_token(user)
        refresh_token = jwt.create_refresh_token(user)

        return TokenInfo(access_token=access_token, refresh_token=refresh_token)

    async def verify_login_2fa(
        self,
        challenge_token: str,
        code: str,
        client_ip: str | None = None,
    ) -> TokenInfo:
        challenge_key = f"login_2fa:{challenge_token}"
        fail_key = f"login_2fa_fail:{challenge_token}"

        raw_user_id = await self._redis.get(challenge_key)
        if not raw_user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="2FA session expired. Please sign in again.",
            )

        attempts_raw = await self._redis.get(fail_key)
        if attempts_raw is not None and int(attempts_raw) >= settings.LOGIN_RATE_LIMIT_MAX_ATTEMPTS:
            await self._redis.delete(challenge_key, fail_key)
            raise RateLimitExceededError(
                retry_after=settings.LOGIN_RATE_LIMIT_WINDOW_SEC,
                detail="Too many invalid 2FA codes. Please sign in again.",
            )

        user = await self._user_service.get_user_by_id(UUID(raw_user_id))
        if user is None or not user.is_active:
            await self._redis.delete(challenge_key, fail_key)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account unavailable.",
            )

        if not user.totp_enabled or not user.totp_secret or self._mfa_service is None:
            await self._redis.delete(challenge_key, fail_key)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="2FA is not configured for this account.",
            )

        if not await self._mfa_service.verify_totp_code(user.id, user.totp_secret, code):
            count = await self._redis.incr(fail_key)
            if count == 1:
                await self._redis.expire(fail_key, LOGIN_2FA_TTL_SEC)
            if client_ip:
                ip_key = f"login_fail:ip:{client_ip}"
                ip_count = await self._redis.incr(ip_key)
                if ip_count == 1:
                    await self._redis.expire(ip_key, settings.LOGIN_RATE_LIMIT_WINDOW_SEC)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired 2FA code.",
            )

        await self._redis.delete(challenge_key, fail_key)
        return TokenInfo(
            access_token=jwt.create_access_token(user),
            refresh_token=jwt.create_refresh_token(user),
        )

    async def refresh(self, refresh_token: str | None) -> TokenInfo:
        if not refresh_token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token is missing",
            )
        try:
            payload = jwt.decode_jwt(refresh_token)
        except pyjwt.ExpiredSignatureError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token has expired",
            )
        except pyjwt.InvalidTokenError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token",
            )

        if payload.get(jwt.TOKEN_TYPE_CLAIM) != jwt.TokenType.REFRESH.value:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type",
            )

        raw_user_id = payload.get("sub")
        if not raw_user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token subject",
            )
        try:
            user_id = UUID(raw_user_id)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid user identifier in token",
            )

        user = await self._user_service.get_user_by_id(user_id)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found",
            )
        if not user.is_active:
            raise AccountInactiveError("Account is deactivated")

        return TokenInfo(
            access_token=jwt.create_access_token(user),
            refresh_token=jwt.create_refresh_token(user),
        )