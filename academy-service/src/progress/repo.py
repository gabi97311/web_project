from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.repo import BaseRepo
from src.courses.model import Course
from src.lesssons.model import Lesson
from src.modules.model import Module
from src.progress.model import LessonProgress


class ProgressRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def list_for_user(self, user_id: UUID) -> list[dict]:
        stmt = (
            select(
                LessonProgress.lesson_id,
                LessonProgress.completed_at,
                Course.id.label("course_id"),
                Course.category.label("course_category"),
            )
            .join(Lesson, Lesson.id == LessonProgress.lesson_id)
            .join(Module, Module.id == Lesson.module_id)
            .join(Course, Course.id == Module.course_id)
            .where(LessonProgress.user_id == user_id)
            .order_by(LessonProgress.completed_at.desc())
        )
        result = await self._session.execute(stmt)
        return [
            {
                "lesson_id": row.lesson_id,
                "course_id": row.course_id,
                "course_category": row.course_category,
                "completed_at": row.completed_at,
            }
            for row in result.all()
        ]

    async def mark_completed(self, user_id: UUID, lesson_id: UUID) -> LessonProgress:
        stmt = (
            pg_insert(LessonProgress)
            .values(user_id=user_id, lesson_id=lesson_id)
            .on_conflict_do_nothing(index_elements=["user_id", "lesson_id"])
        )
        await self._session.execute(stmt)
        await self._commit("mark lesson completed")

        row_stmt = select(LessonProgress).where(
            LessonProgress.user_id == user_id,
            LessonProgress.lesson_id == lesson_id,
        )
        result = await self._session.execute(row_stmt)
        return result.scalar_one()

    async def unmark_completed(self, user_id: UUID, lesson_id: UUID) -> None:
        stmt = delete(LessonProgress).where(
            LessonProgress.user_id == user_id,
            LessonProgress.lesson_id == lesson_id,
        )
        await self._session.execute(stmt)
        await self._commit("unmark lesson completed")

    async def get_course_lesson_ids(self, course_id: UUID) -> list[UUID]:
        stmt = (
            select(Lesson.id)
            .join(Module, Module.id == Lesson.module_id)
            .where(Module.course_id == course_id)
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def get_user_completed_in_lessons(self, user_id: UUID, lesson_ids: list[UUID]) -> list[UUID]:
        if not lesson_ids:
            return []
        stmt = select(LessonProgress.lesson_id).where(
            LessonProgress.user_id == user_id,
            LessonProgress.lesson_id.in_(lesson_ids),
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())
