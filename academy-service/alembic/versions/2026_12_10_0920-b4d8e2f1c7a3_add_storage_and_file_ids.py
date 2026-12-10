"""Add storage table and file_id references on courses, lessons, lesson_media

Revision ID: b4d8e2f1c7a3
Revises: a3c41d7e5b92
Create Date: 2026-12-10 09:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "b4d8e2f1c7a3"
down_revision: Union[str, Sequence[str], None] = "a3c41d7e5b92"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


file_kind_enum = sa.Enum("video", "image", name="file_kind_enum")
file_status_enum = sa.Enum("pending", "ready", name="file_status_enum")


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "storage",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("owner_id", sa.UUID(), nullable=False),
        sa.Column("kind", file_kind_enum, nullable=False),
        sa.Column("key", sa.String(length=512), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("size", sa.BigInteger(), nullable=False),
        sa.Column("status", file_status_enum, nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("key"),
    )
    op.create_index(op.f("ix_storage_owner_id"), "storage", ["owner_id"], unique=False)
    op.create_index(op.f("ix_storage_kind"), "storage", ["kind"], unique=False)
    op.create_index("ix_storage_status_created", "storage", ["status", "created_at"], unique=False)

    op.add_column("courses", sa.Column("cover_file_id", sa.UUID(), nullable=True))
    op.create_index(op.f("ix_courses_cover_file_id"), "courses", ["cover_file_id"], unique=False)
    op.create_foreign_key(
        "fk_courses_cover_file_id_storage",
        "courses",
        "storage",
        ["cover_file_id"],
        ["id"],
        ondelete="SET NULL",
    )

    op.add_column("lessons", sa.Column("video_file_id", sa.UUID(), nullable=True))
    op.create_index(op.f("ix_lessons_video_file_id"), "lessons", ["video_file_id"], unique=False)
    op.create_foreign_key(
        "fk_lessons_video_file_id_storage",
        "lessons",
        "storage",
        ["video_file_id"],
        ["id"],
        ondelete="SET NULL",
    )

    op.add_column("lesson_media", sa.Column("file_id", sa.UUID(), nullable=True))
    op.alter_column(
        "lesson_media",
        "media_url",
        existing_type=sa.String(length=512),
        nullable=True,
    )
    op.create_index(op.f("ix_lesson_media_file_id"), "lesson_media", ["file_id"], unique=False)
    op.create_foreign_key(
        "fk_lesson_media_file_id_storage",
        "lesson_media",
        "storage",
        ["file_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint("fk_lesson_media_file_id_storage", "lesson_media", type_="foreignkey")
    op.drop_index(op.f("ix_lesson_media_file_id"), table_name="lesson_media")
    op.alter_column(
        "lesson_media",
        "media_url",
        existing_type=sa.String(length=512),
        nullable=False,
    )
    op.drop_column("lesson_media", "file_id")

    op.drop_constraint("fk_lessons_video_file_id_storage", "lessons", type_="foreignkey")
    op.drop_index(op.f("ix_lessons_video_file_id"), table_name="lessons")
    op.drop_column("lessons", "video_file_id")

    op.drop_constraint("fk_courses_cover_file_id_storage", "courses", type_="foreignkey")
    op.drop_index(op.f("ix_courses_cover_file_id"), table_name="courses")
    op.drop_column("courses", "cover_file_id")

    op.drop_index("ix_storage_status_created", table_name="storage")
    op.drop_index(op.f("ix_storage_kind"), table_name="storage")
    op.drop_index(op.f("ix_storage_owner_id"), table_name="storage")
    op.drop_table("storage")

    file_status_enum.drop(op.get_bind(), checkfirst=True)
    file_kind_enum.drop(op.get_bind(), checkfirst=True)
