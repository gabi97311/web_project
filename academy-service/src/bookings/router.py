from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Cookie, Depends, status

from src.bookings.scheme import (
    PracticeSlotCreate,
    PracticeSlotResponse,
    SlotBookingResponse,
    SlotBookRequest,
)
from src.utils import jwt as jwt_utils
from src.utils.dependencies import CurrentUser, ServiceDep, StaffOnly, get_current_user

router = APIRouter(prefix="/slots", tags=["Practice Slots (Concurrent Booking)"])


def _get_optional_user_id(
    token: Optional[str] = Cookie(default=None, alias="access_token"),
) -> Optional[UUID]:
    if not token:
        return None
    try:
        payload = jwt_utils.decode_jwt(token)
        if payload.get(jwt_utils.TOKEN_TYPE_CLAIM) != jwt_utils.TokenType.ACCESS:
            return None
        return UUID(payload["sub"])
    except Exception:
        return None


@router.get(
    "",
    response_model=list[PracticeSlotResponse],
    status_code=status.HTTP_200_OK,
    summary="List available practice slots with live seat counts",
)
async def list_slots(
    service: ServiceDep,
    current_user_id: Optional[UUID] = Depends(_get_optional_user_id),
):
    return await service.booking.list_slots(current_user_id=current_user_id)


@router.post(
    "",
    response_model=PracticeSlotResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new practice slot (staff only)",
    dependencies=[StaffOnly],
)
async def create_slot(
    payload: PracticeSlotCreate,
    service: ServiceDep,
):
    return await service.booking.create_slot(payload)


@router.delete(
    "/{slot_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a practice slot (staff only)",
    dependencies=[StaffOnly],
)
async def delete_slot(
    slot_id: UUID,
    service: ServiceDep,
):
    await service.booking.delete_slot(slot_id)


@router.post(
    "/{slot_id}/book",
    response_model=SlotBookingResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Book a seat in a practice slot (concurrency-safe via row locking)",
)
async def book_slot(
    slot_id: UUID,
    payload: SlotBookRequest,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    return await service.booking.book_slot(
        slot_id=slot_id,
        user_id=current_user.id,
        participant_name=payload.participant_name,
    )


@router.delete(
    "/{slot_id}/book",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Cancel own confirmed booking for a slot",
)
async def cancel_booking(
    slot_id: UUID,
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
):
    await service.booking.cancel_booking(slot_id=slot_id, user_id=current_user.id)
