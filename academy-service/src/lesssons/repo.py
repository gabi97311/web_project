from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.core.repo import BaseRepo
from src.lesssons.model import Lesson, LessonMedia
from src.lesssons.scheme import LessonCreate, LessonMediaCreate, LessonUpdate


class LessonRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def _next_order_index(self, module_id: UUID) -> int:
        query = select(func.coalesce(func.max(Lesson.order_index), -1) + 1).where(
            Lesson.module_id == module_id
        )
        return (await self._session.execute(query)).scalar_one()

    # ---------------------------------------------------------- lessons

    async def create(self, create_data: LessonCreate) -> Lesson:
        data = create_data.model_dump()
        if data["order_index"] is None:
            data["order_index"] = await self._next_order_index(data["module_id"])

        lesson = Lesson(**data)
        self._session.add(lesson)
        await self._commit("create lesson")
        await self._session.refresh(lesson)
        return lesson

    async def get_by_id(self, lesson_id: UUID) -> Optional[Lesson]:
        query = select(Lesson).where(Lesson.id == lesson_id)
        result = await self._session.execute(query)
        return result.scalar_one_or_none()

    async def get_detail(self, lesson_id: UUID) -> Optional[Lesson]:
        """Lesson with its media loaded (needed for LessonDetailResponse)."""
        query = (
            select(Lesson)
            .where(Lesson.id == lesson_id)
            .options(selectinload(Lesson.media))
        )
        result = await self._session.execute(query)
        return result.scalar_one_or_none()

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 20,
        module_id: Optional[UUID] = None,
    ) -> Sequence[Lesson]:
        query = select(Lesson)
        if module_id is not None:
            query = query.where(Lesson.module_id == module_id)

        query = query.order_by(Lesson.module_id, Lesson.order_index).offset(skip).limit(limit)
        result = await self._session.execute(query)
        return result.scalars().all()

    async def update(self, lesson: Lesson, update_data: LessonUpdate) -> Lesson:
        patch_dict = update_data.model_dump(exclude_unset=True)
        for field, value in patch_dict.items():
            setattr(lesson, field, value)

        await self._commit("update lesson")
        await self._session.refresh(lesson)
        return lesson

    async def delete(self, lesson: Lesson) -> None:
        await self._session.delete(lesson)
        await self._commit("delete lesson")

    # ------------------------------------------------------------ media

    async def add_media(self, lesson_id: UUID, create_data: LessonMediaCreate) -> LessonMedia:
        media = LessonMedia(lesson_id=lesson_id, **create_data.model_dump())
        self._session.add(media)
        await self._commit("add lesson media")
        await self._session.refresh(media)
        return media

    async def get_media(self, lesson_id: UUID, media_id: UUID) -> Optional[LessonMedia]:
        query = select(LessonMedia).where(
            LessonMedia.id == media_id,
            LessonMedia.lesson_id == lesson_id,
        )
        result = await self._session.execute(query)
        return result.scalar_one_or_none()

    async def delete_media(self, media: LessonMedia) -> None:
        await self._session.delete(media)
        await self._commit("delete lesson media")
