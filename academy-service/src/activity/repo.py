from datetime import datetime, timezone
from typing import Any, Optional, Sequence
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.activity.model import ActivityLog
from src.core.repo import BaseRepo


class ActivityRepo(BaseRepo):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def create(
        self,
        *,
        actor_id: UUID,
        actor_role: str,
        entity_type: str,
        entity_id: UUID,
        entity_title: str,
        action: str,
        before_data: Optional[dict[str, Any]] = None,
        after_data: Optional[dict[str, Any]] = None,
    ) -> ActivityLog:
        entry = ActivityLog(
            actor_id=actor_id,
            actor_role=actor_role,
            entity_type=entity_type,
            entity_id=entity_id,
            entity_title=entity_title[:255],
            action=action,
            before_data=before_data,
            after_data=after_data,
        )
        self._session.add(entry)
        await self._commit("create activity log")
        await self._session.refresh(entry)
        return entry

    async def get_by_id(self, log_id: UUID) -> Optional[ActivityLog]:
        res = await self._session.execute(select(ActivityLog).where(ActivityLog.id == log_id))
        return res.scalar_one_or_none()

    async def list_logs(
        self,
        *,
        entity_type: Optional[str] = None,
        action: Optional[str] = None,
        limit: int = 50,
        skip: int = 0,
    ) -> Sequence[ActivityLog]:
        stmt = select(ActivityLog)
        if entity_type:
            stmt = stmt.where(ActivityLog.entity_type == entity_type)
        if action:
            stmt = stmt.where(ActivityLog.action == action)
        stmt = stmt.order_by(ActivityLog.created_at.desc()).offset(skip).limit(limit)
        res = await self._session.execute(stmt)
        return res.scalars().all()

    async def mark_undone(self, entry: ActivityLog, undone_by: UUID) -> ActivityLog:
        entry.undone_at = datetime.now(timezone.utc)
        entry.undone_by = undone_by
        await self._commit("mark activity undone")
        await self._session.refresh(entry)
        return entry
