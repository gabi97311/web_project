import uuid
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Enum as SQLEnum, Index, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from src.core.base import Base
from src.storage.scheme import FileKind, FileStatus


class Storage(Base):
    __tablename__ = "storage"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    owner_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        index=True,
        nullable=False,
    )
    kind: Mapped[FileKind] = mapped_column(
        SQLEnum(
            FileKind,
            name="file_kind_enum",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        index=True,
        nullable=False,
    )
    key: Mapped[str] = mapped_column(
        String(512),
        unique=True,
        nullable=False,
    )
    filename: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    content_type: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )
    size: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )
    status: Mapped[FileStatus] = mapped_column(
        SQLEnum(
            FileStatus,
            name="file_status_enum",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        default=FileStatus.PENDING,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    __table_args__ = (
        Index("ix_storage_status_created", "status", "created_at"),
    )

    def __repr__(self) -> str:
        return f"<Storage id={self.id} kind='{self.kind}' key='{self.key}' status='{self.status}'>"
