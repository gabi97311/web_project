from dataclasses import dataclass
from functools import cached_property
from typing import Annotated
from uuid import UUID

from fastapi import Cookie, Depends, HTTPException, status

from src.core.base import AsyncSessionDep

from src.courses.repo import CourseRepo
from src.courses.service import CourseService

from src.modules.repo import ModuleRepo
from src.modules.service import ModuleService

from src.lesssons.repo import LessonRepo
from src.lesssons.service import LessonService

from src.utils import jwt as jwt_utils
from src.utils.enums.user_enum import UserRole


class ServicesContainer:
    def __init__(self, session: AsyncSessionDep):
        self._session = session

    @cached_property
    def course(self) -> CourseService:
        return CourseService(CourseRepo(self._session))

    @cached_property
    def module(self) -> ModuleService:
        return ModuleService(ModuleRepo(self._session), self.course)

    @cached_property
    def lesson(self) -> LessonService:
        return LessonService(LessonRepo(self._session), self.module)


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


# Use as: @router.post("", dependencies=[StaffOnly])
StaffOnly = Depends(require_roles(UserRole.INSTRUCTOR, UserRole.ADMIN))
