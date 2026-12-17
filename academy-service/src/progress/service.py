from uuid import UUID

from src.courses.service import CourseService
from src.lesssons.service import LessonService
from src.progress.model import LessonProgress
from src.progress.repo import ProgressRepo
from src.progress.scheme import CourseProgressSummary, ProgressEntryResponse


class ProgressService:
    def __init__(
        self,
        repo: ProgressRepo,
        lesson_service: LessonService,
        course_service: CourseService,
    ) -> None:
        self._repo = repo
        self._lesson_service = lesson_service
        self._course_service = course_service

    async def list_for_user(self, user_id: UUID) -> list[ProgressEntryResponse]:
        rows = await self._repo.list_for_user(user_id)
        return [ProgressEntryResponse(**r) for r in rows]

    async def mark_completed(self, user_id: UUID, lesson_id: UUID) -> LessonProgress:
        # Ensure the target lesson exists (raises 404 if not)
        await self._lesson_service.get_by_id(lesson_id)
        return await self._repo.mark_completed(user_id, lesson_id)

    async def unmark_completed(self, user_id: UUID, lesson_id: UUID) -> None:
        await self._lesson_service.get_by_id(lesson_id)
        await self._repo.unmark_completed(user_id, lesson_id)

    async def course_summary(self, user_id: UUID, course_id: UUID) -> CourseProgressSummary:
        await self._course_service.get_by_id(course_id)
        all_ids = await self._repo.get_course_lesson_ids(course_id)
        done_ids = await self._repo.get_user_completed_in_lessons(user_id, all_ids)
        total = len(all_ids)
        completed = len(done_ids)
        percent = round((100 * completed) / total) if total else 0
        return CourseProgressSummary(
            course_id=course_id,
            total_lessons=total,
            completed_lessons=completed,
            percent=percent,
            completed_lesson_ids=done_ids,
        )
