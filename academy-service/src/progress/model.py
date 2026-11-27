from uuid import UUID
from datetime import datetime

from sqlalchemy import Uuid, DateTime, ForeignKey, func
from sqlalchemy.orm import mapped_column, Mapped

from src.core.base import Base

class LessonProgress(Base):
    __tablename__ = "lesson_progress"

    user_id: Mapped[UUID] = mapped_column(
        Uuid,
        primary_key=True,
    )
    lesson_id: Mapped[UUID] = mapped_column(
        Uuid,
        ForeignKey("lessons.id", ondelete="CASCADE"),
        primary_key=True,
    )
    completed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )