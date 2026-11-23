import uuid
from typing import Optional
from uuid import UUID

from src.user.repo import UserRepo
from src.user.scheme import UserCreate, UserUpdate
from src.user.model import User


class UserService:
    def __init__(self, repo: UserRepo):
        self._repo = repo

    async def get_user_by_id(self, user_id: uuid) -> User:
        return await self._repo.get_user_by_id(user_id)

    async def get_user_by_username(self, username: str) -> User | None:
        return await self._repo.get_user_by_username(username)

    async def get_user_by_email(self, email: str) -> User:
        return await self._repo.get_email(email)

    async def create(self, user_create: UserCreate) -> User:
        return await self._repo.create(user_create)

    async def get_users(self) -> list[User]:
        return await self._repo.get_users() 

    async def update_user(self, update_data: UserUpdate) -> User:
        pass 

    async def update_verify(self ,user_id: UUID, new_is_verify: bool) -> User:
        return await self._repo.update_verify(user_id, new_is_verify)