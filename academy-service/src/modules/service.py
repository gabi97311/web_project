from typing import Optional, Sequence
from uuid import UUID

from src.core.exceptions import NotFoundError
from src.courses.service import CourseService
from src.modules.model import Module
from src.modules.repo import ModuleRepo
from src.modules.scheme import ModuleCreate, ModuleUpdate


class ModuleService:
    def __init__(self, repo: ModuleRepo, course_service: CourseService) -> None:
        self._repo = repo
        self._course_service = course_service

    async def create(self, create_data: ModuleCreate) -> Module:
        # raises NotFoundError if the course does not exist
        await self._course_service.get_by_id(create_data.course_id)
        return await self._repo.create(create_data)

    async def get_by_id(self, module_id: UUID) -> Module:
        module = await self._repo.get_by_id(module_id)
        if not module:
            raise NotFoundError("Module", module_id)
        return module

    async def get_detail(self, module_id: UUID) -> Module:
        module = await self._repo.get_detail(module_id)
        if not module:
            raise NotFoundError("Module", module_id)
        return module

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 20,
        course_id: Optional[UUID] = None,
    ) -> Sequence[Module]:
        return await self._repo.get_all(skip=skip, limit=limit, course_id=course_id)

    async def update(self, module_id: UUID, update_data: ModuleUpdate) -> Module:
        module = await self.get_by_id(module_id)
        return await self._repo.update(module, update_data)

    async def delete(self, module_id: UUID) -> None:
        module = await self.get_by_id(module_id)
        await self._repo.delete(module)
