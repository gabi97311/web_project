from uuid import UUID

from fastapi import APIRouter, Request, status

from src.auth.scheme import MessageResponse
from src.mfa.scheme import (
    MfaStatusResponse,
    ThreeFAChallengeRequest,
    ThreeFAVerifyRequest,
    ThreeFAVerifyResponse,
    TotpCodeRequest,
    TotpDisableRequest,
    TotpSetupResponse,
    WebAuthnCredentialResponse,
    WebAuthnRegisterVerifyRequest,
)
from src.utils.dependencies import CurrentUserDep, ServiceDep

router = APIRouter(prefix="/auth", tags=["MFA (2FA & 3FA)"])


@router.get("/mfa/status", response_model=MfaStatusResponse, summary="Get 2FA and biometric 3FA status")
async def mfa_status(current_user: CurrentUserDep, service: ServiceDep):
    return await service.mfa.get_status(current_user)


@router.post("/2fa/setup", response_model=TotpSetupResponse, summary="Generate TOTP secret and QR code")
async def setup_2fa(current_user: CurrentUserDep, service: ServiceDep):
    return await service.mfa.setup_totp(current_user)


@router.post("/2fa/enable", response_model=MessageResponse, summary="Verify TOTP code and enable 2FA")
async def enable_2fa(
    payload: TotpCodeRequest,
    current_user: CurrentUserDep,
    service: ServiceDep,
):
    await service.mfa.enable_totp(current_user, payload.code)
    return {"message": "Two-factor authentication (TOTP) enabled."}


@router.post("/2fa/disable", response_model=MessageResponse, summary="Disable 2FA using password and TOTP")
async def disable_2fa(
    payload: TotpDisableRequest,
    current_user: CurrentUserDep,
    service: ServiceDep,
):
    await service.mfa.disable_totp(current_user, payload.password, payload.code)
    return {"message": "Two-factor authentication (TOTP) disabled."}


@router.post(
    "/webauthn/register/options",
    summary="Begin WebAuthn biometric passkey registration",
)
async def webauthn_register_options(
    request: Request,
    current_user: CurrentUserDep,
    service: ServiceDep,
):
    return await service.mfa.begin_webauthn_registration(
        current_user,
        origin_header=request.headers.get("origin"),
    )


@router.post(
    "/webauthn/register/verify",
    response_model=WebAuthnCredentialResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Verify WebAuthn biometric registration and save public key",
)
async def webauthn_register_verify(
    request: Request,
    payload: WebAuthnRegisterVerifyRequest,
    current_user: CurrentUserDep,
    service: ServiceDep,
):
    return await service.mfa.complete_webauthn_registration(
        current_user,
        credential=payload.credential,
        device_name=payload.device_name,
        origin_header=request.headers.get("origin"),
    )


@router.delete(
    "/webauthn/credentials/{credential_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a registered biometric passkey",
)
async def webauthn_delete_credential(
    credential_id: UUID,
    current_user: CurrentUserDep,
    service: ServiceDep,
):
    await service.mfa.delete_webauthn_credential(current_user, credential_id)


@router.post(
    "/3fa/challenge",
    summary="Begin 3FA biometric challenge for a sensitive action",
)
async def three_fa_challenge(
    request: Request,
    payload: ThreeFAChallengeRequest,
    current_user: CurrentUserDep,
    service: ServiceDep,
):
    return await service.mfa.begin_three_fa_challenge(
        current_user,
        action=payload.action,
        origin_header=request.headers.get("origin"),
    )


@router.post(
    "/3fa/verify",
    response_model=ThreeFAVerifyResponse,
    summary="Verify all three factors (password + TOTP + WebAuthn biometrics)",
)
async def three_fa_verify(
    request: Request,
    payload: ThreeFAVerifyRequest,
    current_user: CurrentUserDep,
    service: ServiceDep,
):
    return await service.mfa.verify_three_fa(
        current_user,
        payload=payload,
        origin_header=request.headers.get("origin"),
    )
