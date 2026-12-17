from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.analytics.scheme import (
    AnalyticsScope,
    AnalyticsSummaryResponse,
    CategoryStat,
    CourseProgressItem,
    DailyPoint,
)
from src.applications.model import Application
from src.bookings.model import SlotBooking
from src.courses.model import Course
from src.courses.scheme import CourseCategory
from src.lesssons.model import Lesson
from src.modules.model import Module
from src.progress.model import LessonProgress


class AnalyticsService:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_summary(
        self,
        *,
        user_id: UUID,
        scope: AnalyticsScope = "me",
        days: int = 30,
        category: Optional[CourseCategory] = None,
    ) -> AnalyticsSummaryResponse:
        now = datetime.now(timezone.utc)
        today = now.date()
        start_date = today - timedelta(days=days - 1)
        since_dt = datetime(start_date.year, start_date.month, start_date.day, tzinfo=timezone.utc)

        # 1. Load active (non-archived) courses and total lessons per course
        course_stmt = select(Course).where(Course.is_archived.is_(False))
        if category is not None:
            course_stmt = course_stmt.where(Course.category == category.value)
        courses = list((await self._session.execute(course_stmt)).scalars().all())
        course_map = {c.id: c for c in courses}

        lessons_per_course: dict[UUID, int] = defaultdict(int)
        if course_map:
            lc_stmt = (
                select(Module.course_id, func.count(Lesson.id))
                .join(Lesson, Lesson.module_id == Module.id)
                .where(Module.course_id.in_(list(course_map.keys())))
                .group_by(Module.course_id)
            )
            for cid, cnt in (await self._session.execute(lc_stmt)).all():
                lessons_per_course[cid] = int(cnt)

        # 2. Load lesson progress records (filtered by scope and optional category)
        prog_stmt = (
            select(
                LessonProgress.lesson_id,
                LessonProgress.user_id,
                LessonProgress.completed_at,
                Course.id.label("course_id"),
                Course.category.label("course_category"),
            )
            .join(Lesson, Lesson.id == LessonProgress.lesson_id)
            .join(Module, Module.id == Lesson.module_id)
            .join(Course, Course.id == Module.course_id)
            .where(Course.is_archived.is_(False))
        )
        if scope == "me":
            prog_stmt = prog_stmt.where(LessonProgress.user_id == user_id)
        if category is not None:
            prog_stmt = prog_stmt.where(Course.category == category.value)

        prog_rows = list((await self._session.execute(prog_stmt)).all())

        # 3. Daily timeline within selected period
        daily_counts: dict[date, int] = defaultdict(int)
        all_active_dates: set[date] = set()
        period_completions = 0
        completed_by_course: dict[UUID, set[tuple[UUID, UUID]]] = defaultdict(set)

        for row in prog_rows:
            comp_dt: datetime = row.completed_at
            comp_day = comp_dt.astimezone(timezone.utc).date() if comp_dt.tzinfo else comp_dt.date()
            all_active_dates.add(comp_day)
            completed_by_course[row.course_id].add((row.user_id, row.lesson_id))
            if comp_dt >= since_dt:
                period_completions += 1
                daily_counts[comp_day] += 1

        daily_activity = [
            DailyPoint(
                date=(start_date + timedelta(days=i)).isoformat(),
                completions=daily_counts.get(start_date + timedelta(days=i), 0),
            )
            for i in range(days)
        ]

        active_days = sum(1 for pt in daily_activity if pt.completions > 0)

        # Current consecutive streak up to today (or yesterday)
        streak = 0
        cursor = today if today in all_active_dates else today - timedelta(days=1)
        while cursor in all_active_dates:
            streak += 1
            cursor -= timedelta(days=1)

        # 4. Per-course and per-category breakdown
        cat_courses: dict[str, int] = defaultdict(int)
        cat_total_lessons: dict[str, int] = defaultdict(int)
        cat_done_lessons: dict[str, int] = defaultdict(int)

        by_course: list[CourseProgressItem] = []
        courses_started = 0
        courses_completed = 0

        for cid, c in course_map.items():
            total_l = lessons_per_course.get(cid, 0)
            done_l = len(completed_by_course.get(cid, set()))
            # For platform scope, cap percentage at 100 while preserving raw completion count
            pct = min(100, round((100 * done_l) / total_l)) if total_l > 0 else 0
            if done_l > 0:
                courses_started += 1
            if total_l > 0 and done_l >= total_l:
                courses_completed += 1

            cat_courses[c.category] += 1
            cat_total_lessons[c.category] += total_l
            cat_done_lessons[c.category] += done_l

            by_course.append(
                CourseProgressItem(
                    course_id=cid,
                    title=c.title,
                    category=c.category,
                    completed_lessons=done_l,
                    total_lessons=total_l,
                    percent=pct,
                )
            )

        by_course.sort(key=lambda item: (-item.completed_lessons, -item.percent, item.title.lower()))

        categories_to_show = (
            [category.value]
            if category is not None
            else [cat.value for cat in CourseCategory]
        )
        by_category = []
        for cat_key in categories_to_show:
            tot = cat_total_lessons.get(cat_key, 0)
            dn = cat_done_lessons.get(cat_key, 0)
            by_category.append(
                CategoryStat(
                    category=cat_key,
                    completed_lessons=dn,
                    total_lessons=tot,
                    courses_count=cat_courses.get(cat_key, 0),
                    percent=min(100, round((100 * dn) / tot)) if tot > 0 else 0,
                )
            )

        # 5. Applications and confirmed bookings counts within the period
        app_stmt = select(func.count(Application.id)).where(Application.created_at >= since_dt)
        if scope == "me":
            app_stmt = app_stmt.where(Application.user_id == user_id)
        applications_count = int((await self._session.execute(app_stmt)).scalar_one())

        book_stmt = select(func.count(SlotBooking.id)).where(
            SlotBooking.status == "confirmed",
            SlotBooking.created_at >= since_dt,
        )
        if scope == "me":
            book_stmt = book_stmt.where(SlotBooking.user_id == user_id)
        bookings_count = int((await self._session.execute(book_stmt)).scalar_one())

        return AnalyticsSummaryResponse(
            scope=scope,
            days=days,
            category=category.value if category else None,
            lessons_completed_in_period=period_completions,
            total_lessons_completed=len(prog_rows),
            active_days=active_days,
            current_streak_days=streak,
            courses_started=courses_started,
            courses_completed=courses_completed,
            applications_count=applications_count,
            bookings_count=bookings_count,
            daily_activity=daily_activity,
            by_category=by_category,
            by_course=by_course[:12],
        )
