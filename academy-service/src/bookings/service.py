from typing import Optional
from uuid import UUID

from src.bookings.repo import BookingRepo
from src.bookings.scheme import PracticeSlotCreate, PracticeSlotResponse, SlotBookingResponse
from src.core.exceptions import NotFoundError
from src.courses.service import CourseService


class BookingService:
    def __init__(self, repo: BookingRepo, course_service: CourseService) -> None:
        self._repo = repo
        self._course_service = course_service

    async def create_slot(self, data: PracticeSlotCreate) -> PracticeSlotResponse:
        if data.course_id is not None:
            await self._course_service.get_by_id(data.course_id)
        slot = await self._repo.create_slot(data)
        return PracticeSlotResponse(
            id=slot.id,
            title=slot.title,
            description=slot.description,
            instructor_name=slot.instructor_name,
            location=slot.location,
            course_id=slot.course_id,
            starts_at=slot.starts_at,
            ends_at=slot.ends_at,
            capacity=slot.capacity,
            is_active=slot.is_active,
            booked_count=0,
            available_seats=slot.capacity,
            my_booking_id=None,
            created_at=slot.created_at,
        )

    async def list_slots(self, current_user_id: Optional[UUID] = None) -> list[PracticeSlotResponse]:
        return await self._repo.list_slots_with_counts(current_user_id=current_user_id)

    async def delete_slot(self, slot_id: UUID) -> None:
        slot = await self._repo.get_slot(slot_id)
        if not slot:
            raise NotFoundError("PracticeSlot", slot_id)
        await self._repo.delete_slot(slot)

    async def book_slot(
        self,
        *,
        slot_id: UUID,
        user_id: UUID,
        participant_name: str,
    ) -> SlotBookingResponse:
        booking = await self._repo.book_slot_atomic(
            slot_id=slot_id,
            user_id=user_id,
            participant_name=participant_name,
        )
        return SlotBookingResponse.model_validate(booking)

    async def cancel_booking(self, *, slot_id: UUID, user_id: UUID) -> None:
        await self._repo.cancel_user_booking(slot_id=slot_id, user_id=user_id)
