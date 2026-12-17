from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Query, status

from src.activity.scheme import ActivityLogResponse, UndoResponse
from src.utils.dependencies import ServiceDep, StaffOnly, StaffUserDep

router = APIRouter(prefix="/activity", tags=["Activity History & Undo"])


@router.get(
    "",
    response_model=list[ActivityLogResponse],
    status_code=status.HTTP_200_OK,
    summary="List recent LMS activity history (staff only)",
    dependencies=[StaffOnly],
)
async def list_activity(
    service: ServiceDep,
    entity_type: Optional[str] = Query(default=None),
    action: Optional[str] = Query(default=None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
):
    return await service.activity.list_logs(
        entity_type=entity_type,
        action=action,
        skip=skip,
        limit=limit,
    )


@router.post(
    "/{log_id}/undo",
    response_model=UndoResponse,
    status_code=status.HTTP_200_OK,
    summary="Undo a previously recorded change (staff only)",
)
async def undo_activity(
    log_id: UUID,
    service: ServiceDep,
    staff_user: StaffUserDep,
):
    return await service.activity.undo(
        log_id,
        actor_id=staff_user.id,
        actor_role=staff_user.role.value,
    )
