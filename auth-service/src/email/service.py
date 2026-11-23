from fastapi import BackgroundTasks, HTTPException, status
from fastapi_mail import MessageSchema, MessageType

from src.core.redis import redis_client
from src.core.exceptions import NotFoundError

from src.user.service import UserService

from src.email.client import fast_mail
from src.email.scheme import RequestCodeScheme, VerifyCodeScheme

from src.utils.generate_code import generate_code

from pathlib import Path


TEMPLATES_DIR = Path(__file__).resolve().parent / "templates"
VERIFICATION_DIR = TEMPLATES_DIR / "verification.html"
background_tasks = BackgroundTasks()

class EmailService: 

    def __init__(self, user_service: UserService):
        self._user_service = user_service

    async def send_verify_message(self, request_data: RequestCodeScheme):
        code = await self.generate_and_store_code(request_data)

        raw_html = VERIFICATION_DIR.read_text(encoding='utf-8')
        html_body = raw_html.replace("{{ code }}", str(code))

        message = MessageSchema(
               subject="Код подтверждения — Qolqanat",
               recipients=[request_data.email],
               body=html_body,
               subtype=MessageType.html,
           )
        
        await fast_mail.send_message(message)
        
        return {"message": "Код успешно отправлен на почту"}

    async def generate_and_store_code(self, request_data: RequestCodeScheme):
        user = await self._user_service.get_user_by_email(request_data.email)

        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f'User with this email not found')

        if user.is_verified:
           raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='The email has already been verified.')

        cooldown_key = f"cooldown:{request_data.email}"
        if await redis_client.get(cooldown_key):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Повторный код можно запросить только через 1 минуту",
            )

        code = generate_code()

        await redis_client.set(f"verify:{request_data.email}", code, ex=600)
        await redis_client.set(cooldown_key, "active", ex=60)
        return code

    async def verify_email_code(self, verify_data:VerifyCodeScheme):
        verify_key = f"verify:{verify_data.email}"
        attempts_key = f"attempts:{verify_data.email}"

        attempts = await redis_client.incr(attempts_key)
        if attempts == 1:
            await redis_client.expire(attempts_key, 600)

        if attempts > 5:
            await redis_client.delete(verify_key)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Превышен лимит попыток ввода. Запросите код заново.",
            )

        saved_code = await redis_client.get(verify_key)
        if not saved_code or saved_code != verify_data.code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Неверный или истекший проверочный код",
            )

        user = await self._user_service.get_user_by_email(verify_data.email)

        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Пользователь не найден",
            )

        await self._user_service.update_verify(user.id, new_is_verify=True)

