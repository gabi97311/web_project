from src.user.service import UserService
from src.user.scheme import UserCreate

from src.auth.scheme import RegisterScheme, TokenInfo, LoginScheme

from src.core.exceptions import AlreadyExistsError, InvalidCredentialsException

from src.utils.hash import hasher
from src.utils import jwt


class AuthService:
    def __init__(self, user_service: UserService):
        self._user_service = user_service

    async def register(self, register_data: RegisterScheme):
        user = await self._user_service.get_user_by_username(register_data.username)
        email = await self._user_service.get_email(register_data.email)
        
        if user:
            raise AlreadyExistsError(register_data.username)

        if email:
            raise AlreadyExistsError(register_data.email)

        hashed_password = await hasher.hash(register_data.password)

        user_create = UserCreate(
            **register_data.model_dump(), hashed_password=hashed_password
        )

        return await self._user_service.create(user_create)

    async def login(self, login_data: LoginScheme) -> TokenInfo:
        user = await self._user_service.get_user_by_username(login_data.username)

        if user is None:
            raise InvalidCredentialsException()

        if not await hasher.verify(user.hashed_password, login_data.password):
            raise InvalidCredentialsException()
        
        access_token = jwt.create_access_token(user.id)
        refresh_token = jwt.create_refresh_token(user.id)

        return TokenInfo(access_token=access_token, refresh_token=refresh_token)