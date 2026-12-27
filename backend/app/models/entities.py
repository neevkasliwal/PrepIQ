import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Integer, Float, Boolean, Text, ForeignKey, JSON, DateTime, UniqueConstraint
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

def local_now() -> datetime:
    """Return local wall-clock datetime without microseconds for clean SQLite storage."""
    return datetime.now().replace(microsecond=0)

class User(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    avatar_url = Column(String(512), default="")
    target_exam_id = Column(String(64), default="jee-main")
    exam_year = Column(Integer, default=2025)
    target_score = Column(Integer, default=260)
    preparation_stage = Column(String(64), default="Advanced")
    selected_subjects = Column(JSON, default=lambda: ["sub-phy", "sub-chem", "sub-math"])
    daily_goal_questions = Column(Integer, default=25)
    daily_completed_questions = Column(Integer, default=0)
    joined_date = Column(String(64), default=lambda: local_now().strftime("%Y-%m-%d"))
    created_at = Column(DateTime, default=local_now)

    # Relationships
    attempts = relationship("TestAttempt", back_populates="user", cascade="all, delete-orphan")
    documents = relationship("Document", back_populates="user", cascade="all, delete-orphan")
    bookmarks = relationship("Bookmark", back_populates="user", cascade="all, delete-orphan")
    notebooks = relationship("Notebook", back_populates="user", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="user", cascade="all, delete-orphan")


class Exam(Base):
    __tablename__ = "exams"

    id = Column(String(64), primary_key=True)  # e.g. "jee-main", "jee-adv"
    name = Column(String(255), nullable=False)
    abbreviation = Column(String(64), nullable=False)
    current_year = Column(Integer, default=2025)
    conducting_authority = Column(String(255), nullable=False)
    duration_minutes = Column(Integer, default=180)
    total_marks = Column(Integer, default=300)
    total_questions = Column(Integer, default=90)
    allows_section_switching = Column(Boolean, default=True)
    numerical_tolerance = Column(Float, default=0.05)
    is_verified_pattern = Column(Boolean, default=True)
    available_years = Column(JSON, default=list)
    instructions = Column(JSON, default=list)
    subjects_config = Column(JSON, default=list)  # Full subject and section marking configurations


class Subject(Base):
    __tablename__ = "subjects"

    id = Column(String(64), primary_key=True)  # e.g. "sub-phy"
    exam_id = Column(String(64), ForeignKey("exams.id"), nullable=False)
    canonical_subject_id = Column(String(64), nullable=True, index=True)
    name = Column(String(255), nullable=False)
    slug = Column(String(64), nullable=False)
    color = Column(String(32), default="#3b82f6")
    icon_name = Column(String(64), default="BookOpen")

    chapters = relationship("Chapter", back_populates="subject", cascade="all, delete-orphan")


class DocumentSubject(Base):
    __tablename__ = "document_subjects"

    id = Column(String(64), primary_key=True)  # e.g. "physics", "chemistry", "mathematics", "biology", "gate-algorithms"
    name = Column(String(255), nullable=False)
    slug = Column(String(64), nullable=False)
    compatible_exam_ids = Column(JSON, default=list)


class ExaminationSubjectMapping(Base):
    __tablename__ = "examination_subject_mappings"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    exam_id = Column(String(64), ForeignKey("exams.id"), nullable=False, index=True)
    subject_id = Column(String(64), nullable=False, index=True)
    canonical_subject_id = Column(String(64), ForeignKey("document_subjects.id"), nullable=False, index=True)
    is_supported = Column(Boolean, default=True)


class Chapter(Base):
    __tablename__ = "chapters"

    id = Column(String(64), primary_key=True)  # e.g. "chap-lom"
    subject_id = Column(String(64), ForeignKey("subjects.id"), nullable=False)
    exam_id = Column(String(64), ForeignKey("exams.id"), nullable=False)
    name = Column(String(255), nullable=False)
    order = Column(Integer, default=1)
    total_pyqs = Column(Integer, default=0)
    average_weightage_percent = Column(Float, default=5.0)

    subject = relationship("Subject", back_populates="chapters")
    topics = relationship("Topic", back_populates="chapter", cascade="all, delete-orphan")


class Topic(Base):
    __tablename__ = "topics"

    id = Column(String(64), primary_key=True)  # e.g. "top-friction"
    chapter_id = Column(String(64), ForeignKey("chapters.id"), nullable=False)
    name = Column(String(255), nullable=False)
    importance = Column(String(32), default="HIGH")

    chapter = relationship("Chapter", back_populates="topics")


class Question(Base):
    __tablename__ = "questions"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    exam_id = Column(String(64), ForeignKey("exams.id"), nullable=False)
    subject_id = Column(String(64), ForeignKey("subjects.id"), nullable=False)
    chapter_id = Column(String(64), ForeignKey("chapters.id"), nullable=False)
    topic_id = Column(String(64), nullable=True)
    question_type = Column(String(64), default="SINGLE_CORRECT")  # SINGLE_CORRECT, MULTIPLE_CORRECT, NUMERICAL
    difficulty = Column(String(32), default="MEDIUM")  # EASY, MEDIUM, HARD
    statement = Column(Text, nullable=False)
    statement_latex = Column(Text, nullable=True)
    options = Column(JSON, default=list)  # list of {id, index, label, text, textLatex, isCorrect}
    correct_option = Column(Integer, nullable=True)
    correct_options = Column(JSON, nullable=True)  # for MSQ
    numerical_answer = Column(Float, nullable=True)
    numerical_range = Column(JSON, nullable=True)  # [min, max]
    step_by_step_solution = Column(JSON, default=list)
    explanation_latex = Column(Text, nullable=True)
    provenance = Column(String(64), default="ORIGINAL_PYQ")  # ORIGINAL_PYQ, GENERATED_SIMILAR, etc.
    source = Column(String(16), nullable=False, default="pyq", index=True)  # "pyq" or "ai"
    source_url = Column(String(512), nullable=True)
    parent_pyq_id = Column(String(64), nullable=True)
    source_document_id = Column(String(64), nullable=True)
    source_page = Column(Integer, nullable=True)
    year = Column(Integer, nullable=True)
    session_or_shift = Column(String(128), nullable=True)
    source_paper_name = Column(String(255), nullable=True)
    source_reference = Column(String(255), nullable=True)
    answer_key_reference = Column(String(255), nullable=True)
    verification_status = Column(String(32), default="VERIFIED")
    bookmarked = Column(Boolean, default=False)
    is_demonstration_sample = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Document(Base):
    __tablename__ = "documents"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(512), nullable=True)
    sha256_hash = Column(String(128), nullable=True, index=True)
    file_size = Column(String(64), default="0 MB")
    file_size_bytes = Column(Integer, default=0)
    uploaded_at = Column(String(64), default=lambda: local_now().isoformat())
    status = Column(String(32), default="COMPLETED")  # UPLOADING, PROCESSING, COMPLETED, FAILED
    processing_progress = Column(Integer, default=100)
    exam_id = Column(String(64), default="jee-main")  # Exam active during initial upload
    subject_id = Column(String(64), default="sub-phy")
    canonical_subject_id = Column(String(64), default="physics", index=True)
    compatible_exam_ids = Column(JSON, default=list)
    extracted_chapters = Column(JSON, default=list)
    extracted_topics = Column(JSON, default=list)
    page_count = Column(Integer, default=0)
    ocr_used = Column(Boolean, default=False)
    error_message = Column(Text, nullable=True)
    source_notes = Column(Text, nullable=True)
    is_demo_sample = Column(Boolean, default=False)

    user = relationship("User", back_populates="documents")
    chapter_rows = relationship("DocumentChapter", back_populates="document", cascade="all, delete-orphan")
    topic_rows = relationship("DocumentTopic", back_populates="document", cascade="all, delete-orphan")
    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")


