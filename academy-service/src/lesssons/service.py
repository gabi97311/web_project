from typing import Optional, Sequence
from uuid import UUID

from src.core.exceptions import NotFoundError
from src.lesssons.model import Lesson, LessonMedia
from src.lesssons.repo import LessonRepo
from src.lesssons.scheme import LessonCreate, LessonMediaCreate, LessonUpdate
from src.modules.service import ModuleService
from src.storage.scheme import FileKind
from src.storage.service import StorageService


class LessonService:
    def __init__(
        self,
        repo: LessonRepo,
        module_service: ModuleService,
        storage_service: StorageService,
    ) -> None:
        self._repo = repo
        self._module_service = module_service
        self._storage_service = storage_service

    async def create(self, create_data: LessonCreate) -> Lesson:
        # raises NotFoundError if the module does not exist
        await self._module_service.get_by_id(create_data.module_id)
        if create_data.video_file_id is not None:
            await self._storage_service.get_ready_file(
                create_data.video_file_id,
                expected_kind=FileKind.VIDEO,
            )
        return await self._repo.create(create_data)

    async def get_by_id(self, lesson_id: UUID) -> Lesson:
        lesson = await self._repo.get_by_id(lesson_id)
        if not lesson:
            raise NotFoundError("Lesson", lesson_id)
        return lesson

    async def get_detail(self, lesson_id: UUID) -> Lesson:
        lesson = await self._repo.get_detail(lesson_id)
        if not lesson:
            raise NotFoundError("Lesson", lesson_id)
        return lesson

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 20,
        module_id: Optional[UUID] = None,
    ) -> Sequence[Lesson]:
        return await self._repo.get_all(skip=skip, limit=limit, module_id=module_id)

    async def update(self, lesson_id: UUID, update_data: LessonUpdate) -> Lesson:
        lesson = await self.get_by_id(lesson_id)
        if "video_file_id" in update_data.model_fields_set and update_data.video_file_id is not None:
            await self._storage_service.get_ready_file(
                update_data.video_file_id,
                expected_kind=FileKind.VIDEO,
            )
        return await self._repo.update(lesson, update_data)

    async def delete(self, lesson_id: UUID) -> None:
        lesson = await self.get_by_id(lesson_id)
        await self._repo.delete(lesson)

    async def add_media(self, lesson_id: UUID, create_data: LessonMediaCreate) -> LessonMedia:
        await self.get_by_id(lesson_id)
        if create_data.file_id is not None:
            expected_kind: Optional[FileKind] = None
            if create_data.media_type == FileKind.IMAGE.value:
                expected_kind = FileKind.IMAGE
            elif create_data.media_type == FileKind.VIDEO.value:
                expected_kind = FileKind.VIDEO
            await self._storage_service.get_ready_file(
                create_data.file_id,
                expected_kind=expected_kind,
            )
        return await self._repo.add_media(lesson_id, create_data)

    async def delete_media(self, lesson_id: UUID, media_id: UUID) -> None:
        media = await self._repo.get_media(lesson_id, media_id)
        if not media:
            raise NotFoundError("Lesson media", media_id)
        await self._repo.delete_media(media)
