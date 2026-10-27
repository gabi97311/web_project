from typing import Optional, Sequence
from uuid import UUID

from src.core.exceptions import NotFoundError
from src.courses.model import Course
from src.courses.repo import CourseRepo
from src.courses.scheme import CourseCreate, CourseUpdate


class CourseService:
    def __init__(self, repo: CourseRepo) -> None:
        self._repo = repo

    async def create(self, create_data: CourseCreate) -> Course:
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
    ) -> Sequence[Course]:
        return await self._repo.get_all(
            skip=skip,
            limit=limit,
            is_published=is_published,
        )

    async def update(self, course_id: UUID, update_data: CourseUpdate) -> Course:
        course = await self.get_by_id(course_id)
        return await self._repo.update(course, update_data)

    async def delete(self, course_id: UUID) -> None:
        course = await self.get_by_id(course_id)
        await self._repo.delete(course)
