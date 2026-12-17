"""Add applications, practice_slots, and slot_bookings tables

Revision ID: e7a3c9f1b2d4
Revises: d9f4e1c2b8a5
Create Date: 2026-12-17 01:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "e7a3c9f1b2d4"
down_revision: Union[str, Sequence[str], None] = "d9f4e1c2b8a5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create tables for multi-stage applications and concurrent slot bookings."""
    op.create_table(
        "applications",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("applicant_name", sa.String(length=150), nullable=False),
        sa.Column("application_type", sa.String(length=50), nullable=False),
        sa.Column("course_id", sa.UUID(), nullable=True),
        sa.Column("motivation", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=30), server_default=sa.text("'submitted'"), nullable=False),
        sa.Column("reviewer_id", sa.UUID(), nullable=True),
        sa.Column("reviewer_comment", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["course_id"], ["courses.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_applications_user_id"), "applications", ["user_id"], unique=False)
    op.create_index(op.f("ix_applications_application_type"), "applications", ["application_type"], unique=False)
    op.create_index(op.f("ix_applications_course_id"), "applications", ["course_id"], unique=False)
    op.create_index(op.f("ix_applications_status"), "applications", ["status"], unique=False)

    op.create_table(
        "practice_slots",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("instructor_name", sa.String(length=120), nullable=False),
        sa.Column("location", sa.String(length=200), nullable=False),
        sa.Column("course_id", sa.UUID(), nullable=True),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("capacity", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["course_id"], ["courses.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_practice_slots_course_id"), "practice_slots", ["course_id"], unique=False)
    op.create_index(op.f("ix_practice_slots_starts_at"), "practice_slots", ["starts_at"], unique=False)

    op.create_table(
        "slot_bookings",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("slot_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("participant_name", sa.String(length=150), nullable=False),
        sa.Column("status", sa.String(length=20), server_default=sa.text("'confirmed'"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["slot_id"], ["practice_slots.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_slot_bookings_slot_id"), "slot_bookings", ["slot_id"], unique=False)
    op.create_index(op.f("ix_slot_bookings_user_id"), "slot_bookings", ["user_id"], unique=False)
    op.create_index(
        "uq_slot_bookings_active_user",
        "slot_bookings",
        ["slot_id", "user_id"],
        unique=True,
        postgresql_where=sa.text("status = 'confirmed'"),
    )


def downgrade() -> None:
    """Drop slot_bookings, practice_slots, and applications tables."""
    op.drop_index("uq_slot_bookings_active_user", table_name="slot_bookings")
    op.drop_index(op.f("ix_slot_bookings_user_id"), table_name="slot_bookings")
    op.drop_index(op.f("ix_slot_bookings_slot_id"), table_name="slot_bookings")
    op.drop_table("slot_bookings")

    op.drop_index(op.f("ix_practice_slots_starts_at"), table_name="practice_slots")
    op.drop_index(op.f("ix_practice_slots_course_id"), table_name="practice_slots")
    op.drop_table("practice_slots")

    op.drop_index(op.f("ix_applications_status"), table_name="applications")
    op.drop_index(op.f("ix_applications_course_id"), table_name="applications")
    op.drop_index(op.f("ix_applications_application_type"), table_name="applications")
    op.drop_index(op.f("ix_applications_user_id"), table_name="applications")
    op.drop_table("applications")
