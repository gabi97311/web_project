from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ActivityLogResponse(BaseModel):
    id: UUID
    actor_id: UUID
    actor_role: str
    entity_type: str
    entity_id: UUID
    entity_title: str
    action: str
    before_data: Optional[dict[str, Any]] = None
    after_data: Optional[dict[str, Any]] = None
    undone_at: Optional[datetime] = None
    undone_by: Optional[UUID] = None
    can_undo: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UndoResponse(BaseModel):
    message: str
    undone_log_id: UUID
    undo_entry: ActivityLogResponse
