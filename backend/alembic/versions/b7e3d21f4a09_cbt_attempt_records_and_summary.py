"""CBT attempt question records and computed summaries

Revision ID: b7e3d21f4a09
Revises: a8f4c12d9e01
Create Date: 2026-12-27 14:00:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "b7e3d21f4a09"
down_revision: Union[str, None] = "a8f4c12d9e01"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("test_attempts") as batch_op:
        batch_op.add_column(sa.Column("test_type", sa.String(length=64), nullable=True, server_default="CUSTOM_PRACTICE"))
        batch_op.add_column(sa.Column("is_cbt_mode", sa.Boolean(), nullable=True, server_default=sa.text("0")))
        batch_op.add_column(sa.Column("submission_type", sa.String(length=32), nullable=True))
        batch_op.add_column(sa.Column("marking_scheme", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("planned_duration_seconds", sa.Integer(), nullable=True, server_default="0"))
        batch_op.add_column(sa.Column("active_time_seconds", sa.Float(), nullable=True, server_default="0"))
        batch_op.add_column(sa.Column("hidden_time_seconds", sa.Float(), nullable=True, server_default="0"))
        batch_op.add_column(sa.Column("last_question_id", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("last_heartbeat_at", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("subject_movement", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("is_qualifying", sa.Boolean(), nullable=True, server_default=sa.text("0")))

    op.create_index("ix_test_attempts_is_qualifying", "test_attempts", ["is_qualifying"])

    op.create_table(
        "attempt_question_records",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("attempt_id", sa.String(length=64), sa.ForeignKey("test_attempts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("question_id", sa.String(length=64), nullable=False),
        sa.Column("question_order", sa.Integer(), default=0),
        sa.Column("subject_id", sa.String(length=64), nullable=False),
        sa.Column("subject_name", sa.String(length=128), nullable=False),
        sa.Column("chapter_id", sa.String(length=64), default=""),
        sa.Column("chapter_name", sa.String(length=255), default=""),
        sa.Column("question_type", sa.String(length=32), default="SINGLE_CORRECT"),
        sa.Column("difficulty", sa.String(length=32), default="MEDIUM"),
        sa.Column("statement", sa.Text(), default=""),
        sa.Column("options_snapshot", sa.JSON(), nullable=True),
        sa.Column("correct_option", sa.Integer(), nullable=True),
        sa.Column("correct_options", sa.JSON(), nullable=True),
        sa.Column("numerical_answer", sa.Float(), nullable=True),
        sa.Column("numerical_tolerance", sa.Float(), default=0.05),
        sa.Column("correct_answer_display", sa.String(length=255), default=""),
        sa.Column("marks_positive", sa.Float(), default=4.0),
        sa.Column("marks_negative", sa.Float(), default=1.0),
        sa.Column("solution_steps", sa.JSON(), nullable=True),
        sa.Column("status", sa.String(length=32), default="NOT_VISITED"),
        sa.Column("selected_option", sa.Integer(), nullable=True),
        sa.Column("selected_options", sa.JSON(), nullable=True),
        sa.Column("numerical_input", sa.String(length=64), nullable=True),
        sa.Column("selected_answer_display", sa.String(length=255), default=""),
        sa.Column("total_time_seconds", sa.Float(), default=0.0),
        sa.Column("hidden_time_seconds", sa.Float(), default=0.0),
        sa.Column("visit_count", sa.Integer(), default=0),
        sa.Column("answer_changes", sa.Integer(), default=0),
        sa.Column("first_answered_offset_sec", sa.Integer(), nullable=True),
        sa.Column("last_answered_offset_sec", sa.Integer(), nullable=True),
        sa.Column("was_marked_for_review", sa.Boolean(), default=False),
        sa.Column("is_attempted", sa.Boolean(), default=False),
        sa.Column("is_correct", sa.Boolean(), default=False),
        sa.Column("outcome", sa.String(length=24), default="UNATTEMPTED"),
        sa.Column("score_awarded", sa.Float(), default=0.0),
        sa.Column("attempt_category", sa.String(length=24), default="UNATTEMPTED"),
        sa.Column("updated_at", sa.String(length=64), nullable=True),
        sa.UniqueConstraint("attempt_id", "question_id", name="uq_attempt_question"),
    )
    op.create_index("ix_attempt_question_records_attempt_id", "attempt_question_records", ["attempt_id"])
    op.create_index("ix_attempt_question_records_question_id", "attempt_question_records", ["question_id"])

    op.create_table(
        "attempt_summaries",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("attempt_id", sa.String(length=64), sa.ForeignKey("test_attempts.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("test_id", sa.String(length=64), nullable=False),
        sa.Column("test_title", sa.String(length=255), nullable=False),
        sa.Column("exam_id", sa.String(length=64), nullable=False),
        sa.Column("exam_name", sa.String(length=255), nullable=False),
        sa.Column("test_type", sa.String(length=64), nullable=False),
        sa.Column("submission_type", sa.String(length=32), nullable=False),
        sa.Column("started_at", sa.String(length=64), nullable=False),
        sa.Column("submitted_at", sa.String(length=64), nullable=False),
        sa.Column("planned_duration_seconds", sa.Integer(), default=0),
        sa.Column("elapsed_seconds", sa.Integer(), default=0),
        sa.Column("active_time_seconds", sa.Float(), default=0.0),
        sa.Column("hidden_time_seconds", sa.Float(), default=0.0),
        sa.Column("total_questions", sa.Integer(), default=0),
        sa.Column("attempted_count", sa.Integer(), default=0),
        sa.Column("correct_count", sa.Integer(), default=0),
        sa.Column("incorrect_count", sa.Integer(), default=0),
        sa.Column("unattempted_count", sa.Integer(), default=0),
        sa.Column("marked_for_review_count", sa.Integer(), default=0),
        sa.Column("not_visited_count", sa.Integer(), default=0),
        sa.Column("total_score", sa.Float(), default=0.0),
        sa.Column("max_score", sa.Float(), default=0.0),
        sa.Column("positive_score", sa.Float(), default=0.0),
        sa.Column("negative_marks_lost", sa.Float(), default=0.0),
        sa.Column("accuracy_percentage", sa.Float(), default=0.0),
        sa.Column("target_time_per_question_sec", sa.Float(), default=0.0),
        sa.Column("total_visits", sa.Integer(), default=0),
        sa.Column("total_answer_changes", sa.Integer(), default=0),
        sa.Column("marking_scheme", sa.JSON(), nullable=True),
        sa.Column("subject_breakdown", sa.JSON(), nullable=True),
        sa.Column("chapter_breakdown", sa.JSON(), nullable=True),
        sa.Column("difficulty_breakdown", sa.JSON(), nullable=True),
        sa.Column("time_quality", sa.JSON(), nullable=True),
        sa.Column("attempt_quality", sa.JSON(), nullable=True),
        sa.Column("subject_movement", sa.JSON(), nullable=True),
        sa.Column("computed_at", sa.String(length=64), nullable=False),
    )
    op.create_index("ix_attempt_summaries_attempt_id", "attempt_summaries", ["attempt_id"])
    op.create_index("ix_attempt_summaries_user_id", "attempt_summaries", ["user_id"])
    op.create_index("ix_attempt_summaries_submitted_at", "attempt_summaries", ["submitted_at"])


def downgrade() -> None:
    op.drop_table("attempt_summaries")
    op.drop_table("attempt_question_records")
    op.drop_index("ix_test_attempts_is_qualifying", table_name="test_attempts")
    with op.batch_alter_table("test_attempts") as batch_op:
        batch_op.drop_column("is_qualifying")
        batch_op.drop_column("subject_movement")
        batch_op.drop_column("last_heartbeat_at")
        batch_op.drop_column("last_question_id")
        batch_op.drop_column("hidden_time_seconds")
        batch_op.drop_column("active_time_seconds")
        batch_op.drop_column("planned_duration_seconds")
        batch_op.drop_column("marking_scheme")
        batch_op.drop_column("submission_type")
        batch_op.drop_column("is_cbt_mode")
        batch_op.drop_column("test_type")