UploadedDocument = Document


class DocumentChapter(Base):
    __tablename__ = "document_chapters"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    document_id = Column(String(64), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    order_index = Column(Integer, default=1)
    title = Column(String(255), nullable=False)
    topic_count = Column(Integer, default=0)
    key_concepts = Column(JSON, default=list)
    page_start = Column(Integer, default=1)
    page_end = Column(Integer, default=1)
    estimated_questions = Column(Integer, default=10)

    document = relationship("Document", back_populates="chapter_rows")
    topics = relationship("DocumentTopic", back_populates="chapter", cascade="all, delete-orphan")


class DocumentTopic(Base):
    __tablename__ = "document_topics"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    document_id = Column(String(64), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    chapter_id = Column(String(64), ForeignKey("document_chapters.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    page_number = Column(Integer, default=1)

    document = relationship("Document", back_populates="topic_rows")
    chapter = relationship("DocumentChapter", back_populates="topics")


class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    document_id = Column(String(64), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    canonical_subject_id = Column(String(64), nullable=False, index=True)
    chapter_id = Column(String(64), nullable=True, index=True)
    chapter_title = Column(String(255), default="")
    topic_id = Column(String(64), nullable=True, index=True)
    topic_name = Column(String(255), default="")
    page_number = Column(Integer, default=1)
    chunk_index = Column(Integer, default=0)
    text = Column(Text, nullable=False)
    is_mcq_block = Column(Boolean, default=False)
    embedding = Column(JSON, nullable=True)  # 384-dim dense vector from BAAI/bge-small-en-v1.5

    document = relationship("Document", back_populates="chunks")


class GeneratedQuestion(Base):
    __tablename__ = "generated_questions"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=True, index=True)
    exam_id = Column(String(64), nullable=False, index=True)
    subject_id = Column(String(64), nullable=False, index=True)
    canonical_subject_id = Column(String(64), nullable=False, index=True)
    document_id = Column(String(64), ForeignKey("documents.id", ondelete="SET NULL"), nullable=True, index=True)
    chapter_id = Column(String(64), nullable=True)
    chapter_name = Column(String(255), default="")
    topic_id = Column(String(64), nullable=True)
    topic_name = Column(String(255), default="")
    question_type = Column(String(32), default="SINGLE_CORRECT")  # SINGLE_CORRECT | MULTIPLE_CORRECT
    difficulty = Column(String(32), default="MEDIUM")
    statement = Column(Text, nullable=False)
    correct_option = Column(Integer, nullable=True)
    correct_options = Column(JSON, default=list)
    explanation = Column(JSON, default=list)
    source_type = Column(String(32), nullable=False)  # MATERIAL_EXTRACTED | MATERIAL_ADAPTED | AI_GENERATED
    source_reference = Column(String(255), default="")
    source_page = Column(Integer, nullable=True)
    source_chunk_id = Column(String(64), nullable=True)
    validation_status = Column(String(32), default="VERIFIED")
    created_at = Column(DateTime, default=local_now)

    options_rel = relationship("QuestionOption", back_populates="question", cascade="all, delete-orphan")
    attempts_rel = relationship("QuestionAttempt", back_populates="question", cascade="all, delete-orphan")


class QuestionOption(Base):
    __tablename__ = "question_options"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    question_id = Column(String(64), ForeignKey("generated_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    option_index = Column(Integer, nullable=False)
    label = Column(String(8), nullable=False)
    text = Column(Text, nullable=False)
    is_correct = Column(Boolean, default=False)

    question = relationship("GeneratedQuestion", back_populates="options_rel")


class QuestionAttempt(Base):
    __tablename__ = "question_attempts"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=True, index=True)
    question_id = Column(String(64), ForeignKey("generated_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    exam_id = Column(String(64), nullable=False)
    selected_option = Column(Integer, nullable=True)
    selected_options = Column(JSON, default=list)
    is_correct = Column(Boolean, default=False)
    attempted_at = Column(DateTime, default=local_now)

    question = relationship("GeneratedQuestion", back_populates="attempts_rel")


class Test(Base):
    __tablename__ = "tests"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    title = Column(String(255), nullable=False)
    exam_id = Column(String(64), ForeignKey("exams.id"), nullable=False)
    test_type = Column(String(64), default="CUSTOM_PRACTICE")  # FULL_LENGTH, CHAPTER_WISE, PYQ_PAPER
    duration_minutes = Column(Integer, default=180)
    total_marks = Column(Integer, default=300)
    questions = Column(JSON, default=list)  # Stored full question definitions
    subject_ids = Column(JSON, default=list)
    chapter_ids = Column(JSON, default=list)
    description = Column(Text, default="")
    created_at = Column(String(64), default=lambda: datetime.now(timezone.utc).isoformat())
    is_default_mock = Column(Boolean, default=False)

    attempts = relationship("TestAttempt", back_populates="test", cascade="all, delete-orphan")


class TestAttempt(Base):
    __tablename__ = "test_attempts"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=False)
    test_id = Column(String(64), ForeignKey("tests.id"), nullable=False)
    test_title = Column(String(255), nullable=False)
    test_type = Column(String(64), default="CUSTOM_PRACTICE")  # FULL_LENGTH, PYQ_PAPER, CHAPTER_WISE, CUSTOM_PRACTICE
    exam_id = Column(String(64), nullable=False)
    is_cbt_mode = Column(Boolean, default=True)
    submission_type = Column(String(32), nullable=True)  # MANUAL | TIMER_EXPIRY
    marking_scheme = Column(JSON, default=dict)  # Snapshot of exam marking rules at start
    started_at = Column(String(64), nullable=False)
    submitted_at = Column(String(64), nullable=False)
    planned_duration_seconds = Column(Integer, default=0)
    duration_seconds = Column(Integer, default=0)
    active_time_seconds = Column(Float, default=0.0)
    hidden_time_seconds = Column(Float, default=0.0)
    last_question_id = Column(String(64), nullable=True)
    last_heartbeat_at = Column(String(64), nullable=True)
    subject_movement = Column(JSON, default=list)
    total_questions = Column(Integer, default=0)
    attempted_count = Column(Integer, default=0)
    correct_count = Column(Integer, default=0)
    incorrect_count = Column(Integer, default=0)
    unattempted_count = Column(Integer, default=0)
    marked_for_review_count = Column(Integer, default=0)
    total_score = Column(Float, default=0.0)
    max_score = Column(Float, default=300.0)
    accuracy_percentage = Column(Float, default=0.0)
    responses = Column(JSON, default=dict)  # Record<questionId, QuestionResponse>
    subject_wise_score = Column(JSON, default=dict)
    is_submitted = Column(Boolean, default=True)
    is_qualifying = Column(Boolean, default=False, index=True)

    user = relationship("User", back_populates="attempts")
    test = relationship("Test", back_populates="attempts")
    question_records = relationship(
        "AttemptQuestionRecord",
        back_populates="attempt",
        cascade="all, delete-orphan",
    )
    summary = relationship(
        "AttemptSummary",
        back_populates="attempt",
        uselist=False,
        cascade="all, delete-orphan",
    )


class AttemptQuestionRecord(Base):
    """
    Immutable raw per-question record for a CBT test attempt.
    Stores both the captured student interaction telemetry AND a snapshot of
    the question's key, marks, subject, chapter, difficulty, and solution so
    later question edits never alter historical attempt results.
    """
    __tablename__ = "attempt_question_records"
    __table_args__ = (
        UniqueConstraint("attempt_id", "question_id", name="uq_attempt_question"),
    )

    id = Column(String(64), primary_key=True, default=generate_uuid)
    attempt_id = Column(String(64), ForeignKey("test_attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(String(64), nullable=False, index=True)
    question_order = Column(Integer, default=0)

    # Snapshotted question metadata (immune to later edits)
    subject_id = Column(String(64), nullable=False)
    subject_name = Column(String(128), nullable=False)
    chapter_id = Column(String(64), default="")
    chapter_name = Column(String(255), default="")
    question_type = Column(String(32), default="SINGLE_CORRECT")
    difficulty = Column(String(32), default="MEDIUM")
    statement = Column(Text, default="")
    options_snapshot = Column(JSON, default=list)
    correct_option = Column(Integer, nullable=True)
    correct_options = Column(JSON, nullable=True)
    numerical_answer = Column(Float, nullable=True)
    numerical_tolerance = Column(Float, default=0.05)
    correct_answer_display = Column(String(255), default="")
    marks_positive = Column(Float, default=4.0)
    marks_negative = Column(Float, default=1.0)
    solution_steps = Column(JSON, default=list)

    # Captured student interaction telemetry
    status = Column(String(32), default="NOT_VISITED")  # NOT_VISITED | NOT_ANSWERED | ANSWERED | MARKED_FOR_REVIEW | ANSWERED_AND_MARKED
    selected_option = Column(Integer, nullable=True)
    selected_options = Column(JSON, nullable=True)
    numerical_input = Column(String(64), nullable=True)
    selected_answer_display = Column(String(255), default="")
    total_time_seconds = Column(Float, default=0.0)
    hidden_time_seconds = Column(Float, default=0.0)
    visit_count = Column(Integer, default=0)
    answer_changes = Column(Integer, default=0)
    first_answered_offset_sec = Column(Integer, nullable=True)
    last_answered_offset_sec = Column(Integer, nullable=True)
    was_marked_for_review = Column(Boolean, default=False)

    # Evaluated outcome (computed once on submission from snapshot)
    is_attempted = Column(Boolean, default=False)
    is_correct = Column(Boolean, default=False)
    outcome = Column(String(24), default="UNATTEMPTED")  # CORRECT | INCORRECT | UNATTEMPTED
    score_awarded = Column(Float, default=0.0)
    attempt_category = Column(String(24), default="UNATTEMPTED")  # PERFECT | CONFUSED | OVERTIME | WASTED | FAST_INCORRECT | UNATTEMPTED
    updated_at = Column(String(64), nullable=True)

    attempt = relationship("TestAttempt", back_populates="question_records")


class AttemptSummary(Base):
    """
    Computed analytics summary for a submitted attempt, stored separately from
    raw per-question records and linked by unique attempt_id.
    """
    __tablename__ = "attempt_summaries"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    attempt_id = Column(String(64), ForeignKey("test_attempts.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    test_id = Column(String(64), nullable=False)
    test_title = Column(String(255), nullable=False)
    exam_id = Column(String(64), nullable=False)
    exam_name = Column(String(255), nullable=False)
    test_type = Column(String(64), nullable=False)
    submission_type = Column(String(32), nullable=False)  # MANUAL | TIMER_EXPIRY
    started_at = Column(String(64), nullable=False)
    submitted_at = Column(String(64), nullable=False, index=True)
    planned_duration_seconds = Column(Integer, default=0)
    elapsed_seconds = Column(Integer, default=0)
    active_time_seconds = Column(Float, default=0.0)
    hidden_time_seconds = Column(Float, default=0.0)
    total_questions = Column(Integer, default=0)
    attempted_count = Column(Integer, default=0)
    correct_count = Column(Integer, default=0)
    incorrect_count = Column(Integer, default=0)
    unattempted_count = Column(Integer, default=0)
    marked_for_review_count = Column(Integer, default=0)
    not_visited_count = Column(Integer, default=0)
    total_score = Column(Float, default=0.0)
    max_score = Column(Float, default=0.0)
    positive_score = Column(Float, default=0.0)
    negative_marks_lost = Column(Float, default=0.0)
    accuracy_percentage = Column(Float, default=0.0)
    target_time_per_question_sec = Column(Float, default=0.0)
    total_visits = Column(Integer, default=0)
    total_answer_changes = Column(Integer, default=0)
    marking_scheme = Column(JSON, default=dict)
    subject_breakdown = Column(JSON, default=list)
    chapter_breakdown = Column(JSON, default=list)
    difficulty_breakdown = Column(JSON, default=dict)
    time_quality = Column(JSON, default=dict)
    attempt_quality = Column(JSON, default=dict)
    subject_movement = Column(JSON, default=list)
    computed_at = Column(String(64), nullable=False)

    attempt = relationship("TestAttempt", back_populates="summary")


class Notebook(Base):
    __tablename__ = "notebooks"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, default="")
    color = Column(String(32), default="#3b82f6")
    item_count = Column(Integer, default=0)
    created_at = Column(String(64), default=lambda: datetime.now(timezone.utc).isoformat())

    user = relationship("User", back_populates="notebooks")
    bookmarks = relationship("Bookmark", back_populates="notebook", cascade="all, delete-orphan")


class Bookmark(Base):
    __tablename__ = "bookmarks"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=False)
    question_id = Column(String(64), ForeignKey("questions.id"), nullable=False)
    notebook_id = Column(String(64), ForeignKey("notebooks.id"), nullable=False)
    saved_at = Column(String(64), default=lambda: datetime.now(timezone.utc).isoformat())
    notes = Column(Text, nullable=True)

    user = relationship("User", back_populates="bookmarks")
    notebook = relationship("Notebook", back_populates="bookmarks")


class FormulaCard(Base):
    __tablename__ = "formula_cards"

    id = Column(String(64), primary_key=True)
    name = Column(String(255), nullable=False)
    formula_latex = Column(Text, nullable=False)
    explanation = Column(Text, nullable=False)
    variable_definitions = Column(JSON, default=list)  # list of {symbol, meaning}
    subject_id = Column(String(64), nullable=False)
    chapter_id = Column(String(64), nullable=False)
    topic_id = Column(String(64), nullable=False)
    related_question_ids = Column(JSON, default=list)
    is_bookmarked = Column(Boolean, default=False)


class ExamReference(Base):
    __tablename__ = "exam_references"

    id = Column(String(64), primary_key=True)
    title = Column(String(255), nullable=False)
    exam_id = Column(String(64), nullable=False)
    year = Column(Integer, default=2025)
    source_organization = Column(String(255), nullable=False)
    source_type = Column(String(64), nullable=False)
    official_url = Column(String(512), nullable=False)
    verified_date = Column(String(64), default="2025-01-15")
    subject_id = Column(String(64), nullable=True)
    chapter_id = Column(String(64), nullable=True)
    description = Column(Text, default="")
    is_official = Column(Boolean, default=True)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=True)
    sender = Column(String(32), default="user")  # "user" | "assistant"
    content = Column(Text, nullable=False)
    timestamp = Column(String(64), default="Just now")
    suggested_prompts = Column(JSON, default=list)
    suggested_actions = Column(JSON, default=list)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="chat_messages")

class AuthActivity(Base):
    __tablename__ = "auth_activity"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=True)
    event_type = Column(String(32), nullable=False)  # "REGISTER" | "LOGIN"
    status = Column(String(32), nullable=False)      # "SUCCESS" | "FAILED"
    name = Column(String(120), default="")
    email = Column(String(255), nullable=False)
    target_exam_id = Column(String(64), default="")
    created_at = Column(DateTime, default=local_now)
