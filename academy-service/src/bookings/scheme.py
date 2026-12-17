from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class PracticeSlotCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, max_length=1500)
    instructor_name: str = Field(..., min_length=2, max_length=120)
    location: str = Field(..., min_length=2, max_length=200)
    course_id: Optional[UUID] = Field(default=None)
    starts_at: datetime
    ends_at: datetime
    capacity: int = Field(default=1, ge=1, le=50)

    @model_validator(mode="after")
    def validate_times(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be later than starts_at")
        return self


class SlotBookRequest(BaseModel):
    participant_name: str = Field(default="Student", min_length=1, max_length=150)


class SlotBookingResponse(BaseModel):
    id: UUID
    slot_id: UUID
    user_id: UUID
    participant_name: str
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PracticeSlotResponse(BaseModel):
    id: UUID
    title: str
    description: Optional[str]
    instructor_name: str
    location: str
    course_id: Optional[UUID]
    starts_at: datetime
    ends_at: datetime
    capacity: int
    is_active: bool
    booked_count: int
    available_seats: int
    my_booking_id: Optional[UUID] = None
    created_at: datetime
