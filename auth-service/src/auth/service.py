from src.user.service import UserService
from src.auth.scheme import RegisterScheme, TokenInfo

from src.core.exceptions import AlreadyExistsError

class AuthService:
    def __init__(self, user_service: UserService):
        self._user_service = user_service

    async def register(self, register_data: RegisterScheme):
        user = await self._user_service(register_data.username)

        if user: 
            raise AlreadyExistsError(register_data.username)

        