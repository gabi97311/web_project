from typing import Optional

from fastapi import APIRouter, Depends, Query, status

from src.analytics.scheme import AnalyticsScope, AnalyticsSummaryResponse
from src.courses.scheme import CourseCategory
from src.utils.dependencies import CurrentUser, ServiceDep, get_current_user
from src.utils.enums.user_enum import UserRole

router = APIRouter(prefix="/analytics", tags=["Interactive Analytics"])


@router.get(
    "/summary",
    response_model=AnalyticsSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Interactive learning analytics filterable by time period, category, and scope",
)
async def get_analytics_summary(
    service: ServiceDep,
    current_user: CurrentUser = Depends(get_current_user),
    days: int = Query(default=30, ge=7, le=365),
    category: Optional[CourseCategory] = Query(default=None),
    scope: AnalyticsScope = Query(default="me"),
):
    effective_scope: AnalyticsScope = (
        scope
        if scope == "platform" and current_user.role in {UserRole.INSTRUCTOR, UserRole.ADMIN}
        else "me"
    )
    return await service.analytics.get_summary(
        user_id=current_user.id,
        scope=effective_scope,
        days=days,
        category=category,
    )
