from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status

from src.activity.service import snapshot_application
from src.applications.scheme import (
    ApplicationCreate,
    ApplicationResponse,
    ApplicationStatus,
    ApplicationTransitionRequest,
    ApplicationType,
)
from src.utils.dependencies import CurrentUser, ServiceDep, get_current_user

router = APIRouter(prefix="/applications", tags=["Applications (Multi-stage)"])


@router.post(
    "",
    response_model=ApplicationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a new multi-stage application",
)
async def submit_application(
    payload: ApplicationCreate,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    return await service.application.create(current_user.id, payload)


@router.get(
    "",
    response_model=list[ApplicationResponse],
    status_code=status.HTTP_200_OK,
    summary="List applications (own for students, all for staff)",
)
async def list_applications(
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
    status_filter: Optional[ApplicationStatus] = Query(default=None, alias="status"),
    application_type: Optional[ApplicationType] = Query(default=None),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
):
    return await service.application.list_applications(
        actor_id=current_user.id,
        actor_role=current_user.role,
        status=status_filter,
        application_type=application_type,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/{application_id}",
    response_model=ApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Get a single application",
)
async def get_application(
    application_id: UUID,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    return await service.application.get_by_id(
        application_id,
        actor_id=current_user.id,
        actor_role=current_user.role,
    )


@router.post(
    "/{application_id}/transition",
    response_model=ApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Transition application status with server-side role and state validation",
)
async def transition_application(
    application_id: UUID,
    payload: ApplicationTransitionRequest,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    existing = await service.application.get_by_id(
        application_id,
        actor_id=current_user.id,
        actor_role=current_user.role,
    )
    before = snapshot_application(existing)
    updated = await service.application.transition(
        application_id,
        payload,
        actor_id=current_user.id,
        actor_role=current_user.role,
    )
    await service.activity.record(
        actor_id=current_user.id,
        actor_role=current_user.role.value,
        entity_type="application",
        entity_id=updated.id,
        entity_title=f"{updated.applicant_name} ({updated.application_type})",
        action="transition",
        before_data=before,
        after_data=snapshot_application(updated),
    )
    return updated


@router.post(
    "/{application_id}/withdraw",
    response_model=ApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Withdraw own application",
)
async def withdraw_application(
    application_id: UUID,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    return await service.application.transition(
        application_id,
        ApplicationTransitionRequest(status=ApplicationStatus.WITHDRAWN),
        actor_id=current_user.id,
        actor_role=current_user.role,
    )
