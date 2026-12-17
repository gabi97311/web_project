from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Query, status

from src.activity.service import snapshot_module
from src.modules.scheme import (
    ModuleCreate,
    ModuleDetailResponse,
    ModuleResponse,
    ModuleUpdate,
)
from src.utils.dependencies import ServiceDep, StaffOnly, StaffUserDep

router = APIRouter(prefix="/modules", tags=["Modules"])


@router.post(
    "",
    response_model=ModuleResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new module in a course",
)
async def create(
    service: ServiceDep,
    create_data: ModuleCreate,
    staff_user: StaffUserDep,
):
    mod = await service.module.create(create_data)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="module",
        entity_id=mod.id,
        entity_title=mod.title,
        action="create",
        after_data=snapshot_module(mod),
    )
    return mod


@router.get(
    "",
    response_model=list[ModuleResponse],
    status_code=status.HTTP_200_OK,
    summary="Get list of modules",
)
async def get_all(
    service: ServiceDep,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    course_id: Optional[UUID] = Query(None, description="Filter by course"),
):
    return await service.module.get_all(skip=skip, limit=limit, course_id=course_id)


@router.get(
    "/{module_id}",
    response_model=ModuleDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get module by ID (with lessons)",
)
async def get_by_id(
    module_id: UUID,
    service: ServiceDep,
):
    return await service.module.get_detail(module_id)


@router.patch(
    "/{module_id}",
    response_model=ModuleResponse,
    status_code=status.HTTP_200_OK,
    summary="Update module",
)
async def update(
    module_id: UUID,
    update_data: ModuleUpdate,
    service: ServiceDep,
    staff_user: StaffUserDep,
):
    existing = await service.module.get_by_id(module_id)
    before = snapshot_module(existing)
    updated = await service.module.update(module_id, update_data)
    await service.activity.record(
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
        entity_type="module",
        entity_id=updated.id,
        entity_title=updated.title,
        action="update",
        before_data=before,
        after_data=snapshot_module(updated),
    )
    return updated


@router.delete(
    "/{module_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete module",
    dependencies=[StaffOnly],
)
async def delete(
    module_id: UUID,
    service: ServiceDep,
):
    await service.module.delete(module_id)
