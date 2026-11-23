import uuid

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import SQLAlchemyError

from src.user.model import User
from src.user.scheme import UserCreate, UserUpdate

from src.core.exceptions import RepositoryError
from uuid import UUID
from sqlalchemy import update
from sqlalchemy.exc import SQLAlchemyError
from fastapi import HTTPException, status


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

    async def update_user_email(): ...

    async def update_user_password(): ...

    async def update_profile(): ...


    async def update_verify(self, user_id: UUID, new_is_verify: bool) -> User:
        stmt = (
            update(User)
            .where(User.id == user_id)
            .values(is_verified=new_is_verify)  # имя поля как в модели User
            .returning(User)
        )
        try:
            result = await self._session.execute(stmt)
            user = result.scalar_one_or_none()

            if user is None:
                await self._session.rollback()
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"User with id {user_id} not found",
                )

            await self._session.commit()
            return user
        except SQLAlchemyError as e:
            await self._session.rollback()
            raise RepositoryError(f"Failed to update user: {e}") from e