from typing import Optional
from uuid import UUID

from fastapi import APIRouter, File, Form, Query, UploadFile, status

from src.activity.service import snapshot_lesson
from src.lesssons.scheme import (
    LessonCreate,
    LessonDetailResponse,
    LessonImportReport,
    LessonMediaCreate,
    LessonMediaResponse,
    LessonResponse,
    LessonUpdate,
)
from src.utils.dependencies import ServiceDep, StaffOnly, StaffUserDep

router = APIRouter(prefix="/lessons", tags=["Lessons"])


@router.post(
    "",
    response_model=LessonResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new lesson in a module",
)
async def create(
    service: ServiceDep,
    create_data: LessonCreate,
    staff_user: StaffUserDep,
):
    lesson = await service.lesson.create(create_data)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="lesson",
        entity_id=lesson.id,
        entity_title=lesson.title,
        action="create",
        after_data=snapshot_lesson(lesson),
    )
    return lesson


@router.get(
    "",
    response_model=list[LessonResponse],
    status_code=status.HTTP_200_OK,
    summary="Get list of lessons",
)
async def get_all(
    service: ServiceDep,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    module_id: Optional[UUID] = Query(None, description="Filter by module"),
):
    return await service.lesson.get_all(skip=skip, limit=limit, module_id=module_id)


@router.post(
    "/import",
    response_model=LessonImportReport,
    status_code=status.HTTP_200_OK,
    summary="Bulk import lessons into a module from a CSV file with row-level validation",
    dependencies=[StaffOnly],
)
async def import_lessons_csv(
    service: ServiceDep,
    module_id: UUID = Form(...),
    file: UploadFile = File(...),
):
    raw_bytes = await file.read()
    return await service.lesson.import_from_csv(
        module_id=module_id,
        filename=file.filename or "",
        raw_bytes=raw_bytes,
    )


@router.get(
    "/{lesson_id}",
    response_model=LessonDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get lesson by ID (with media)",
)
async def get_by_id(
    lesson_id: UUID,
    service: ServiceDep,
):
    return await service.lesson.get_detail(lesson_id)


@router.patch(
    "/{lesson_id}",
    response_model=LessonResponse,
    status_code=status.HTTP_200_OK,
    summary="Update lesson",
)
async def update(
    lesson_id: UUID,
    update_data: LessonUpdate,
    service: ServiceDep,
    staff_user: StaffUserDep,
):
    existing = await service.lesson.get_by_id(lesson_id)
    before = snapshot_lesson(existing)
    updated = await service.lesson.update(lesson_id, update_data)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="lesson",
        entity_id=updated.id,
        entity_title=updated.title,
        action="update",
        before_data=before,
        after_data=snapshot_lesson(updated),
    )
    return updated


@router.delete(
    "/{lesson_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete lesson",
    dependencies=[StaffOnly],
)
async def delete(
    lesson_id: UUID,
    service: ServiceDep,
):
    await service.lesson.delete(lesson_id)


@router.post(
    "/{lesson_id}/media",
    response_model=LessonMediaResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Attach media to a lesson",
    dependencies=[StaffOnly],
)
async def add_media(
    lesson_id: UUID,
    create_data: LessonMediaCreate,
    service: ServiceDep,
):
    return await service.lesson.add_media(lesson_id, create_data)


@router.delete(
    "/{lesson_id}/media/{media_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove media from a lesson",
    dependencies=[StaffOnly],
)
async def delete_media(
    lesson_id: UUID,
    media_id: UUID,
    service: ServiceDep,
):
    await service.lesson.delete_media(lesson_id, media_id)
