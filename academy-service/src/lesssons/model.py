import uuid
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.base import Base

if TYPE_CHECKING:
    from src.modules.model import Module


class Lesson(Base):
    __tablename__ = "lessons"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    module_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("modules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )
    content: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True,
    )
    video_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("storage.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    video_url: Mapped[Optional[str]] = mapped_column(
        String(512),
        nullable=True,
    )
    target_gesture: Mapped[Optional[str]] = mapped_column(
        String(100),
        nullable=True,
    )
    is_interactive: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    order_index: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    module: Mapped["Module"] = relationship(
        "Module",
        back_populates="lessons",
    )
    media: Mapped[list["LessonMedia"]] = relationship(
        "LessonMedia",
        back_populates="lesson",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def __repr__(self) -> str:
        return f"<Lesson id={self.id} title='{self.title}' interactive={self.is_interactive}>"


class LessonMedia(Base):
    __tablename__ = "lesson_media"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    lesson_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("lessons.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    media_type: Mapped[str] = mapped_column(
        String(50),
        default="image",
        nullable=False,
    )
    file_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("storage.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    media_url: Mapped[Optional[str]] = mapped_column(
        String(512),
        nullable=True,
    )

    lesson: Mapped["Lesson"] = relationship(
        "Lesson",
        back_populates="media",
    )

    def __repr__(self) -> str:
        return f"<LessonMedia id={self.id} lesson_id={self.lesson_id} type='{self.media_type}'>"
