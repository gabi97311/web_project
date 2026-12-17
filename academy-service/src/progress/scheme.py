from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ProgressEntryResponse(BaseModel):
    lesson_id: UUID
    course_id: UUID
    course_category: str
    completed_at: datetime


class LessonCompletionResponse(BaseModel):
    lesson_id: UUID
    completed_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CourseProgressSummary(BaseModel):
    course_id: UUID
    total_lessons: int
    completed_lessons: int
    percent: int
    completed_lesson_ids: list[UUID]
