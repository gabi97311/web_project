from uuid import UUID
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from src.progress.model import LessonProgress


class ProgressRepo:
    def __init__(self, session: AsyncSession):
        self._session = session

    async def create(self, lesson_id: UUID, user_id: UUID) -> LessonProgress:
        lesson_progress = LessonProgress(
            lesson_id=lesson_id,
            user_id=user_id,
        )
        self._session.add(lesson_progress)
        await self._session.commit()
        await self._session.refresh(lesson_progress)
        return lesson_progress

    async def delete(self, lesson_id: UUID, user_id: UUID):
        stmt = delete(LessonProgress).where(
            LessonProgress.user_id == user_id, LessonProgress.lesson_id == lesson_id
        )
        await self._session.commit(stmt)

    async def get_user_progresses(
        self, lesson_id: UUID, user_id: UUID
    ) -> list[LessonProgress]:
        stmt = select(LessonProgress).where(
            LessonProgress.lesson_id == lesson_id, LessonProgress.user_id == user_id
        )
        result = await self._session.execute(stmt)
        return result.scalars()

    async def get_user_progress(): ... 