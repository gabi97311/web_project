from typing import Any, Optional
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.activity.model import ActivityLog
from src.activity.repo import ActivityRepo
from src.activity.scheme import ActivityLogResponse, UndoResponse
from src.applications.model import Application
from src.core.exceptions import ConflictError, DomainValidationError, NotFoundError
from src.courses.model import Course
from src.lesssons.model import Lesson
from src.modules.model import Module

UNDOABLE_ACTIONS = {"update", "archive", "unarchive", "create", "transition"}


def snapshot_course(course: Course) -> dict[str, Any]:
    return {
        "title": course.title,
        "description": course.description,
        "category": course.category,
        "cover_url": course.cover_url,
        "is_published": course.is_published,
        "is_archived": course.is_archived,
    }


def snapshot_module(module: Module) -> dict[str, Any]:
    return {
        "title": module.title,
        "order_index": module.order_index,
    }


def snapshot_lesson(lesson: Lesson) -> dict[str, Any]:
    return {
        "title": lesson.title,
        "content": lesson.content,
        "video_url": lesson.video_url,
        "target_gesture": lesson.target_gesture,
        "is_interactive": lesson.is_interactive,
        "order_index": lesson.order_index,
    }


def snapshot_application(app_obj: Application) -> dict[str, Any]:
    return {
        "status": app_obj.status,
        "reviewer_comment": app_obj.reviewer_comment,
    }


def _can_undo(entry: ActivityLog) -> bool:
    if entry.undone_at is not None:
        return False
    if entry.action not in UNDOABLE_ACTIONS:
        return False
    if entry.action == "create":
        return entry.entity_type in {"course", "module", "lesson"}
    return bool(entry.before_data)


def _to_response(entry: ActivityLog) -> ActivityLogResponse:
    return ActivityLogResponse(
        id=entry.id,
        actor_id=entry.actor_id,
        actor_role=entry.actor_role,
        entity_type=entry.entity_type,
        entity_id=entry.entity_id,
        entity_title=entry.entity_title,
        action=entry.action,
        before_data=entry.before_data,
        after_data=entry.after_data,
        undone_at=entry.undone_at,
        undone_by=entry.undone_by,
        can_undo=_can_undo(entry),
        created_at=entry.created_at,
    )


class ActivityService:
    def __init__(self, repo: ActivityRepo, session: AsyncSession) -> None:
        self._repo = repo
        self._session = session

    async def record(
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
    ) -> ActivityLogResponse:
        entry = await self._repo.create(
            actor_id=actor_id,
            actor_role=actor_role,
            entity_type=entity_type,
            entity_id=entity_id,
            entity_title=entity_title,
            action=action,
            before_data=before_data,
            after_data=after_data,
        )
        return _to_response(entry)

    async def list_logs(
        self,
        *,
        entity_type: Optional[str] = None,
        action: Optional[str] = None,
        limit: int = 50,
        skip: int = 0,
    ) -> list[ActivityLogResponse]:
        rows = await self._repo.list_logs(
            entity_type=entity_type,
            action=action,
            limit=limit,
            skip=skip,
        )
        return [_to_response(r) for r in rows]

    async def undo(
        self,
        log_id: UUID,
        *,
        actor_id: UUID,
        actor_role: str,
    ) -> UndoResponse:
        entry = await self._repo.get_by_id(log_id)
        if not entry:
            raise NotFoundError("ActivityLog", log_id)
        if entry.undone_at is not None:
            raise ConflictError("This change has already been undone.")
        if not _can_undo(entry):
            raise DomainValidationError(f"Action '{entry.action}' cannot be undone.")

        model_map = {
            "course": Course,
            "module": Module,
            "lesson": Lesson,
            "application": Application,
        }
        model_cls = model_map.get(entry.entity_type)
        if model_cls is None:
            raise DomainValidationError(f"Undo is not supported for entity '{entry.entity_type}'.")

        res = await self._session.execute(select(model_cls).where(model_cls.id == entry.entity_id))
        target = res.scalar_one_or_none()
        if target is None:
            raise NotFoundError(entry.entity_type, entry.entity_id)

        current_snapshot: Optional[dict[str, Any]] = None
        restored_snapshot: Optional[dict[str, Any]] = None

        if entry.action == "create":
            if entry.entity_type == "course":
                current_snapshot = snapshot_course(target)
            elif entry.entity_type == "module":
                current_snapshot = snapshot_module(target)
            elif entry.entity_type == "lesson":
                current_snapshot = snapshot_lesson(target)
            await self._session.delete(target)
            await self._session.commit()
        else:
            before = entry.before_data or {}
            if entry.entity_type == "course":
                current_snapshot = snapshot_course(target)
                allowed_fields = {"title", "description", "category", "cover_url", "is_published", "is_archived"}
            elif entry.entity_type == "module":
                current_snapshot = snapshot_module(target)
                allowed_fields = {"title", "order_index"}
            elif entry.entity_type == "lesson":
                current_snapshot = snapshot_lesson(target)
                allowed_fields = {"title", "content", "video_url", "target_gesture", "is_interactive", "order_index"}
            else:  # application
                current_snapshot = snapshot_application(target)
                allowed_fields = {"status", "reviewer_comment"}

            for field, val in before.items():
                if field in allowed_fields:
                    setattr(target, field, val)
            await self._session.commit()
            await self._session.refresh(target)
            restored_snapshot = {k: getattr(target, k) for k in allowed_fields if hasattr(target, k)}

        await self._repo.mark_undone(entry, undone_by=actor_id)
        undo_entry = await self.record(
            actor_id=actor_id,
            actor_role=actor_role,
            entity_type=entry.entity_type,
            entity_id=entry.entity_id,
            entity_title=entry.entity_title,
            action="undo",
            before_data=current_snapshot,
            after_data=restored_snapshot,
        )
        return UndoResponse(
            message=f"Reverted {entry.action} on {entry.entity_type} '{entry.entity_title}'.",
            undone_log_id=entry.id,
            undo_entry=undo_entry,
        )
