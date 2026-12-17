from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.applications.model import Application
from src.applications.scheme import ApplicationCreate, ApplicationStatus, ApplicationType
from src.core.repo import BaseRepo


class ApplicationRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def create(self, user_id: UUID, data: ApplicationCreate) -> Application:
        app_obj = Application(
            user_id=user_id,
            applicant_name=data.applicant_name.strip(),
            application_type=data.application_type.value,
            course_id=data.course_id,
            motivation=data.motivation.strip(),
            status=ApplicationStatus.SUBMITTED.value,
        )
        self._session.add(app_obj)
        await self._commit("create application")
        await self._session.refresh(app_obj)
        return app_obj

    async def get_by_id(self, application_id: UUID) -> Optional[Application]:
        stmt = select(Application).where(Application.id == application_id)
        res = await self._session.execute(stmt)
        return res.scalar_one_or_none()

    async def list_all(
        self,
        *,
        user_id: Optional[UUID] = None,
        status: Optional[ApplicationStatus] = None,
        application_type: Optional[ApplicationType] = None,
        skip: int = 0,
        limit: int = 100,
    ) -> Sequence[Application]:
        stmt = select(Application)
        if user_id is not None:
            stmt = stmt.where(Application.user_id == user_id)
        if status is not None:
            stmt = stmt.where(Application.status == status.value)
        if application_type is not None:
            stmt = stmt.where(Application.application_type == application_type.value)
        stmt = stmt.order_by(Application.created_at.desc()).offset(skip).limit(limit)
        res = await self._session.execute(stmt)
        return res.scalars().all()

    async def update_status(
        self,
        application: Application,
        *,
        new_status: ApplicationStatus,
        reviewer_id: Optional[UUID] = None,
        reviewer_comment: Optional[str] = None,
    ) -> Application:
        application.status = new_status.value
        if reviewer_id is not None:
            application.reviewer_id = reviewer_id
        if reviewer_comment is not None:
            application.reviewer_comment = reviewer_comment.strip() or None
        await self._commit("transition application")
        await self._session.refresh(application)
        return application
