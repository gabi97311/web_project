from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class LessonProgressScheme(BaseModel):
    lesson_id: UUID = Field(
        ...,
        description="Identifier of the completed lesson",
        examples=["3fa85f64-5717-4562-b3fc-2c963f66afa6"],
    )


class LessonProgressCreate(LessonProgressScheme):
    pass


class LessonProgressResponse(LessonProgressScheme):
    user_id: UUID = Field(
        ...,
        description="User identifier from JWT sub claim",
        examples=["7c9e6679-7425-40de-944b-e07fc1f90ae7"],
    )
    completed_at: datetime = Field(
        ...,
        description="Timestamp when the lesson was marked as completed",
    )

    model_config = ConfigDict(from_attributes=True)