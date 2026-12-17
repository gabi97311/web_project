from typing import Optional
from uuid import UUID

from src.core.exceptions import AlreadyExistsError, DomainValidationError, NotFoundError
from src.user.model import User, UserRole
from src.user.repo import UserRepo
from src.user.scheme import UserCreate, UserUpdate


class UserService:
    def __init__(self, repo: UserRepo):
        self._repo = repo

    async def get_user_by_id(self, user_id: UUID | str) -> User | None:
        return await self._repo.get_user_by_id(user_id)

    async def get_user_by_username(self, username: str) -> User | None:
        return await self._repo.get_user_by_username(username)

    async def get_user_by_email(self, email: str) -> User | None:
        return await self._repo.get_email(email)

    async def create(self, user_create: UserCreate) -> User:
        return await self._repo.create(user_create)

    async def get_users(
        self,
        *,
        skip: int = 0,
        limit: int = 100,
        search: Optional[str] = None,
        role: Optional[UserRole] = None,
    ) -> list[User]:
        return await self._repo.get_users(skip=skip, limit=limit, search=search, role=role)

    async def update_profile(self, current_user: User, update_data: UserUpdate) -> User:
        values = update_data.model_dump(exclude_unset=True)
        if not values:
            return current_user

        new_username = values.get("username")
        if new_username is not None and new_username != current_user.username:
            existing = await self._repo.get_user_by_username(new_username)
            if existing is not None and existing.id != current_user.id:
                raise AlreadyExistsError(f"Username '{new_username}' is already taken")

        updated = await self._repo.update_fields(current_user.id, values)
        if updated is None:
            raise NotFoundError("User", str(current_user.id))
        return updated

    async def update_user_role(
        self,
        target_user_id: UUID,
        new_role: UserRole,
        acting_admin: User,
    ) -> User:
        if target_user_id == acting_admin.id and new_role != UserRole.ADMIN:
            raise DomainValidationError("Administrator cannot revoke their own admin role")

        target = await self._repo.get_user_by_id(target_user_id)
        if target is None:
            raise NotFoundError("User", str(target_user_id))

        updated = await self._repo.update_fields(target_user_id, {"role": new_role})
        if updated is None:
            raise NotFoundError("User", str(target_user_id))
        return updated

    async def update_user_status(
        self,
        target_user_id: UUID,
        is_active: bool,
        acting_admin: User,
    ) -> User:
        if target_user_id == acting_admin.id and not is_active:
            raise DomainValidationError("Administrator cannot deactivate their own account")

        target = await self._repo.get_user_by_id(target_user_id)
        if target is None:
            raise NotFoundError("User", str(target_user_id))

        updated = await self._repo.update_fields(target_user_id, {"is_active": is_active})
        if updated is None:
            raise NotFoundError("User", str(target_user_id))
        return updated

    async def update_verify(self, user_id: UUID, new_is_verify: bool) -> User:
        return await self._repo.update_verify(user_id, new_is_verify)

    async def set_totp(self, user_id: UUID, *, secret: Optional[str], enabled: bool) -> User:
        updated = await self._repo.update_fields(
            user_id,
            {"totp_secret": secret, "totp_enabled": enabled},
        )
        if updated is None:
            raise NotFoundError("User", str(user_id))
        return updated