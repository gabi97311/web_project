from typing import Optional, Sequence
from uuid import UUID

from src.applications.model import Application
from src.applications.repo import ApplicationRepo
from src.applications.scheme import (
    ApplicationCreate,
    ApplicationStatus,
    ApplicationTransitionRequest,
    ApplicationType,
)
from src.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from src.courses.service import CourseService
from src.utils.enums.user_enum import UserRole

# Allowed transitions by role:
# - Staff (instructor / admin):
#     submitted -> under_review
#     under_review -> approved | rejected
# - Owner (student or staff who submitted):
#     submitted | under_review -> withdrawn
STAFF_TRANSITIONS: dict[ApplicationStatus, set[ApplicationStatus]] = {
    ApplicationStatus.SUBMITTED: {ApplicationStatus.UNDER_REVIEW},
    ApplicationStatus.UNDER_REVIEW: {ApplicationStatus.APPROVED, ApplicationStatus.REJECTED},
    ApplicationStatus.APPROVED: set(),
    ApplicationStatus.REJECTED: set(),
    ApplicationStatus.WITHDRAWN: set(),
}

OWNER_WITHDRAWABLE: set[ApplicationStatus] = {
    ApplicationStatus.SUBMITTED,
    ApplicationStatus.UNDER_REVIEW,
}

STAFF_ROLES = {UserRole.INSTRUCTOR, UserRole.ADMIN}


class ApplicationService:
    def __init__(self, repo: ApplicationRepo, course_service: CourseService) -> None:
        self._repo = repo
        self._course_service = course_service

    async def create(self, user_id: UUID, data: ApplicationCreate) -> Application:
        if data.course_id is not None:
            await self._course_service.get_by_id(data.course_id)
        return await self._repo.create(user_id, data)

    async def get_by_id(
        self,
        application_id: UUID,
        *,
        actor_id: UUID,
        actor_role: UserRole,
    ) -> Application:
        app_obj = await self._repo.get_by_id(application_id)
        if not app_obj:
            raise NotFoundError("Application", application_id)
        if actor_role not in STAFF_ROLES and app_obj.user_id != actor_id:
            raise ForbiddenError("You can only view your own applications.")
        return app_obj

    async def list_applications(
        self,
        *,
        actor_id: UUID,
        actor_role: UserRole,
        status: Optional[ApplicationStatus] = None,
        application_type: Optional[ApplicationType] = None,
        skip: int = 0,
        limit: int = 100,
    ) -> Sequence[Application]:
        owner_filter = None if actor_role in STAFF_ROLES else actor_id
        return await self._repo.list_all(
            user_id=owner_filter,
            status=status,
            application_type=application_type,
            skip=skip,
            limit=limit,
        )

    async def transition(
        self,
        application_id: UUID,
        payload: ApplicationTransitionRequest,
        *,
        actor_id: UUID,
        actor_role: UserRole,
    ) -> Application:
        app_obj = await self._repo.get_by_id(application_id)
        if not app_obj:
            raise NotFoundError("Application", application_id)

        current = ApplicationStatus(app_obj.status)
        target = payload.status
        is_owner = app_obj.user_id == actor_id
        is_staff = actor_role in STAFF_ROLES

        # Withdraw flow: owner only
        if target == ApplicationStatus.WITHDRAWN:
            if not is_owner:
                raise ForbiddenError("Only the applicant can withdraw their application.")
            if current not in OWNER_WITHDRAWABLE:
                raise ConflictError(
                    f"Cannot withdraw an application in status '{current.value}'."
                )
            return await self._repo.update_status(
                app_obj,
                new_status=ApplicationStatus.WITHDRAWN,
                reviewer_comment=payload.comment,
            )

        # Moderation transitions: staff only
        if not is_staff:
            raise ForbiddenError(
                f"Role '{actor_role.value}' is not permitted to transition application to '{target.value}'."
            )

        allowed_targets = STAFF_TRANSITIONS.get(current, set())
        if target not in allowed_targets:
            allowed_str = ", ".join(sorted(s.value for s in allowed_targets)) or "none (final status)"
            raise ConflictError(
                f"Transition '{current.value}' -> '{target.value}' is not permitted. "
                f"Allowed next statuses: {allowed_str}."
            )

        return await self._repo.update_status(
            app_obj,
            new_status=target,
            reviewer_id=actor_id,
            reviewer_comment=payload.comment,
        )
