from uuid import UUID
from typing import Annotated
from dataclasses import dataclass
from functools import cached_property

from fastapi import Cookie, Depends, HTTPException, status, Request

from src.core.base import AsyncSessionDep

from src.courses.repo import CourseRepo
from src.courses.service import CourseService

from src.modules.repo import ModuleRepo
from src.modules.service import ModuleService

from src.lesssons.repo import LessonRepo
from src.lesssons.service import LessonService

from src.progress.repo import ProgressRepo
from src.progress.service import ProgressService

from src.applications.repo import ApplicationRepo
from src.applications.service import ApplicationService

from src.bookings.repo import BookingRepo
from src.bookings.service import BookingService

from src.activity.repo import ActivityRepo
from src.activity.service import ActivityService

from src.analytics.service import AnalyticsService

from src.utils import jwt as jwt_utils
from src.utils.enums.user_enum import UserRole

from src.storage.repo import StorageRepo
from src.storage.service import StorageService


class ServicesContainer:
    def __init__(self, session: AsyncSessionDep, request: Request):
        self._session = session
        self._request = request

    @cached_property
    def storage(self) -> StorageService:
        s3_client = getattr(self._request.app.state, "s3_client", None)
        return StorageService(StorageRepo(self._session), s3_client)

    @cached_property
    def course(self) -> CourseService:
        return CourseService(CourseRepo(self._session), self.storage)

    @cached_property
    def module(self) -> ModuleService:
        return ModuleService(ModuleRepo(self._session), self.course)

    @cached_property
    def lesson(self) -> LessonService:
        return LessonService(LessonRepo(self._session), self.module, self.storage)

    @cached_property
    def progress(self) -> ProgressService:
        return ProgressService(ProgressRepo(self._session), self.lesson, self.course)

    @cached_property
    def application(self) -> ApplicationService:
        return ApplicationService(ApplicationRepo(self._session), self.course)

    @cached_property
    def booking(self) -> BookingService:
        return BookingService(BookingRepo(self._session), self.course)

    @cached_property
    def activity(self) -> ActivityService:
        return ActivityService(ActivityRepo(self._session), self._session)

    @cached_property
    def analytics(self) -> AnalyticsService:
        return AnalyticsService(self._session)


ServiceDep = Annotated[ServicesContainer, Depends(ServicesContainer)]


# ---------------------------------------------------------------- auth

@dataclass(frozen=True, slots=True)
class CurrentUser:
    id: UUID
    role: UserRole


def get_current_token_payload(
    token: str | None = Cookie(default=None, alias="access_token"),
) -> dict:
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    try:
        payload = jwt_utils.decode_jwt(token)
    except jwt_utils.InvalidTokenError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired token {e} ",
        )

    if payload.get(jwt_utils.TOKEN_TYPE_CLAIM) != jwt_utils.TokenType.ACCESS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )
    return payload


def get_current_user(payload: dict = Depends(get_current_token_payload)) -> CurrentUser:
    try:
        user_id = UUID(payload["sub"])
    except (KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token does not contain a valid sub (user_id)",
        )

    try:
        role = UserRole(payload["role"])
    except (KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token does not contain a valid role",
        )

    return CurrentUser(id=user_id, role=role)


def require_roles(*roles: UserRole):
    def checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return user

    return checker


StaffOnly = Depends(require_roles(UserRole.INSTRUCTOR, UserRole.ADMIN))
StaffUserDep = Annotated[CurrentUser, StaffOnly]
