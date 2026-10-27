from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Query, status

from src.courses.scheme import CourseCreate, CourseResponse, CourseUpdate
from src.utils.dependencies import ServiceDep, StaffOnly

router = APIRouter(prefix="/courses", tags=["Courses"])


@router.post(
    "",
    response_model=CourseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new course",
    dependencies=[StaffOnly],
)
async def create(
    service: ServiceDep,
    create_data: CourseCreate,
):
    return await service.course.create(create_data)


@router.get(
    "",
    response_model=list[CourseResponse],
    status_code=status.HTTP_200_OK,
    summary="Get list of courses",
)
async def get_all(
    service: ServiceDep,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    is_published: Optional[bool] = Query(None),
):
    return await service.course.get_all(
        skip=skip,
        limit=limit,
        is_published=is_published,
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
    dependencies=[StaffOnly],
)
async def update(
    course_id: UUID,
    update_data: CourseUpdate,
    service: ServiceDep,
):
    return await service.course.update(course_id, update_data)


@router.delete(
    "/{course_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete course",
    dependencies=[StaffOnly],
)
async def delete(
    course_id: UUID,
    service: ServiceDep,
):
    await service.course.delete(course_id)
