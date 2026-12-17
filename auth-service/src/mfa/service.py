import base64
import io
import json
import re
import secrets
from typing import Any
from urllib.parse import urlparse
from uuid import UUID

import pyotp
import qrcode
import qrcode.image.svg
from fastapi import HTTPException, status
from webauthn import (
    base64url_to_bytes,
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import bytes_to_base64url
from webauthn.helpers.exceptions import InvalidAuthenticationResponse, InvalidRegistrationResponse
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    UserVerificationRequirement,
)

from src.core.config import settings
from src.core.exceptions import DomainValidationError, ForbiddenError, NotFoundError
from src.core.redis import redis_client as default_redis_client
from src.mfa.repo import WebAuthnCredentialRepo
from src.mfa.scheme import (
    MfaStatusResponse,
    SensitiveAction,
    ThreeFAVerifyRequest,
    ThreeFAVerifyResponse,
    TotpSetupResponse,
    WebAuthnCredentialResponse,
)
from src.user.model import User
from src.user.service import UserService
from src.utils.hash import hasher

TOTP_SETUP_TTL_SEC = 600
TOTP_REPLAY_TTL_SEC = 90
WEBAUTHN_CHALLENGE_TTL_SEC = 180
THREE_FA_GRANT_TTL_SEC = 120


def _clean_totp_code(raw: str) -> str:
    return re.sub(r"[\s\-]", "", raw or "")


def _make_qr_svg_data_url(uri: str) -> str:
    qr = qrcode.QRCode(version=1, box_size=8, border=2)
    qr.add_data(uri)
    qr.make(fit=True)
    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/svg+xml;base64,{encoded}"


def _resolve_rp_and_origins(origin_header: str | None) -> tuple[str, list[str]]:
    rp_id = settings.WEBAUTHN_RP_ID
    origins = list(settings.WEBAUTHN_ORIGINS)
    if origin_header:
        parsed = urlparse(origin_header)
        host = parsed.hostname or ""
        if parsed.scheme == "https" and (host == rp_id or host.endswith(f".{rp_id}")):
            if origin_header not in origins:
                origins.append(origin_header)
    return rp_id, origins


