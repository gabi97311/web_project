from typing import Optional
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.bookings.model import PracticeSlot, SlotBooking
from src.bookings.scheme import PracticeSlotCreate, PracticeSlotResponse
from src.core.exceptions import ConflictError, NotFoundError
from src.core.repo import BaseRepo


class BookingRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def create_slot(self, data: PracticeSlotCreate) -> PracticeSlot:
        slot = PracticeSlot(
            title=data.title.strip(),
            description=data.description.strip() if data.description else None,
            instructor_name=data.instructor_name.strip(),
            location=data.location.strip(),
            course_id=data.course_id,
            starts_at=data.starts_at,
            ends_at=data.ends_at,
            capacity=data.capacity,
            is_active=True,
        )
        self._session.add(slot)
        await self._commit("create practice slot")
        await self._session.refresh(slot)
        return slot

    async def get_slot(self, slot_id: UUID) -> Optional[PracticeSlot]:
        stmt = select(PracticeSlot).where(PracticeSlot.id == slot_id)
        res = await self._session.execute(stmt)
        return res.scalar_one_or_none()

    async def delete_slot(self, slot: PracticeSlot) -> None:
        await self._session.delete(slot)
        await self._commit("delete practice slot")

    async def list_slots_with_counts(
        self, current_user_id: Optional[UUID] = None
    ) -> list[PracticeSlotResponse]:
        slots_res = await self._session.execute(
            select(PracticeSlot).order_by(PracticeSlot.starts_at.asc())
        )
        slots = list(slots_res.scalars().all())
        if not slots:
            return []

        slot_ids = [s.id for s in slots]

        counts_res = await self._session.execute(
            select(SlotBooking.slot_id, func.count(SlotBooking.id))
            .where(
                SlotBooking.slot_id.in_(slot_ids),
                SlotBooking.status == "confirmed",
            )
            .group_by(SlotBooking.slot_id)
        )
        counts_map = {row[0]: int(row[1]) for row in counts_res.all()}

        my_map: dict[UUID, UUID] = {}
        if current_user_id is not None:
            mine_res = await self._session.execute(
                select(SlotBooking.slot_id, SlotBooking.id).where(
                    SlotBooking.slot_id.in_(slot_ids),
                    SlotBooking.user_id == current_user_id,
                    SlotBooking.status == "confirmed",
                )
            )
            my_map = {row[0]: row[1] for row in mine_res.all()}

        return [
            PracticeSlotResponse(
                id=s.id,
                title=s.title,
                description=s.description,
                instructor_name=s.instructor_name,
                location=s.location,
                course_id=s.course_id,
                starts_at=s.starts_at,
                ends_at=s.ends_at,
                capacity=s.capacity,
                is_active=s.is_active,
                booked_count=counts_map.get(s.id, 0),
                available_seats=max(0, s.capacity - counts_map.get(s.id, 0)),
                my_booking_id=my_map.get(s.id),
                created_at=s.created_at,
            )
            for s in slots
        ]

    async def book_slot_atomic(
        self,
        *,
        slot_id: UUID,
        user_id: UUID,
        participant_name: str,
    ) -> SlotBooking:
        """
        Concurrency-safe booking using SELECT ... FOR UPDATE on the slot row.
        Guarantees that simultaneous requests for the last seat yield exactly one
        confirmation (201) and reject all competing requests with 409 Conflict.
        """
        stmt = (
            select(PracticeSlot)
            .where(PracticeSlot.id == slot_id)
            .with_for_update()
        )
        res = await self._session.execute(stmt)
        slot = res.scalar_one_or_none()
        if slot is None:
            await self._session.rollback()
            raise NotFoundError("PracticeSlot", slot_id)

        if not slot.is_active:
            await self._session.rollback()
            raise ConflictError("This practice slot is closed for booking.")

        existing_res = await self._session.execute(
            select(SlotBooking).where(
                SlotBooking.slot_id == slot_id,
                SlotBooking.user_id == user_id,
                SlotBooking.status == "confirmed",
            )
        )
        if existing_res.scalar_one_or_none() is not None:
            await self._session.rollback()
            raise ConflictError("You have already booked this slot.")

        count_res = await self._session.execute(
            select(func.count(SlotBooking.id)).where(
                SlotBooking.slot_id == slot_id,
                SlotBooking.status == "confirmed",
            )
        )
        booked_count = int(count_res.scalar_one())
        if booked_count >= slot.capacity:
            await self._session.rollback()
            raise ConflictError("This slot is no longer available — all seats are taken.")

        booking = SlotBooking(
            slot_id=slot_id,
            user_id=user_id,
            participant_name=participant_name.strip() or "Student",
            status="confirmed",
        )
        self._session.add(booking)
        try:
            await self._session.commit()
            await self._session.refresh(booking)
            return booking
        except IntegrityError as exc:
            await self._session.rollback()
            raise ConflictError("You have already booked this slot.") from exc

    async def cancel_user_booking(self, *, slot_id: UUID, user_id: UUID) -> None:
        stmt = select(SlotBooking).where(
            SlotBooking.slot_id == slot_id,
            SlotBooking.user_id == user_id,
            SlotBooking.status == "confirmed",
        )
        res = await self._session.execute(stmt)
        booking = res.scalar_one_or_none()
        if booking is None:
            raise NotFoundError("SlotBooking", f"{slot_id}/{user_id}")
        booking.status = "cancelled"
        await self._commit("cancel booking")
