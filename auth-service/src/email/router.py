from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.email.scheme import RequestCodeScheme, VerifyCodeScheme
from src.auth.service import AuthService
from src.utils.dependencies import ServiceDep

router = APIRouter(prefix="/auth", tags=["Auth"])

@router.post(
    "/send-code",
    status_code=status.HTTP_200_OK,
    summary="Запрос кода подтверждения на почту",
)
async def send_code(
    request_data: RequestCodeScheme,
    service: ServiceDep
):
    await service.email.send_verify_message(request_data)

    return {"message": "Код подтверждения отправлен на почту"}


@router.post(
    "/verify-code",
    status_code=status.HTTP_200_OK,
    summary="Проверка кода и активация аккаунта",
)
async def verify_code(
    verify_data: VerifyCodeScheme,
    service: ServiceDep
):
    await service.email.verify_email_code(verify_data)
    return {"message": "Почта успешно подтверждена"}