class MfaService:
    def __init__(
        self,
        user_service: UserService,
        webauthn_repo: WebAuthnCredentialRepo,
        redis_client=None,
    ):
        self._user_service = user_service
        self._webauthn_repo = webauthn_repo
        self._redis = redis_client if redis_client is not None else default_redis_client

    # ---------------- Status ----------------

    async def get_status(self, user: User) -> MfaStatusResponse:
        creds = await self._webauthn_repo.list_for_user(user.id)
        biometric_enabled = len(creds) > 0
        totp_enabled = bool(getattr(user, "totp_enabled", False) and getattr(user, "totp_secret", None))
        return MfaStatusResponse(
            totp_enabled=totp_enabled,
            biometric_enabled=biometric_enabled,
            three_fa_ready=totp_enabled and biometric_enabled,
            credentials=[WebAuthnCredentialResponse.model_validate(c) for c in creds],
        )

    # ---------------- TOTP (2FA) ----------------

    async def setup_totp(self, user: User) -> TotpSetupResponse:
        secret = pyotp.random_base32()
        await self._redis.set(f"totp_setup:{user.id}", secret, ex=TOTP_SETUP_TTL_SEC)
        otpauth_uri = pyotp.TOTP(secret).provisioning_uri(
            name=user.email,
            issuer_name=settings.TOTP_ISSUER,
        )
        return TotpSetupResponse(
            secret=secret,
            otpauth_uri=otpauth_uri,
            qr_svg_data_url=_make_qr_svg_data_url(otpauth_uri),
        )

    async def verify_totp_code(self, user_id: UUID, secret: str, raw_code: str) -> bool:
        code = _clean_totp_code(raw_code)
        if not code.isdigit() or len(code) != 6:
            return False

        replay_key = f"totp_used:{user_id}:{code}"
        if await self._redis.get(replay_key):
            return False

        if not pyotp.TOTP(secret).verify(code, valid_window=1):
            return False

        await self._redis.set(replay_key, "1", ex=TOTP_REPLAY_TTL_SEC)
        return True

    async def enable_totp(self, user: User, raw_code: str) -> User:
        pending_secret = await self._redis.get(f"totp_setup:{user.id}")
        if not pending_secret:
            raise DomainValidationError("2FA setup session expired. Generate a new QR code.")

        if not await self.verify_totp_code(user.id, pending_secret, raw_code):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or expired TOTP code.",
            )

        updated = await self._user_service.set_totp(user.id, secret=pending_secret, enabled=True)
        await self._redis.delete(f"totp_setup:{user.id}")
        return updated

    async def disable_totp(self, user: User, password: str, raw_code: str) -> User:
        if not user.totp_enabled or not user.totp_secret:
            raise DomainValidationError("2FA is not currently enabled.")
        if not user.hashed_password or not await hasher.verify(user.hashed_password, password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid password.",
            )
        if not await self.verify_totp_code(user.id, user.totp_secret, raw_code):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired TOTP code.",
            )
        return await self._user_service.set_totp(user.id, secret=None, enabled=False)

    # ---------------- WebAuthn (Biometric Factor) ----------------

    async def begin_webauthn_registration(self, user: User, origin_header: str | None = None) -> dict[str, Any]:
        rp_id, _ = _resolve_rp_and_origins(origin_header)
        existing = await self._webauthn_repo.list_for_user(user.id)
        exclude_credentials = [
            PublicKeyCredentialDescriptor(id=base64url_to_bytes(c.credential_id))
            for c in existing
        ]
        display_name = " ".join(filter(None, [user.first_name, user.last_name])) or user.username
        options = generate_registration_options(
            rp_id=rp_id,
            rp_name=settings.WEBAUTHN_RP_NAME,
            user_name=user.email,
            user_id=user.id.bytes,
            user_display_name=display_name,
            authenticator_selection=AuthenticatorSelectionCriteria(
                user_verification=UserVerificationRequirement.REQUIRED,
            ),
            exclude_credentials=exclude_credentials,
        )
        challenge_b64 = bytes_to_base64url(options.challenge)
        await self._redis.set(f"webauthn_reg:{user.id}", challenge_b64, ex=WEBAUTHN_CHALLENGE_TTL_SEC)
        return json.loads(options_to_json(options))

    async def complete_webauthn_registration(
        self,
        user: User,
        credential: dict[str, Any],
        device_name: str | None = None,
        origin_header: str | None = None,
    ) -> WebAuthnCredentialResponse:
        challenge_b64 = await self._redis.get(f"webauthn_reg:{user.id}")
        if not challenge_b64:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Biometric registration challenge expired. Please try again.",
            )

        rp_id, origins = _resolve_rp_and_origins(origin_header)
        try:
            verified = verify_registration_response(
                credential=credential,
                expected_challenge=base64url_to_bytes(challenge_b64),
                expected_rp_id=rp_id,
                expected_origin=origins,
                require_user_presence=True,
                require_user_verification=True,
            )
        except InvalidRegistrationResponse as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Biometric registration failed: {exc}",
            ) from exc

        await self._redis.delete(f"webauthn_reg:{user.id}")

        cred_id_b64 = bytes_to_base64url(verified.credential_id)
        transports_list = credential.get("response", {}).get("transports") or []
        transports_str = ",".join(str(t) for t in transports_list) if isinstance(transports_list, list) else None

        saved = await self._webauthn_repo.create(
            user_id=user.id,
            credential_id=cred_id_b64,
            public_key=verified.credential_public_key,
            sign_count=verified.sign_count,
            device_name=(device_name or "").strip() or "Biometric Passkey",
            transports=transports_str,
        )
        return WebAuthnCredentialResponse.model_validate(saved)

    async def delete_webauthn_credential(self, user: User, cred_pk: UUID) -> None:
        deleted = await self._webauthn_repo.delete_for_user(user.id, cred_pk)
        if not deleted:
            raise NotFoundError("WebAuthnCredential", str(cred_pk))

    # ---------------- 3FA (Knowledge + Possession + Biometrics) ----------------

    async def begin_three_fa_challenge(
        self,
        user: User,
        action: SensitiveAction,
        origin_header: str | None = None,
    ) -> dict[str, Any]:
        if not user.totp_enabled or not user.totp_secret:
            raise DomainValidationError(
                "3FA requires TOTP authenticator app to be enabled first (Profile -> Security)."
            )
        creds = await self._webauthn_repo.list_for_user(user.id)
        if not creds:
            raise DomainValidationError(
                "3FA requires a registered biometric device / passkey first (Profile -> Security)."
            )

        rp_id, _ = _resolve_rp_and_origins(origin_header)
        allow_credentials = [
            PublicKeyCredentialDescriptor(id=base64url_to_bytes(c.credential_id))
            for c in creds
        ]
        options = generate_authentication_options(
            rp_id=rp_id,
            allow_credentials=allow_credentials,
            user_verification=UserVerificationRequirement.REQUIRED,
        )
        payload = json.dumps(
            {
                "challenge": bytes_to_base64url(options.challenge),
                "action": action,
            }
        )
        await self._redis.set(f"three_fa_challenge:{user.id}", payload, ex=WEBAUTHN_CHALLENGE_TTL_SEC)
        return json.loads(options_to_json(options))

    async def verify_three_fa(
        self,
        user: User,
        payload: ThreeFAVerifyRequest,
        origin_header: str | None = None,
    ) -> ThreeFAVerifyResponse:
        # 1. Knowledge factor: password
        if not user.hashed_password or not await hasher.verify(user.hashed_password, payload.password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="3FA failed: invalid password (knowledge factor).",
            )

        # 2. Possession factor: TOTP code from authenticator app
        if not user.totp_enabled or not user.totp_secret:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="3FA failed: TOTP authenticator is not configured.",
            )
        if not await self.verify_totp_code(user.id, user.totp_secret, payload.totp_code):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="3FA failed: invalid or expired TOTP code (possession factor).",
            )

        # 3. Biometric factor: WebAuthn device verification (UV=required)
        raw_challenge = await self._redis.get(f"three_fa_challenge:{user.id}")
        if not raw_challenge:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="3FA failed: biometric challenge expired. Please retry.",
            )
        challenge_data = json.loads(raw_challenge)
        if challenge_data.get("action") != payload.action:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="3FA failed: biometric challenge action mismatch.",
            )

        cred_id = payload.webauthn_credential.get("id")
        if not isinstance(cred_id, str) or not cred_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="3FA failed: missing biometric credential.",
            )

        stored_cred = await self._webauthn_repo.get_by_credential_id(user.id, cred_id)
        if stored_cred is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="3FA failed: unknown biometric device.",
            )

        rp_id, origins = _resolve_rp_and_origins(origin_header)
        try:
            verified = verify_authentication_response(
                credential=payload.webauthn_credential,
                expected_challenge=base64url_to_bytes(challenge_data["challenge"]),
                expected_rp_id=rp_id,
                expected_origin=origins,
                credential_public_key=stored_cred.public_key,
                credential_current_sign_count=stored_cred.sign_count,
                require_user_verification=True,
            )
        except InvalidAuthenticationResponse as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"3FA failed: biometric verification rejected ({exc}).",
            ) from exc

        await self._redis.delete(f"three_fa_challenge:{user.id}")
        await self._webauthn_repo.update_usage(stored_cred.id, verified.new_sign_count)

        # All 3 factors verified -> issue single-use short-lived grant token
        grant_token = secrets.token_urlsafe(32)
        grant_payload = json.dumps({"user_id": str(user.id), "action": payload.action})
        await self._redis.set(f"three_fa_grant:{grant_token}", grant_payload, ex=THREE_FA_GRANT_TTL_SEC)

        return ThreeFAVerifyResponse(
            three_fa_token=grant_token,
            action=payload.action,
            expires_in=THREE_FA_GRANT_TTL_SEC,
        )

    async def consume_three_fa_token(
        self,
        token: str | None,
        user_id: UUID,
        expected_action: SensitiveAction,
    ) -> None:
        if not token:
            raise ForbiddenError("3FA confirmation is required for this sensitive action.")
        key = f"three_fa_grant:{token.strip()}"
        raw = await self._redis.get(key)
        if not raw:
            raise ForbiddenError("3FA confirmation token is invalid or expired.")
        data = json.loads(raw)
        if data.get("user_id") != str(user_id) or data.get("action") != expected_action:
            raise ForbiddenError("3FA confirmation token is not valid for this action.")
        await self._redis.delete(key)
