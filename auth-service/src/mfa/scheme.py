from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


SensitiveAction = Literal["change_role", "export_users"]


class WebAuthnCredentialResponse(BaseModel):
    id: UUID
    device_name: str
    created_at: datetime
    last_used_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class MfaStatusResponse(BaseModel):
    totp_enabled: bool
    biometric_enabled: bool
    three_fa_ready: bool
    credentials: list[WebAuthnCredentialResponse]


class TotpSetupResponse(BaseModel):
    secret: str
    otpauth_uri: str
    qr_svg_data_url: str


class TotpCodeRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=10, description="6-digit TOTP code")


class TotpDisableRequest(BaseModel):
    password: str = Field(..., min_length=1, max_length=128)
    code: str = Field(..., min_length=6, max_length=10)


class Login2FARequest(BaseModel):
    challenge_token: str = Field(..., min_length=16, max_length=256)
    code: str = Field(..., min_length=6, max_length=10)


class WebAuthnRegisterVerifyRequest(BaseModel):
    credential: dict[str, Any]
    device_name: Optional[str] = Field(default=None, max_length=120)


class ThreeFAChallengeRequest(BaseModel):
    action: SensitiveAction


class ThreeFAVerifyRequest(BaseModel):
    action: SensitiveAction
    password: str = Field(..., min_length=1, max_length=128)
    totp_code: str = Field(..., min_length=6, max_length=10)
    webauthn_credential: dict[str, Any]


class ThreeFAVerifyResponse(BaseModel):
    three_fa_token: str
    action: SensitiveAction
    expires_in: int
