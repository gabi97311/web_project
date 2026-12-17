from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Query, status

from src.activity.service import snapshot_course
from src.courses.scheme import CourseCategory, CourseCreate, CourseResponse, CourseUpdate
from src.utils.dependencies import ServiceDep, StaffUserDep

router = APIRouter(prefix="/courses", tags=["Courses"])


@router.post(
    "",
    response_model=CourseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new course",
)
async def create(
    service: ServiceDep,
    create_data: CourseCreate,
    staff_user: StaffUserDep,
):
    course = await service.course.create(create_data)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="course",
        entity_id=course.id,
        entity_title=course.title,
        action="create",
        after_data=snapshot_course(course),
    )
    return course


@router.get(
    "",
    response_model=list[CourseResponse],
    status_code=status.HTTP_200_OK,
    summary="Get list of courses with optional search, category, and archive filters",
)
async def get_all(
    service: ServiceDep,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    is_published: Optional[bool] = Query(None),
    category: Optional[CourseCategory] = Query(None),
    search: Optional[str] = Query(None, max_length=100),
    include_archived: bool = Query(False),
):
    return await service.course.get_all(
        skip=skip,
        limit=limit,
        is_published=is_published,
        category=category,
        search=search,
        include_archived=include_archived,
    )


@router.get(
    "/{course_id}",
    response_model=CourseResponse,
    status_code=status.HTTP_200_OK,
    summary="Get course by ID",
)
async def get_by_id(
    course_id: UUID,
    service: ServiceDep,
):
    return await service.course.get_by_id(course_id)


@router.patch(
    "/{course_id}",
    response_model=CourseResponse,
    status_code=status.HTTP_200_OK,
    summary="Update course",
)
async def update(
    course_id: UUID,
    update_data: CourseUpdate,
    service: ServiceDep,
    staff_user: StaffUserDep,
):
    existing = await service.course.get_by_id(course_id)
    before = snapshot_course(existing)
    updated = await service.course.update(course_id, update_data)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="course",
        entity_id=updated.id,
        entity_title=updated.title,
        action="update",
        before_data=before,
        after_data=snapshot_course(updated),
    )
    return updated


@router.post(
    "/{course_id}/archive",
    response_model=CourseResponse,
    status_code=status.HTTP_200_OK,
    summary="Archive course (hides from catalog and unpublishes)",
)
async def archive(
    course_id: UUID,
    service: ServiceDep,
    staff_user: StaffUserDep,
):
    existing = await service.course.get_by_id(course_id)
    before = snapshot_course(existing)
    archived = await service.course.archive(course_id)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="course",
        entity_id=archived.id,
        entity_title=archived.title,
        action="archive",
        before_data=before,
        after_data=snapshot_course(archived),
    )
    return archived


@router.post(
    "/{course_id}/unarchive",
    response_model=CourseResponse,
    status_code=status.HTTP_200_OK,
    summary="Restore an archived course",
)
async def unarchive(
    course_id: UUID,
    service: ServiceDep,
    staff_user: StaffUserDep,
):
    existing = await service.course.get_by_id(course_id)
    before = snapshot_course(existing)
    restored = await service.course.unarchive(course_id)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="course",
        entity_id=restored.id,
        entity_title=restored.title,
        action="unarchive",
        before_data=before,
        after_data=snapshot_course(restored),
    )
    return restored


@router.delete(
    "/{course_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete course",
)
async def delete(
    course_id: UUID,
    service: ServiceDep,
    staff_user: StaffUserDep,
):
    existing = await service.course.get_by_id(course_id)
    before = snapshot_course(existing)
    title = existing.title
    await service.course.delete(course_id)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="course",
        entity_id=course_id,
        entity_title=title,
        action="delete",
        before_data=before,
    )
