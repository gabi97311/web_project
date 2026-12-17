import csv
import io
from typing import Optional, Sequence
from uuid import UUID

from src.core.exceptions import DomainValidationError, NotFoundError
from src.lesssons.model import Lesson, LessonMedia
from src.lesssons.repo import LessonRepo
from src.lesssons.scheme import (
    CsvRowError,
    LessonCreate,
    LessonImportReport,
    LessonMediaCreate,
    LessonResponse,
    LessonUpdate,
)
from src.modules.service import ModuleService
from src.storage.scheme import FileKind
from src.storage.service import StorageService

MAX_CSV_BYTES = 2 * 1024 * 1024  # 2 MB
TRUE_VALUES = {"true", "1", "yes", "y", "да"}
FALSE_VALUES = {"false", "0", "no", "n", "нет", ""}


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

    async def import_from_csv(
        self,
        *,
        module_id: UUID,
        filename: str,
        raw_bytes: bytes,
    ) -> LessonImportReport:
        """
        Validate a CSV file row-by-row. Valid rows are persisted into PostgreSQL;
        invalid rows are skipped and returned with exact CSV row numbers and reasons.
        """
        await self._module_service.get_by_id(module_id)

        if not filename or not filename.lower().endswith(".csv"):
            raise DomainValidationError("Only .csv files are supported for bulk import.")
        if not raw_bytes:
            raise DomainValidationError("Uploaded CSV file is empty.")
        if len(raw_bytes) > MAX_CSV_BYTES:
            raise DomainValidationError("CSV file exceeds the 2 MB size limit.")

        try:
            text = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise DomainValidationError("CSV file must be UTF-8 encoded.") from exc

        stripped = text.strip()
        if not stripped:
            raise DomainValidationError("Uploaded CSV file has no content.")

        first_line = stripped.splitlines()[0]
        delimiter = ";" if first_line.count(";") > first_line.count(",") else ","

        reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
        if not reader.fieldnames:
            raise DomainValidationError("CSV header row is missing.")

        normalized_headers = [h.strip().lower() for h in reader.fieldnames if h]
        if "title" not in normalized_headers:
            raise DomainValidationError("CSV must include a required 'title' column in the header.")

        imported: list[LessonResponse] = []
        row_errors: list[CsvRowError] = []
        total_rows = 0

        for row_number, raw_row in enumerate(reader, start=2):
            row = {
                (k.strip().lower() if k else ""): (v.strip() if isinstance(v, str) else "")
                for k, v in raw_row.items()
            }
            # Ignore completely blank trailing lines
            if not any(row.values()):
                continue

            total_rows += 1
            errors: list[str] = []

            title = row.get("title", "")
            if not title:
                errors.append("Field 'title' is required.")
            elif len(title) > 200:
                errors.append("Field 'title' must be at most 200 characters.")

            content = row.get("content") or None

            target_gesture = row.get("target_gesture") or None
            if target_gesture and len(target_gesture) > 100:
                errors.append("Field 'target_gesture' must be at most 100 characters.")

            video_url = row.get("video_url") or None
            if video_url:
                if len(video_url) > 512:
                    errors.append("Field 'video_url' must be at most 512 characters.")
                elif not (video_url.startswith("http://") or video_url.startswith("https://")):
                    errors.append("Field 'video_url' must start with http:// or https://.")

            raw_interactive = row.get("is_interactive", "").lower()
            is_interactive = False
            if raw_interactive in TRUE_VALUES:
                is_interactive = True
            elif raw_interactive in FALSE_VALUES:
                is_interactive = False
            else:
                errors.append("Field 'is_interactive' must be true/false (or 1/0).")

            raw_order = row.get("order_index", "")
            order_index: Optional[int] = None
            if raw_order:
                try:
                    order_index = int(raw_order)
                    if order_index < 0:
                        errors.append("Field 'order_index' must be a non-negative integer.")
                except ValueError:
                    errors.append("Field 'order_index' must be a valid integer.")

            if errors:
                row_errors.append(
                    CsvRowError(
                        row_number=row_number,
                        title=title or None,
                        errors=errors,
                    )
                )
                continue

            lesson_obj = await self._repo.create(
                LessonCreate(
                    module_id=module_id,
                    title=title,
                    content=content,
                    target_gesture=target_gesture,
                    video_url=video_url,
                    is_interactive=is_interactive,
                    order_index=order_index,
                )
            )
            imported.append(LessonResponse.model_validate(lesson_obj))

        if total_rows == 0:
            raise DomainValidationError("CSV file contains a header but no data rows.")

        return LessonImportReport(
            total_rows=total_rows,
            imported_count=len(imported),
            failed_count=len(row_errors),
            imported_lessons=imported,
            row_errors=row_errors,
        )
