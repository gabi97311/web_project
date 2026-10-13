from fastapi import APIRouter, Depends, Response, HTTPException, status

from src.utils.dependencies import ServiceDep
from src.auth.scheme import RegisterScheme, LoginScheme, TokenInfo, MessageResponse
from src.user.scheme import UserResponse
from src.core.config import settings

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register", response_model=UserResponse)
async def register(service: ServiceDep, register_data: RegisterScheme):
    return await service.auth_service.register(register_data)


@router.post("/login", response_model=MessageResponse)
async def login(
    service: ServiceDep, response: Response, login_data: LoginScheme
):
    try:
        token_info = await service.auth_service.login(login_data)
        response.set_cookie(
        key="access_token",
        value=token_info.access_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.auth_jwt.access_token_expire_mins * 60,
        )

        response.set_cookie(
            key="refresh_token",
            value=token_info.refresh_token,
            httponly=True,
            secure=settings.COOKIE_SECURE,
            samesite="lax",
            max_age=settings.auth_jwt.refresh_token_expire_days * 24 * 3600,
            path="/register/refresh",
        )

        return {"message": "Successful, token has been saved in cookies"}
    except HTTPException as http_ex:
            raise http_ex
    except Exception as e: 
        print(f"Error during login: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )
