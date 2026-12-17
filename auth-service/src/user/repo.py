from typing import Any, Optional
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import RepositoryError
from src.user.model import User, UserRole
from src.user.scheme import UserCreate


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
            await self._session.rollback()
            raise RepositoryError(f"Failed to create user: {e}") from e

    async def get_user_by_id(self, user_id: UUID | str) -> User | None:
        uid = UUID(user_id) if isinstance(user_id, str) else user_id
        return await self._session.get(User, uid)

    async def get_email(self, email: str) -> User | None:
        stmt = select(User).where(User.email == email)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_users(
        self,
        *,
        skip: int = 0,
        limit: int = 100,
        search: Optional[str] = None,
        role: Optional[UserRole] = None,
    ) -> list[User]:
        stmt = select(User).order_by(User.created_at.desc())
        if role is not None:
            stmt = stmt.where(User.role == role)
        if search:
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    User.username.ilike(pattern),
                    User.email.ilike(pattern),
                    User.first_name.ilike(pattern),
                    User.last_name.ilike(pattern),
                )
            )
        stmt = stmt.offset(skip).limit(limit)
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def update_fields(self, user_id: UUID, values: dict[str, Any]) -> User | None:
        if not values:
            return await self.get_user_by_id(user_id)
        stmt = (
            update(User)
            .where(User.id == user_id)
            .values(**values)
            .returning(User)
        )
        try:
            result = await self._session.execute(stmt)
            user = result.scalar_one_or_none()
            if user is None:
                await self._session.rollback()
                return None
            await self._session.commit()
            await self._session.refresh(user)
            return user
        except SQLAlchemyError as e:
            await self._session.rollback()
            raise RepositoryError(f"Failed to update user: {e}") from e

    async def update_verify(self, user_id: UUID, new_is_verify: bool) -> User:
        user = await self.update_fields(user_id, {"is_verified": new_is_verify})
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"User with id {user_id} not found",
            )
        return user