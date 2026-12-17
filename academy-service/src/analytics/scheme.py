from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel


AnalyticsScope = Literal["me", "platform"]


class DailyPoint(BaseModel):
    date: str  # YYYY-MM-DD
    completions: int


class CategoryStat(BaseModel):
    category: str
    completed_lessons: int
    total_lessons: int
    courses_count: int
    percent: int


class CourseProgressItem(BaseModel):
    course_id: UUID
    title: str
    category: str
    completed_lessons: int
    total_lessons: int
    percent: int


class AnalyticsSummaryResponse(BaseModel):
    scope: AnalyticsScope
    days: int
    category: Optional[str] = None
    lessons_completed_in_period: int
    total_lessons_completed: int
    active_days: int
    current_streak_days: int
    courses_started: int
    courses_completed: int
    applications_count: int
    bookings_count: int
    daily_activity: list[DailyPoint]
    by_category: list[CategoryStat]
    by_course: list[CourseProgressItem]
