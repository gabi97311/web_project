from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.core.repo import BaseRepo
from src.modules.model import Module
from src.modules.scheme import ModuleCreate, ModuleUpdate


class ModuleRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def _next_order_index(self, course_id: UUID) -> int:
        query = select(func.coalesce(func.max(Module.order_index), -1) + 1).where(
            Module.course_id == course_id
        )
        return (await self._session.execute(query)).scalar_one()

    async def create(self, create_data: ModuleCreate) -> Module:
        data = create_data.model_dump()
        if data["order_index"] is None:
            data["order_index"] = await self._next_order_index(data["course_id"])

        module = Module(**data)
        self._session.add(module)
        await self._commit("create module")
        await self._session.refresh(module)
        return module

    async def get_by_id(self, module_id: UUID) -> Optional[Module]:
        query = select(Module).where(Module.id == module_id)
        result = await self._session.execute(query)
        return result.scalar_one_or_none()

    async def get_detail(self, module_id: UUID) -> Optional[Module]:
        """Module with its lessons loaded (needed for ModuleDetailResponse)."""
        query = (
            select(Module)
            .where(Module.id == module_id)
            .options(selectinload(Module.lessons))
        )
        result = await self._session.execute(query)
        return result.scalar_one_or_none()

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 20,
        course_id: Optional[UUID] = None,
    ) -> Sequence[Module]:
        query = select(Module)
        if course_id is not None:
            query = query.where(Module.course_id == course_id)

        query = query.order_by(Module.course_id, Module.order_index).offset(skip).limit(limit)
        result = await self._session.execute(query)
        return result.scalars().all()

    async def update(self, module: Module, update_data: ModuleUpdate) -> Module:
        patch_dict = update_data.model_dump(exclude_unset=True)
        for field, value in patch_dict.items():
            setattr(module, field, value)

        await self._commit("update module")
        await self._session.refresh(module)
        return module

    async def delete(self, module: Module) -> None:
        await self._session.delete(module)
        await self._commit("delete module")
