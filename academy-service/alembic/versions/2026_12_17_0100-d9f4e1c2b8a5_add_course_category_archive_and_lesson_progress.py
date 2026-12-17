"""Add course category, archive flag, and lesson_progress table

Revision ID: d9f4e1c2b8a5
Revises: b4d8e2f1c7a3
Create Date: 2026-12-17 01:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "d9f4e1c2b8a5"
down_revision: Union[str, Sequence[str], None] = "b4d8e2f1c7a3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add category & is_archived to courses and create lesson_progress table."""
    op.add_column(
        "courses",
        sa.Column("category", sa.String(length=50), server_default=sa.text("'basics'"), nullable=False),
    )
    op.add_column(
        "courses",
        sa.Column("is_archived", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.create_index(op.f("ix_courses_category"), "courses", ["category"], unique=False)
    op.create_index(op.f("ix_courses_is_archived"), "courses", ["is_archived"], unique=False)

    op.create_table(
        "lesson_progress",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("lesson_id", sa.Uuid(), nullable=False),
        sa.Column(
            "completed_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["lesson_id"], ["lessons.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "lesson_id"),
    )
    op.create_index(
        "ix_lesson_progress_user_completed",
        "lesson_progress",
        ["user_id", "completed_at"],
        unique=False,
    )


def downgrade() -> None:
    """Drop lesson_progress table and remove course category/archive columns."""
    op.drop_index("ix_lesson_progress_user_completed", table_name="lesson_progress")
    op.drop_table("lesson_progress")
    op.drop_index(op.f("ix_courses_is_archived"), table_name="courses")
    op.drop_index(op.f("ix_courses_category"), table_name="courses")
    op.drop_column("courses", "is_archived")
    op.drop_column("courses", "category")
