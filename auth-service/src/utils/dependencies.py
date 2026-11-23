from typing import Annotated
from functools import cached_property

from fastapi import Cookie, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials, OAuth2PasswordBearer

from src.core.base import AsyncSessionDep

from src.user.repo import UserRepo
from src.user.service import UserService

from src.auth.service import AuthService

from src.email.service import EmailService

from src.utils import jwt



# http_bearer = HTTPBearer()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl='/register/login')

class ServicesContainer:
    def __init__(self, session: AsyncSessionDep):
        self.session = session

    @cached_property
    def user(self) -> UserService:
        return UserService(UserRepo(self.session))

    @cached_property
    def email(self) -> EmailService:
        return EmailService(self.user)
    
    @cached_property
    def auth_service(self) -> AuthService:
        return AuthService(self.user, self.email)


ServiceDep = Annotated[ServicesContainer, Depends(ServicesContainer)]

def get_current_token_payload(
    token: str | None = Cookie(default=None, alias="access_token"),
) -> dict:
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    return jwt.decode_jwt(token)

async def get_current_auth_user(payload: dict = Depends(get_current_token_payload), services: ServicesContainer = Depends(ServicesContainer), ):
    user_id: str | None = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="В токене отсутствует sub (user_id)",
        )

    user = await services.user.get_user_by_id(user_id)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Пользователь не найден",
        )

    return user