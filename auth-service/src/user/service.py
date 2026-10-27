import uuid

from src.user.repo import UserRepo
from src.user.scheme import UserCreate
from src.user.model import User


class UserService:
    def __init__(self, repo: UserRepo):
        self._repo = repo

    async def get_user_by_id(self, user_id: uuid) -> User:
        return await self._repo.get_user_by_id(user_id)

    async def get_user_by_username(self, username: str) -> User | None:
        return await self._repo.get_user_by_username(username)

    async def get_email(self, email: str) -> str | None:
        user = await self._repo.get_email(email)

        if user: 
            return user.email
        
        return None

    async def create(self, user_create: UserCreate) -> User:
        return await self._repo.create(user_create)

    async def get_users(self) -> list[User]:
        return await self._repo.get_users() 