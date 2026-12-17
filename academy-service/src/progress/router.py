from uuid import UUID

from fastapi import APIRouter, Depends, status

from src.progress.scheme import (
    CourseProgressSummary,
    LessonCompletionResponse,
    ProgressEntryResponse,
)
from src.utils.dependencies import CurrentUser, ServiceDep, get_current_user

router = APIRouter(prefix="/progress", tags=["Progress"])


@router.get(
    "",
    response_model=list[ProgressEntryResponse],
    status_code=status.HTTP_200_OK,
    summary="List all completed lessons for current user",
)
async def list_my_progress(
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    return await service.progress.list_for_user(current_user.id)


@router.post(
    "/lessons/{lesson_id}",
    response_model=LessonCompletionResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark a lesson as completed (idempotent)",
)
async def mark_lesson_done(
    lesson_id: UUID,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    return await service.progress.mark_completed(current_user.id, lesson_id)


@router.delete(
    "/lessons/{lesson_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove lesson completion mark",
)
async def unmark_lesson_done(
    lesson_id: UUID,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    await service.progress.unmark_completed(current_user.id, lesson_id)


@router.get(
    "/courses/{course_id}",
    response_model=CourseProgressSummary,
    status_code=status.HTTP_200_OK,
    summary="Get completion summary for a single course",
)
async def get_course_progress(
    course_id: UUID,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    return await service.progress.course_summary(current_user.id, course_id)
