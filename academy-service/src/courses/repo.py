from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.repo import BaseRepo
from src.courses.model import Course
from src.courses.scheme import CourseCreate, CourseUpdate


class CourseRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def create(self, create_data: CourseCreate) -> Course:
        course = Course(**create_data.model_dump())
        self._session.add(course)
        await self._commit("create course")
        await self._session.refresh(course)
        return course

    async def get_by_id(self, course_id: UUID) -> Optional[Course]:
        query = select(Course).where(Course.id == course_id)
        result = await self._session.execute(query)
        return result.scalar_one_or_none()

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 20,
        is_published: Optional[bool] = None,
    ) -> Sequence[Course]:
        query = select(Course)
        if is_published is not None:
            query = query.where(Course.is_published == is_published)

        query = query.order_by(Course.created_at.desc()).offset(skip).limit(limit)
        result = await self._session.execute(query)
        return result.scalars().all()

    async def update(self, course: Course, update_data: CourseUpdate) -> Course:
        patch_dict = update_data.model_dump(exclude_unset=True)
        for field, value in patch_dict.items():
            setattr(course, field, value)

        await self._commit("update course")
        await self._session.refresh(course)
        return course

    async def delete(self, course: Course) -> None:
        await self._session.delete(course)
        await self._commit("delete course")
