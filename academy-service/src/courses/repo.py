from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.repo import BaseRepo
from src.courses.model import Course
from src.courses.scheme import CourseCategory, CourseCreate, CourseUpdate


class CourseRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def create(self, create_data: CourseCreate) -> Course:
        data = create_data.model_dump()
        if isinstance(data.get("category"), CourseCategory):
            data["category"] = data["category"].value
        course = Course(**data)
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
        category: Optional[CourseCategory] = None,
        search: Optional[str] = None,
        include_archived: bool = False,
    ) -> Sequence[Course]:
        query = select(Course)
        if not include_archived:
            query = query.where(Course.is_archived.is_(False))
        if is_published is not None:
            query = query.where(Course.is_published == is_published)
        if category is not None:
            query = query.where(Course.category == category.value)
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            query = query.where(
                or_(
                    Course.title.ilike(pattern),
                    Course.description.ilike(pattern),
                )
            )

        query = query.order_by(Course.created_at.desc()).offset(skip).limit(limit)
        result = await self._session.execute(query)
        return result.scalars().all()

    async def update(self, course: Course, update_data: CourseUpdate) -> Course:
        patch_dict = update_data.model_dump(exclude_unset=True)
        if isinstance(patch_dict.get("category"), CourseCategory):
            patch_dict["category"] = patch_dict["category"].value
        if patch_dict.get("is_archived") is True:
            patch_dict["is_published"] = False
        for field, value in patch_dict.items():
            setattr(course, field, value)

        await self._commit("update course")
        await self._session.refresh(course)
        return course

    async def set_archived(self, course: Course, archived: bool) -> Course:
        course.is_archived = archived
        if archived:
            course.is_published = False
        await self._commit("archive course" if archived else "unarchive course")
        await self._session.refresh(course)
        return course

    async def delete(self, course: Course) -> None:
        await self._session.delete(course)
        await self._commit("delete course")
