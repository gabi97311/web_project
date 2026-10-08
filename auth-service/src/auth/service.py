from src.user.service import UserService
from src.user.scheme import UserCreate

from src.auth.scheme import RegisterScheme, TokenInfo, LoginScheme

from src.core.exceptions import AlreadyExistsError

from src.utils.hash import hasher


class AuthService:
    def __init__(self, user_service: UserService):
        self._user_service = user_service

    async def register(self, register_data: RegisterScheme):
        user = await self._user_service(register_data.username)

        if user:
            raise AlreadyExistsError(register_data.username)

        hashed_password = hasher.hash(register_data.password)

        user_create = UserCreate(
            **register_data.model_dump(), hashed_password=hashed_password
        )

        return await self._user_service.create(user_create)

    async def login(self, login_data: LoginScheme):
        user = await self._user_service.get_user_by_username(login_data.username)

        if hasher.verify(user.hashed_password, login_data.password):
            pass
