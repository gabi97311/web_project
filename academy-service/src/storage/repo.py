from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.repo import BaseRepo
from src.storage.model import Storage
from src.storage.scheme import FileKind, FileStatus, StorageCreate


class StorageRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def create(self, create_data: StorageCreate) -> Storage:
        storage = Storage(**create_data.model_dump())
        self._session.add(storage)
        await self._commit("create storage record")
        await self._session.refresh(storage)
        return storage

    async def get_by_id(self, file_id: UUID) -> Optional[Storage]:
        stmt = select(Storage).where(Storage.id == file_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_owner(
        self,
        owner_id: UUID,
        status: Optional[FileStatus] = None,
        kind: Optional[FileKind] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> Sequence[Storage]:
        stmt = select(Storage).where(Storage.owner_id == owner_id)
        if status is not None:
            stmt = stmt.where(Storage.status == status)
        if kind is not None:
            stmt = stmt.where(Storage.kind == kind)

        stmt = stmt.order_by(Storage.created_at.desc()).offset(skip).limit(limit)
        result = await self._session.execute(stmt)
        return result.scalars().all()

    async def mark_ready(
        self,
        storage: Storage,
        actual_size: Optional[int] = None,
    ) -> Storage:
        storage.status = FileStatus.READY
        if actual_size is not None:
            storage.size = actual_size

        await self._commit("mark storage file ready")
        await self._session.refresh(storage)
        return storage

    async def delete(self, storage: Storage) -> None:
        await self._session.delete(storage)
        await self._commit("delete storage record")
