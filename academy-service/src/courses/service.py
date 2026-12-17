from typing import Optional, Sequence
from uuid import UUID

from src.core.exceptions import NotFoundError
from src.courses.model import Course
from src.courses.repo import CourseRepo
from src.courses.scheme import CourseCategory, CourseCreate, CourseUpdate
from src.storage.scheme import FileKind
from src.storage.service import StorageService


class CourseService:
    def __init__(self, repo: CourseRepo, storage_service: StorageService) -> None:
        self._repo = repo
        self._storage_service = storage_service

    async def create(self, create_data: CourseCreate) -> Course:
        if create_data.cover_file_id is not None:
            await self._storage_service.get_ready_file(
                create_data.cover_file_id,
                expected_kind=FileKind.IMAGE,
            )
        return await self._repo.create(create_data)

    async def get_by_id(self, course_id: UUID) -> Course:
        course = await self._repo.get_by_id(course_id)
        if not course:
            raise NotFoundError("Course", course_id)
        return course

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 20,
        is_published: Optional[bool] = None,
        category: Optional[CourseCategory] = None,
        search: Optional[str] = None,
        include_archived: bool = False,
    ) -> Sequence[Course]:
        return await self._repo.get_all(
            skip=skip,
            limit=limit,
            is_published=is_published,
            category=category,
            search=search,
            include_archived=include_archived,
        )

    async def update(self, course_id: UUID, update_data: CourseUpdate) -> Course:
        course = await self.get_by_id(course_id)
        if "cover_file_id" in update_data.model_fields_set and update_data.cover_file_id is not None:
            await self._storage_service.get_ready_file(
                update_data.cover_file_id,
                expected_kind=FileKind.IMAGE,
            )
        return await self._repo.update(course, update_data)

    async def archive(self, course_id: UUID) -> Course:
        course = await self.get_by_id(course_id)
        return await self._repo.set_archived(course, True)

    async def unarchive(self, course_id: UUID) -> Course:
        course = await self.get_by_id(course_id)
        return await self._repo.set_archived(course, False)

    async def delete(self, course_id: UUID) -> None:
        course = await self.get_by_id(course_id)
        await self._repo.delete(course)
