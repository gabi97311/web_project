from typing import Annotated
from functools import cached_property

from fastapi import Depends

from src.core.base import AsyncSessionDep

from src.user.repo import UserRepo
from src.user.service import UserService

from src.auth.service import AuthService

class ServicesContainer:
    def __init__(self, session: AsyncSessionDep):
        self.session = session

    @cached_property
    def user(self) -> UserService:
        return UserService(UserRepo(self.session))

    @cached_property
    def auth_service(self) -> AuthService:
        return AuthService(self.user)