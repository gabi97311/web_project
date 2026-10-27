import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import SQLAlchemyError

from src.user.model import User
from src.user.scheme import UserCreate

from src.core.exceptions import RepositoryError

class UserRepo:
    def __init__(self, session: AsyncSession):
        self._session = session

    async def get_user_by_username(self, username: str) -> User | None:
        stmt = select(User).where(User.username == username)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def create(self, user_create: UserCreate) -> User: 
        user = User(**user_create.model_dump())
        self._session.add(user)
        try:
            await self._session.commit()
            await self._session.refresh(user)
            return user
        except SQLAlchemyError as e:
            raise RepositoryError((f"Failed to create word: {e}")) from e

    async def get_user_by_id(self, user_id: uuid) -> User:
        return await self._session.get(User, user_id)

    async def get_email(self, email: str) -> User: 
        stmt = select(User).where(User.email == email)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_users(self):
        stmt = select(User)
        users = await self._session.execute(stmt) 
        return users.scalars()