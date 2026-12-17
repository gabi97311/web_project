from fastapi import APIRouter, Cookie, Request, Response, status

from src.auth.scheme import LoginResponse, LoginScheme, MessageResponse, RegisterScheme, TokenInfo
from src.auth.service import Login2FAChallenge
from src.core.config import settings
from src.mfa.scheme import Login2FARequest
from src.user.scheme import UserResponse
from src.utils.dependencies import ServiceDep

router = APIRouter(prefix="/auth", tags=["Auth"])


def _extract_client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return None


def _set_auth_cookies(response: Response, token_info: TokenInfo) -> None:
    response.set_cookie(
        key="access_token",
        value=token_info.access_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        path="/",
        max_age=settings.auth_jwt.access_token_expire_mins * 60,
    )
    response.set_cookie(
        key="refresh_token",
        value=token_info.refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        path="/",
        max_age=settings.auth_jwt.refresh_token_expire_days * 24 * 3600,
    )


def _clear_auth_cookies(response: Response) -> None:
    for cookie_name in ("access_token", "refresh_token"):
        response.delete_cookie(
            key=cookie_name,
            httponly=True,
            secure=settings.COOKIE_SECURE,
            samesite="lax",
            path="/",
        )


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(service: ServiceDep, register_data: RegisterScheme):
    return await service.auth_service.register(register_data)


@router.post("/login", response_model=LoginResponse)
async def login(
    request: Request,
    service: ServiceDep,
    response: Response,
    login_data: LoginScheme,
):
    client_ip = _extract_client_ip(request)
    result = await service.auth_service.login(login_data, client_ip=client_ip)
    if isinstance(result, Login2FAChallenge):
        return LoginResponse(
            message="2FA verification required",
            requires_2fa=True,
            challenge_token=result.challenge_token,
        )
    _set_auth_cookies(response, result)
    return LoginResponse(
        message="Successful, token has been saved in cookies",
        requires_2fa=False,
    )


@router.post("/login/2fa", response_model=LoginResponse)
async def login_2fa(
    request: Request,
    service: ServiceDep,
    response: Response,
    payload: Login2FARequest,
):
    client_ip = _extract_client_ip(request)
    token_info = await service.auth_service.verify_login_2fa(
        challenge_token=payload.challenge_token,
        code=payload.code,
        client_ip=client_ip,
    )
    _set_auth_cookies(response, token_info)
    return LoginResponse(
        message="2FA login successful, token has been saved in cookies",
        requires_2fa=False,
    )


@router.post("/refresh", response_model=MessageResponse)
async def refresh(
    service: ServiceDep,
    response: Response,
    refresh_token: str | None = Cookie(default=None, alias="refresh_token"),
):
    token_info = await service.auth_service.refresh(refresh_token)
    _set_auth_cookies(response, token_info)
    return {"message": "Token refreshed successfully"}


@router.post("/logout", response_model=MessageResponse)
async def logout(response: Response):
    _clear_auth_cookies(response)
    return {"message": "Logged out successfully"}

