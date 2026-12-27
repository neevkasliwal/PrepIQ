import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any, Tuple
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from fastapi import HTTPException

from backend.app.core.exam_profiles import CANONICAL_SUBJECTS, EXAM_PROFILES
from backend.app.models.entities import (
    AttemptQuestionRecord,
    AttemptSummary,
    Chapter,
    Exam,
    Subject,
    Test,
    TestAttempt,
    User,
)
from backend.app.schemas.entities import (
    ProtectedQuestionSchema,
    QuestionOptionSchema,
    QuestionResponseSchema,
    SaveResponseRequest,
    SubjectScoreSchema,
    SubmitAttemptRequest,
    TestAttemptSchema,
)
from backend.app.services.scoring_service import EXAM_MARKING_RULES

QUALIFYING_TEST_TYPES = {"FULL_LENGTH", "PYQ_PAPER"}
QUALIFYING_SUBMISSION_TYPES = {"MANUAL", "TIMER_EXPIRY", "VIOLATION_AUTO_SUBMIT"}

_SUBJECT_PALETTE = ["#C8E89E", "#FFD47C", "#ACC8DC", "#E6B8D4", "#F4B183", "#A9D18E"]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_iso(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        normalized = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def _get_question_marking(exam_id: str, subject_id: str) -> Tuple[float, float, float]:
    rule = EXAM_MARKING_RULES.get(exam_id, {"positive": 4.0, "negative": 1.0, "tolerance": 0.05})
    positive = float(rule["positive"])
    negative = float(rule["negative"])
    tolerance = float(rule.get("tolerance", 0.05))
    if exam_id == "mht-cet" and (subject_id == "sub-math" or "math" in (subject_id or "").lower()):
        positive = 2.0
    return positive, negative, tolerance


def _build_marking_scheme_snapshot(exam_id: str, subject_ids: List[str]) -> Dict[str, Any]:
    rule = EXAM_MARKING_RULES.get(exam_id, {"positive": 4.0, "negative": 1.0, "tolerance": 0.05})
    overrides: Dict[str, Dict[str, float]] = {}
    for sid in subject_ids or []:
        pos, neg, tol = _get_question_marking(exam_id, sid)
        if pos != float(rule["positive"]) or neg != float(rule["negative"]):
            overrides[sid] = {"positive": pos, "negative": neg, "tolerance": tol}
    return {
        "examId": exam_id,
        "positive": float(rule["positive"]),
        "negative": float(rule["negative"]),
        "tolerance": float(rule.get("tolerance", 0.05)),
        "subjectOverrides": overrides,
    }


def _resolve_subject_meta(db: Session, subject_id: str) -> Tuple[str, str]:
    sub = db.query(Subject).filter(Subject.id == subject_id).first()
    if sub:
        return sub.name, sub.color or "#ACC8DC"
    low = (subject_id or "").lower()
    if "phy" in low:
        return "Physics", "#C8E89E"
    if "chem" in low:
        return "Chemistry", "#FFD47C"
    if "math" in low:
        return "Mathematics", "#ACC8DC"
    if "bio" in low:
        return "Biology", "#C8E89E"
    for meta in CANONICAL_SUBJECTS.values():
        if subject_id in (meta.get("exam_subject_ids") or {}).values():
            return meta["name"], meta.get("color", "#ACC8DC")
    return subject_id or "General", "#ACC8DC"


def _resolve_chapter_name(db: Session, chapter_id: str, q_dict: Dict[str, Any]) -> str:
    if q_dict.get("chapterName"):
        return str(q_dict["chapterName"])
    if chapter_id:
        chap = db.query(Chapter).filter(Chapter.id == chapter_id).first()
        if chap:
            return chap.name
    return chapter_id or "General"


def _format_correct_answer(q_dict: Dict[str, Any]) -> str:
    q_type = (q_dict.get("questionType") or "SINGLE_CORRECT").upper()
    options = q_dict.get("options") or []
    opt_by_idx = {o.get("index", idx): o for idx, o in enumerate(options)}
    if q_type == "NUMERICAL" or q_type == "INTEGER":
        val = q_dict.get("numericalAnswer")
        return str(val) if val is not None else "—"
    if q_type == "MULTIPLE_CORRECT":
        idxs = q_dict.get("correctOptions") or []
        labels = []
        for i in idxs:
            o = opt_by_idx.get(i)
            labels.append(o.get("label", chr(65 + int(i))) if o else chr(65 + int(i)))
        return ", ".join(labels) if labels else "—"
    co = q_dict.get("correctOption")
    if co is None:
        return "—"
    o = opt_by_idx.get(co)
    if o:
        lbl = o.get("label", chr(65 + int(co)))
        return f"Option {lbl}"
    return f"Option {chr(65 + int(co))}"


def _format_selected_answer(
    q_type: str,
    options_snapshot: List[Dict[str, Any]],
    selected_option: Optional[int],
    selected_options: Optional[List[int]],
    numerical_input: Optional[str],
) -> str:
    opt_by_idx = {o.get("index", idx): o for idx, o in enumerate(options_snapshot or [])}
    qt = (q_type or "SINGLE_CORRECT").upper()
    if qt in ("NUMERICAL", "INTEGER"):
        return str(numerical_input).strip() if numerical_input and str(numerical_input).strip() != "" else "Unattempted"
    if qt == "MULTIPLE_CORRECT":
        if not selected_options:
            return "Unattempted"
        labels = [
            opt_by_idx[i].get("label", chr(65 + int(i))) if i in opt_by_idx else chr(65 + int(i))
            for i in sorted(set(selected_options))
        ]
        return ", ".join(labels)
    if selected_option is None:
        return "Unattempted"
    o = opt_by_idx.get(selected_option)
    lbl = o.get("label", chr(65 + int(selected_option))) if o else chr(65 + int(selected_option))
    return f"Option {lbl}"


def _normalize_difficulty(diff: Optional[str]) -> str:
    d = (diff or "MEDIUM").upper()
    if d == "EASY":
        return "EASY"
    if d in ("HARD", "TOUGH"):
        return "TOUGH"
    return "MODERATE"


def _evaluate_record_against_snapshot(rec: AttemptQuestionRecord) -> Tuple[bool, bool, float]:
    """
    Evaluate a student's response using ONLY the immutable snapshot stored on
    AttemptQuestionRecord so later edits to questions never alter past results.
    Returns (is_attempted, is_correct, score_awarded).
    """
    q_type = (rec.question_type or "SINGLE_CORRECT").upper()
    has_num = rec.numerical_input is not None and str(rec.numerical_input).strip() != ""
    has_multi = bool(rec.selected_options)
    has_single = rec.selected_option is not None

    if not (has_single or has_num or has_multi):
        return False, False, 0.0

    if q_type in ("NUMERICAL", "INTEGER"):
        try:
            student_val = float(str(rec.numerical_input).strip())
            expected_val = float(rec.numerical_answer) if rec.numerical_answer is not None else 0.0
            tol = float(rec.numerical_tolerance or 0.05)
            is_correct = abs(student_val - expected_val) <= tol
        except (ValueError, TypeError):
            is_correct = False
    elif q_type == "MULTIPLE_CORRECT":
        correct_set = set(rec.correct_options or [])
        student_set = set(rec.selected_options or [])
        is_correct = len(correct_set) > 0 and correct_set == student_set
    else:
        is_correct = rec.selected_option is not None and rec.selected_option == rec.correct_option

    score = float(rec.marks_positive) if is_correct else -float(rec.marks_negative)
    return True, is_correct, score


def _ensure_test_from_snapshot(db: Session, test_id: str, snapshot: Dict[str, Any]) -> Test:
    exam_id = snapshot.get("examId") or "jee-main"
    if not db.query(Exam).filter(Exam.id == exam_id).first():
        exam_id = "jee-main"
    questions = snapshot.get("questions") or []
    test_type = snapshot.get("testType") or "CUSTOM_PRACTICE"
    duration_minutes = int(snapshot.get("durationMinutes") or 60)
    total_marks = int(snapshot.get("totalMarks") or (len(questions) * 4))
    subject_ids = snapshot.get("subjectIds") or list({q.get("subjectId") for q in questions if q.get("subjectId")})
    chapter_ids = snapshot.get("chapterIds") or list({q.get("chapterId") for q in questions if q.get("chapterId")})

    test = Test(
        id=test_id,
        title=snapshot.get("title") or test_id,
        exam_id=exam_id,
        test_type=test_type,
        duration_minutes=duration_minutes,
        total_marks=total_marks,
        questions=questions,
        subject_ids=subject_ids,
        chapter_ids=chapter_ids,
        description=snapshot.get("description") or "",
        created_at=snapshot.get("createdAt") or _now_iso(),
        is_default_mock=bool(snapshot.get("isDefaultMock", False)),
    )
    db.add(test)
    db.flush()
    return test


def start_attempt(
    db: Session,
    test_id: str,
    user_id: str,
    is_cbt_mode: bool = True,
    test_snapshot: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    test = db.query(Test).filter(Test.id == test_id).first()
    if not test:
        if test_snapshot and (test_snapshot.get("questions") or []):
            test = _ensure_test_from_snapshot(db, test_id, test_snapshot)
        else:
            raise HTTPException(status_code=404, detail="Test not found.")

    questions = test.questions or []
    attempt_id = f"att-{uuid.uuid4().hex[:10]}"
    now_str = _now_iso()
    planned_sec = int(test.duration_minutes or 0) * 60
    subject_ids = list({q.get("subjectId", "sub-phy") for q in questions}) or list(test.subject_ids or [])
    marking_scheme = _build_marking_scheme_snapshot(test.exam_id, subject_ids)

    total_max_marks = 0.0
    prepared_records: List[AttemptQuestionRecord] = []
    initial_responses: Dict[str, Any] = {}

    for idx, q in enumerate(questions):
        q_id = str(q.get("id") or f"q-{idx + 1}")
        sub_id = str(q.get("subjectId") or "sub-phy")
        chap_id = str(q.get("chapterId") or "")
        sub_name, _ = _resolve_subject_meta(db, sub_id)
        chap_name = _resolve_chapter_name(db, chap_id, q)
        pos, neg, tol = _get_question_marking(test.exam_id, sub_id)
        total_max_marks += pos

        opts_snapshot = [
            {
                "id": o.get("id", f"opt-{oidx}"),
                "index": o.get("index", oidx),
                "label": o.get("label", chr(65 + oidx)),
                "text": o.get("text", ""),
                "textLatex": o.get("textLatex"),
            }
            for oidx, o in enumerate(q.get("options") or [])
        ]

        rec = AttemptQuestionRecord(
            id=f"aqr-{uuid.uuid4().hex[:12]}",
            attempt_id=attempt_id,
            question_id=q_id,
            question_order=idx + 1,
            subject_id=sub_id,
            subject_name=sub_name,
            chapter_id=chap_id,
            chapter_name=chap_name,
            question_type=str(q.get("questionType") or "SINGLE_CORRECT").upper(),
            difficulty=str(q.get("difficulty") or "MEDIUM").upper(),
            statement=str(q.get("statement") or ""),
            options_snapshot=opts_snapshot,
            correct_option=q.get("correctOption"),
            correct_options=list(q.get("correctOptions") or []) if q.get("correctOptions") is not None else None,
            numerical_answer=float(q["numericalAnswer"]) if q.get("numericalAnswer") is not None else None,
            numerical_tolerance=tol,
            correct_answer_display=_format_correct_answer(q),
            marks_positive=pos,
            marks_negative=neg,
            solution_steps=list(q.get("stepByStepSolution") or []),
            status="NOT_VISITED",
            total_time_seconds=0.0,
            hidden_time_seconds=0.0,
            visit_count=0,
            answer_changes=0,
            was_marked_for_review=False,
            is_attempted=False,
            is_correct=False,
            outcome="UNATTEMPTED",
            score_awarded=0.0,
            attempt_category="UNATTEMPTED",
            updated_at=now_str,
        )
        prepared_records.append(rec)
        initial_responses[q_id] = {
            "questionId": q_id,
            "state": "NOT_VISITED",
            "timeSpentSeconds": 0,
            "hiddenTimeSeconds": 0,
            "visitCount": 0,
            "answerChanges": 0,
        }

    attempt = TestAttempt(
        id=attempt_id,
        user_id=user_id,
        test_id=test.id,
        test_title=test.title,
        test_type=test.test_type or "CUSTOM_PRACTICE",
        exam_id=test.exam_id,
        is_cbt_mode=bool(is_cbt_mode),
        submission_type=None,
        marking_scheme=marking_scheme,
        started_at=now_str,
        submitted_at=now_str,
        planned_duration_seconds=planned_sec,
        duration_seconds=0,
        active_time_seconds=0.0,
        hidden_time_seconds=0.0,
        last_question_id=prepared_records[0].question_id if prepared_records else None,
        last_heartbeat_at=now_str,
        subject_movement=[],
        total_questions=len(questions),
        attempted_count=0,
        correct_count=0,
        incorrect_count=0,
        unattempted_count=len(questions),
        marked_for_review_count=0,
        total_score=0.0,
        max_score=total_max_marks if total_max_marks > 0 else float(test.total_marks),
        accuracy_percentage=0.0,
        responses=initial_responses,
        subject_wise_score={},
        is_submitted=False,
        is_qualifying=False,
    )
    db.add(attempt)
    db.flush()
    for rec in prepared_records:
        db.add(rec)
    db.commit()

    return {
        "attemptId": attempt_id,
        "testId": test.id,
        "testTitle": test.title,
        "testType": test.test_type or "CUSTOM_PRACTICE",
        "examId": test.exam_id,
        "isCbtMode": bool(is_cbt_mode),
        "startedAt": now_str,
        "durationMinutes": test.duration_minutes,
        "plannedDurationSeconds": planned_sec,
        "totalQuestions": len(questions),
        "markingScheme": marking_scheme,
    }


def get_protected_questions(db: Session, attempt_id: str) -> List[ProtectedQuestionSchema]:
    """
    CRITICAL SECURITY ENFORCEMENT:
    Strips all answers, solutions, and keys before returning to the student during exam.
    """
    attempt = db.query(TestAttempt).filter(TestAttempt.id == attempt_id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Attempt not found.")

    test = db.query(Test).filter(Test.id == attempt.test_id).first()
    if not test:
        raise HTTPException(status_code=404, detail="Associated test not found.")

    protected_list = []
    for q in test.questions:
        options = None
        if q.get("options"):
            options = [
                QuestionOptionSchema(
                    id=opt.get("id", f"opt-{idx}"),
                    index=opt.get("index", idx),
                    label=opt.get("label", chr(65 + idx)),
                    text=opt.get("text", ""),
                    textLatex=opt.get("textLatex"),
                    isCorrect=None  # STRIPPED
                )
                for idx, opt in enumerate(q.get("options", []))
            ]

        protected_list.append(ProtectedQuestionSchema(
            id=q.get("id"),
            examId=q.get("examId", attempt.exam_id),
            subjectId=q.get("subjectId", "sub-phy"),
            chapterId=q.get("chapterId", "chap-lom"),
            topicId=q.get("topicId"),
            questionType=q.get("questionType", "SINGLE_CORRECT"),
            difficulty=q.get("difficulty", "MEDIUM"),
            statement=q.get("statement", ""),
            statementLatex=q.get("statementLatex"),
            options=options
        ))
    return protected_list


def get_attempt_state(db: Session, attempt_id: str, user_id: str) -> Dict[str, Any]:
    """
    Return protected in-progress (or submitted) state for refresh / crash recovery.
    Never exposes answer keys or solutions.
    """
    attempt = db.query(TestAttempt).filter(TestAttempt.id == attempt_id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if attempt.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied to another user's attempt.")

    records = (
        db.query(AttemptQuestionRecord)
        .filter(AttemptQuestionRecord.attempt_id == attempt.id)
        .order_by(AttemptQuestionRecord.question_order.asc())
        .all()
    )

    resp_map: Dict[str, Any] = {}
    for rec in records:
        resp_map[rec.question_id] = {
            "questionId": rec.question_id,
            "status": rec.status,
            "state": rec.status,
            "selectedOption": rec.selected_option,
            "selectedOptions": rec.selected_options,
            "numericalInput": rec.numerical_input,
            "totalTimeSeconds": float(rec.total_time_seconds or 0.0),
            "timeSpentSeconds": float(rec.total_time_seconds or 0.0),
            "hiddenTimeSeconds": float(rec.hidden_time_seconds or 0.0),
            "visitCount": int(rec.visit_count or 0),
            "answerChanges": int(rec.answer_changes or 0),
            "firstAnsweredOffsetSec": rec.first_answered_offset_sec,
            "lastAnsweredOffsetSec": rec.last_answered_offset_sec,
            "wasMarkedForReview": bool(rec.was_marked_for_review),
        }

    return {
        "attemptId": attempt.id,
        "testId": attempt.test_id,
        "testTitle": attempt.test_title,
        "testType": attempt.test_type or "CUSTOM_PRACTICE",
        "examId": attempt.exam_id,
        "isCbtMode": bool(attempt.is_cbt_mode),
        "startedAt": attempt.started_at,
        "submittedAt": attempt.submitted_at if attempt.is_submitted else None,
        "plannedDurationSeconds": int(attempt.planned_duration_seconds or 0),
        "activeTimeSeconds": float(attempt.active_time_seconds or 0.0),
        "hiddenTimeSeconds": float(attempt.hidden_time_seconds or 0.0),
        "lastQuestionId": attempt.last_question_id,
        "subjectMovement": attempt.subject_movement or [],
        "markingScheme": attempt.marking_scheme or {},
        "isSubmitted": bool(attempt.is_submitted),
        "submissionType": attempt.submission_type,
        "responses": resp_map,
    }


def _apply_telemetry_to_record(
    rec: AttemptQuestionRecord,
    state: str,
    selected_option: Optional[int],
    selected_options: Optional[List[int]],
    numerical_input: Optional[str],
    time_spent_seconds: Optional[float],
    hidden_time_seconds: Optional[float],
    visit_count: Optional[int],
    answer_changes: Optional[int],
    first_answered_offset_sec: Optional[int],
    last_answered_offset_sec: Optional[int],
    was_marked_for_review: Optional[bool],
    now_str: str,
) -> None:
    rec.status = state or rec.status
    rec.selected_option = selected_option
    rec.selected_options = list(selected_options) if selected_options is not None else None
    rec.numerical_input = numerical_input
    rec.selected_answer_display = _format_selected_answer(
        rec.question_type,
        rec.options_snapshot or [],
        selected_option,
        selected_options,
        numerical_input,
    )

    # Monotonic guards prevent double-counting or regressing on replayed requests
    if time_spent_seconds is not None and time_spent_seconds >= 0:
        rec.total_time_seconds = round(max(float(rec.total_time_seconds or 0.0), float(time_spent_seconds)), 2)
    if hidden_time_seconds is not None and hidden_time_seconds >= 0:
        rec.hidden_time_seconds = round(max(float(rec.hidden_time_seconds or 0.0), float(hidden_time_seconds)), 2)
    if visit_count is not None and visit_count >= 0:
        rec.visit_count = max(int(rec.visit_count or 0), int(visit_count))
    if answer_changes is not None and answer_changes >= 0:
        rec.answer_changes = max(int(rec.answer_changes or 0), int(answer_changes))
    if first_answered_offset_sec is not None and rec.first_answered_offset_sec is None:
        rec.first_answered_offset_sec = max(0, int(first_answered_offset_sec))
    if last_answered_offset_sec is not None:
        prev_last = rec.last_answered_offset_sec
        rec.last_answered_offset_sec = (
            max(prev_last, int(last_answered_offset_sec)) if prev_last is not None else max(0, int(last_answered_offset_sec))
        )
    if was_marked_for_review or state in ("MARKED_FOR_REVIEW", "ANSWERED_AND_MARKED"):
        rec.was_marked_for_review = True
    rec.updated_at = now_str


def save_response(
    db: Session,
    attempt_id: str,
    question_id: str,
    req: SaveResponseRequest,
    user_id: str
) -> Dict[str, str]:
    attempt = db.query(TestAttempt).filter(TestAttempt.id == attempt_id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if attempt.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied to another user's attempt.")
    if attempt.is_submitted:
        raise HTTPException(status_code=400, detail="This attempt has already been submitted.")

    now_str = _now_iso()
    rec = (
        db.query(AttemptQuestionRecord)
        .filter(AttemptQuestionRecord.attempt_id == attempt_id, AttemptQuestionRecord.question_id == question_id)
        .first()
    )
    if rec:
        _apply_telemetry_to_record(
            rec=rec,
            state=req.state,
            selected_option=req.selectedOption,
            selected_options=req.selectedOptions,
            numerical_input=req.numericalInput,
            time_spent_seconds=req.timeSpentSeconds,
            hidden_time_seconds=req.hiddenTimeSeconds,
            visit_count=req.visitCount,
            answer_changes=req.answerChanges,
            first_answered_offset_sec=req.firstAnsweredOffsetSec,
            last_answered_offset_sec=req.lastAnsweredOffsetSec,
            was_marked_for_review=req.wasMarkedForReview,
            now_str=now_str,
        )

    current_responses = dict(attempt.responses or {})
    current_responses[question_id] = {
        "questionId": question_id,
        "state": req.state,
        "selectedOption": req.selectedOption,
        "selectedOptions": req.selectedOptions,
        "numericalInput": req.numericalInput,
        "timeSpentSeconds": float(rec.total_time_seconds if rec else req.timeSpentSeconds),
        "hiddenTimeSeconds": float(rec.hidden_time_seconds if rec else (req.hiddenTimeSeconds or 0.0)),
        "visitCount": int(rec.visit_count if rec else (req.visitCount or 0)),
        "answerChanges": int(rec.answer_changes if rec else (req.answerChanges or 0)),
        "firstAnsweredOffsetSec": rec.first_answered_offset_sec if rec else req.firstAnsweredOffsetSec,
        "lastAnsweredOffsetSec": rec.last_answered_offset_sec if rec else req.lastAnsweredOffsetSec,
        "wasMarkedForReview": bool(rec.was_marked_for_review if rec else req.wasMarkedForReview),
    }
    attempt.responses = current_responses
    attempt.last_question_id = question_id
    attempt.last_heartbeat_at = now_str
    if req.activeTimeSeconds is not None and req.activeTimeSeconds >= 0:
        attempt.active_time_seconds = round(max(float(attempt.active_time_seconds or 0.0), float(req.activeTimeSeconds)), 2)
    if req.attemptHiddenTimeSeconds is not None and req.attemptHiddenTimeSeconds >= 0:
        attempt.hidden_time_seconds = round(max(float(attempt.hidden_time_seconds or 0.0), float(req.attemptHiddenTimeSeconds)), 2)
    if req.subjectMovement is not None:
        attempt.subject_movement = [m.model_dump() for m in req.subjectMovement]

    db.commit()
    return {"status": "saved"}


def _build_time_intervals(records: List[AttemptQuestionRecord], planned_duration_seconds: int) -> Dict[str, Any]:
    timestamped = [r for r in records if r.is_attempted and r.last_answered_offset_sec is not None]
    if not timestamped:
        return {"hasTimelineData": False, "intervals": []}

    block_size = 1800  # 30 minutes
    total_sec = max(planned_duration_seconds, max(int(r.last_answered_offset_sec or 0) for r in timestamped) + 1)
    num_blocks = max(1, (total_sec + block_size - 1) // block_size)

    intervals = []
    for i in range(num_blocks):
        start_min = i * 30
        end_min = (i + 1) * 30
        lo = i * block_size
        hi = (i + 1) * block_size
        c = 0
        inc = 0
        for r in timestamped:
            off = int(r.last_answered_offset_sec or 0)
            if lo <= off < hi:
                if r.is_correct:
                    c += 1
                else:
                    inc += 1
        intervals.append({
            "interval": f"{start_min}-{end_min}m",
            "correct": c,
            "incorrect": inc,
            "total": c + inc,
        })
    return {"hasTimelineData": True, "intervals": intervals}


def submit_attempt(
    db: Session,
    attempt_id: str,
    req: SubmitAttemptRequest,
    user_id: str
) -> TestAttemptSchema:
    attempt = db.query(TestAttempt).filter(TestAttempt.id == attempt_id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if attempt.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied to another user's attempt.")

    # Idempotency check: double submit returns existing stored result without recomputing or double-counting
    existing_summary = db.query(AttemptSummary).filter(AttemptSummary.attempt_id == attempt.id).first()
    if attempt.is_submitted or existing_summary is not None:
        return to_test_attempt_schema(attempt)

    test = db.query(Test).filter(Test.id == attempt.test_id).first()
    exam = db.query(Exam).filter(Exam.id == attempt.exam_id).first()
    exam_name = exam.name if exam else EXAM_PROFILES.get(attempt.exam_id, {}).get("name", attempt.exam_id.upper())

    records = (
        db.query(AttemptQuestionRecord)
        .filter(AttemptQuestionRecord.attempt_id == attempt.id)
        .order_by(AttemptQuestionRecord.question_order.asc())
        .all()
    )
    records_by_qid = {r.question_id: r for r in records}
    now_str = _now_iso()

    # Merge any final responses supplied in submit payload (monotonic guards)
    if req.responses:
        for q_id, resp_item in req.responses.items():
            rec = records_by_qid.get(q_id)
            if not rec:
                continue
            r_obj = QuestionResponseSchema(**resp_item) if isinstance(resp_item, dict) else resp_item
            _apply_telemetry_to_record(
                rec=rec,
                state=r_obj.state,
                selected_option=r_obj.selectedOption,
                selected_options=r_obj.selectedOptions,
                numerical_input=r_obj.numericalInput,
                time_spent_seconds=r_obj.timeSpentSeconds,
                hidden_time_seconds=r_obj.hiddenTimeSeconds,
                visit_count=r_obj.visitCount,
                answer_changes=r_obj.answerChanges,
                first_answered_offset_sec=r_obj.firstAnsweredOffsetSec,
                last_answered_offset_sec=r_obj.lastAnsweredOffsetSec,
                was_marked_for_review=r_obj.wasMarkedForReview,
                now_str=now_str,
            )

    planned_sec = int(attempt.planned_duration_seconds or ((test.duration_minutes * 60) if test else 0))
    total_questions = len(records)
    target_time_per_q = round(planned_sec / total_questions, 1) if total_questions > 0 and planned_sec > 0 else 0.0

    correct_count = 0
    incorrect_count = 0
    unattempted_count = 0
    marked_for_review_count = 0
    not_visited_count = 0
    total_score = 0.0
    max_score = 0.0
    positive_score = 0.0
    negative_marks_lost = 0.0
    total_visits = 0
    total_answer_changes = 0
    time_correct_sec = 0.0
    time_incorrect_sec = 0.0
    time_unattempted_sec = 0.0
    sum_active_sec = 0.0
    sum_hidden_sec = 0.0

    evaluated_responses: Dict[str, Any] = {}
    subject_map: Dict[str, Dict[str, Any]] = {}
    subject_order: List[str] = []
    chapter_map: Dict[str, Dict[str, Any]] = {}
    difficulty_map: Dict[str, Dict[str, Any]] = {
        "EASY": {"total": 0, "attempted": 0, "correct": 0, "incorrect": 0, "unattempted": 0, "accuracy": 0.0, "timeSpentSeconds": 0.0},
        "MODERATE": {"total": 0, "attempted": 0, "correct": 0, "incorrect": 0, "unattempted": 0, "accuracy": 0.0, "timeSpentSeconds": 0.0},
        "TOUGH": {"total": 0, "attempted": 0, "correct": 0, "incorrect": 0, "unattempted": 0, "accuracy": 0.0, "timeSpentSeconds": 0.0},
    }
    quality_counts = {"perfect": 0, "confused": 0, "overtime": 0, "wasted": 0, "fastIncorrect": 0}

    for rec in records:
        is_attempted, is_correct, score_awarded = _evaluate_record_against_snapshot(rec)
        rec.is_attempted = is_attempted
        rec.is_correct = is_correct
        rec.score_awarded = score_awarded
        rec.outcome = "CORRECT" if is_correct else ("INCORRECT" if is_attempted else "UNATTEMPTED")

        q_time = float(rec.total_time_seconds or 0.0)
        q_hidden = float(rec.hidden_time_seconds or 0.0)
        q_visits = int(rec.visit_count or 0)
        q_changes = int(rec.answer_changes or 0)

        sum_active_sec += q_time
        sum_hidden_sec += q_hidden
        total_visits += q_visits
        total_answer_changes += q_changes
        max_score += float(rec.marks_positive or 0.0)
        total_score += score_awarded

        if rec.status in ("MARKED_FOR_REVIEW", "ANSWERED_AND_MARKED"):
            marked_for_review_count += 1
        if rec.status == "NOT_VISITED":
            not_visited_count += 1

        # Classify attempt quality transparently from captured telemetry + test-derived target time
        if not is_attempted:
            category = "UNATTEMPTED"
            unattempted_count += 1
            time_unattempted_sec += q_time
        elif q_changes > 0 or q_visits > 1:
            category = "CONFUSED"
            quality_counts["confused"] += 1
        elif is_correct and (target_time_per_q <= 0 or q_time <= target_time_per_q):
            category = "PERFECT"
            quality_counts["perfect"] += 1
        elif is_correct:
            category = "OVERTIME"
            quality_counts["overtime"] += 1
        elif target_time_per_q > 0 and q_time > target_time_per_q:
            category = "WASTED"
            quality_counts["wasted"] += 1
        else:
            category = "FAST_INCORRECT"
            quality_counts["fastIncorrect"] += 1
        rec.attempt_category = category

        if is_attempted:
            if is_correct:
                correct_count += 1
                positive_score += score_awarded
                time_correct_sec += q_time
            else:
                incorrect_count += 1
                negative_marks_lost += abs(score_awarded)
                time_incorrect_sec += q_time

        # Dynamic subject aggregation
        sid = rec.subject_id
        if sid not in subject_map:
            _, s_color = _resolve_subject_meta(db, sid)
            color = s_color if s_color.startswith("#") else _SUBJECT_PALETTE[len(subject_order) % len(_SUBJECT_PALETTE)]
            # Prefer soft coffee palette when DB uses default saturated colors
            if sid == "sub-phy" or "phy" in sid.lower():
                color = "#C8E89E"
            elif sid == "sub-chem" or "chem" in sid.lower():
                color = "#FFD47C"
            elif sid == "sub-math" or "math" in sid.lower():
                color = "#ACC8DC"
            subject_order.append(sid)
            subject_map[sid] = {
                "subjectId": sid,
                "subjectName": rec.subject_name,
                "color": color,
                "totalQuestions": 0,
                "attempted": 0,
                "correct": 0,
                "incorrect": 0,
                "unattempted": 0,
                "score": 0.0,
                "maxScore": 0.0,
                "positiveScore": 0.0,
                "negativeScore": 0.0,
                "accuracy": 0.0,
                "timeSpentSeconds": 0.0,
                "hiddenTimeSeconds": 0.0,
                "perfect": 0,
                "confused": 0,
                "overtime": 0,
                "wasted": 0,
                "fastIncorrect": 0,
            }
        s_entry = subject_map[sid]
        s_entry["totalQuestions"] += 1
        s_entry["maxScore"] += float(rec.marks_positive or 0.0)
        s_entry["score"] += score_awarded
        s_entry["timeSpentSeconds"] += q_time
        s_entry["hiddenTimeSeconds"] += q_hidden
        if is_attempted:
            s_entry["attempted"] += 1
            if is_correct:
                s_entry["correct"] += 1
                s_entry["positiveScore"] += score_awarded
            else:
                s_entry["incorrect"] += 1
                s_entry["negativeScore"] += abs(score_awarded)
            if category == "PERFECT":
                s_entry["perfect"] += 1
            elif category == "CONFUSED":
                s_entry["confused"] += 1
            elif category == "OVERTIME":
                s_entry["overtime"] += 1
            elif category == "WASTED":
                s_entry["wasted"] += 1
            elif category == "FAST_INCORRECT":
                s_entry["fastIncorrect"] += 1
        else:
            s_entry["unattempted"] += 1

        # Dynamic chapter aggregation
        cid_key = f"{sid}::{rec.chapter_id or rec.chapter_name}"
        if cid_key not in chapter_map:
            chapter_map[cid_key] = {
                "chapterId": rec.chapter_id or rec.chapter_name,
                "chapterName": rec.chapter_name or "General",
                "subjectId": sid,
                "subjectName": rec.subject_name,
                "totalQuestions": 0,
                "attempted": 0,
                "correct": 0,
                "incorrect": 0,
                "unattempted": 0,
                "score": 0.0,
                "maxScore": 0.0,
                "accuracy": 0.0,
                "timeSpentSeconds": 0.0,
            }
        c_entry = chapter_map[cid_key]
        c_entry["totalQuestions"] += 1
        c_entry["maxScore"] += float(rec.marks_positive or 0.0)
        c_entry["score"] += score_awarded
        c_entry["timeSpentSeconds"] += q_time
        if is_attempted:
            c_entry["attempted"] += 1
            if is_correct:
                c_entry["correct"] += 1
            else:
                c_entry["incorrect"] += 1
        else:
            c_entry["unattempted"] += 1

        # Difficulty aggregation
        diff_key = _normalize_difficulty(rec.difficulty)
        d_entry = difficulty_map[diff_key]
        d_entry["total"] += 1
        d_entry["timeSpentSeconds"] += q_time
        if is_attempted:
            d_entry["attempted"] += 1
            if is_correct:
                d_entry["correct"] += 1
            else:
                d_entry["incorrect"] += 1
        else:
            d_entry["unattempted"] += 1

        evaluated_responses[rec.question_id] = {
            "questionId": rec.question_id,
            "state": rec.status,
            "selectedOption": rec.selected_option,
            "selectedOptions": rec.selected_options,
            "numericalInput": rec.numerical_input,
            "timeSpentSeconds": round(q_time, 2),
            "hiddenTimeSeconds": round(q_hidden, 2),
            "visitCount": q_visits,
            "answerChanges": q_changes,
            "firstAnsweredOffsetSec": rec.first_answered_offset_sec,
            "lastAnsweredOffsetSec": rec.last_answered_offset_sec,
            "wasMarkedForReview": bool(rec.was_marked_for_review),
            "isCorrect": is_correct,
            "scoreAwarded": score_awarded,
        }

    attempted_count = correct_count + incorrect_count
    accuracy = round((correct_count / attempted_count * 100.0), 1) if attempted_count > 0 else 0.0

    # Finalize percentages and rounding
    subject_breakdown: List[Dict[str, Any]] = []
    legacy_subject_wise: Dict[str, Any] = {}
    for sid in subject_order:
        s = subject_map[sid]
        s["accuracy"] = round((s["correct"] / s["attempted"] * 100.0), 1) if s["attempted"] > 0 else 0.0
        s["score"] = round(s["score"], 2)
        s["maxScore"] = round(s["maxScore"], 2)
        s["positiveScore"] = round(s["positiveScore"], 2)
        s["negativeScore"] = round(s["negativeScore"], 2)
        s["timeSpentSeconds"] = round(s["timeSpentSeconds"], 2)
        s["hiddenTimeSeconds"] = round(s["hiddenTimeSeconds"], 2)
        subject_breakdown.append(s)
        legacy_subject_wise[sid] = {
            "subjectName": s["subjectName"],
            "attempted": s["attempted"],
            "correct": s["correct"],
            "incorrect": s["incorrect"],
            "score": s["score"],
            "maxScore": s["maxScore"],
            "accuracy": s["accuracy"],
        }

    chapter_breakdown = []
    for c in chapter_map.values():
        c["accuracy"] = round((c["correct"] / c["attempted"] * 100.0), 1) if c["attempted"] > 0 else 0.0
        c["score"] = round(c["score"], 2)
        c["maxScore"] = round(c["maxScore"], 2)
        c["timeSpentSeconds"] = round(c["timeSpentSeconds"], 2)
        chapter_breakdown.append(c)

    for d in difficulty_map.values():
        d["accuracy"] = round((d["correct"] / d["attempted"] * 100.0), 1) if d["attempted"] > 0 else None
        d["timeSpentSeconds"] = round(d["timeSpentSeconds"], 2)

    started_dt = _parse_iso(attempt.started_at)
    submitted_dt = _parse_iso(now_str)
    if started_dt and submitted_dt:
        raw_elapsed = max(0, int(round((submitted_dt - started_dt).total_seconds())))
        elapsed_seconds = min(planned_sec, raw_elapsed) if planned_sec > 0 else raw_elapsed
    else:
        elapsed_seconds = int(round(sum_active_sec))

    final_active_sec = round(
        sum_active_sec if sum_active_sec > 0 else float(req.activeTimeSeconds or attempt.active_time_seconds or 0.0),
        2,
    )
    final_hidden_sec = round(
        max(sum_hidden_sec, float(req.hiddenTimeSeconds or 0.0), float(attempt.hidden_time_seconds or 0.0)),
        2,
    )

    total_q_time = time_correct_sec + time_incorrect_sec + time_unattempted_sec
    time_intervals = _build_time_intervals(records, planned_sec)
    time_quality = {
        "timeCorrectSeconds": round(time_correct_sec, 2),
        "timeIncorrectSeconds": round(time_incorrect_sec, 2),
        "timeUnattemptedSeconds": round(time_unattempted_sec, 2),
        "pctCorrect": round((time_correct_sec / total_q_time * 100.0), 1) if total_q_time > 0 else 0.0,
        "pctIncorrect": round((time_incorrect_sec / total_q_time * 100.0), 1) if total_q_time > 0 else 0.0,
        "pctUnattempted": round((time_unattempted_sec / total_q_time * 100.0), 1) if total_q_time > 0 else 0.0,
        "hasTimelineData": time_intervals["hasTimelineData"],
        "intervals": time_intervals["intervals"],
    }

    attempt_quality = {
        **quality_counts,
        "targetTimePerQuestionSec": target_time_per_q,
        "subjectWise": [
            {
                "subjectId": s["subjectId"],
                "subjectName": s["subjectName"],
                "color": s["color"],
                "attempted": s["attempted"],
                "perfect": s["perfect"],
                "confused": s["confused"],
                "overtime": s["overtime"],
                "wasted": s["wasted"],
                "fastIncorrect": s["fastIncorrect"],
            }
            for s in subject_breakdown
        ],
    }

    final_movement = (
        [m.model_dump() for m in req.subjectMovement]
        if req.subjectMovement is not None
        else (attempt.subject_movement or [])
    )

    submission_type = req.submissionType if req.submissionType in QUALIFYING_SUBMISSION_TYPES else "MANUAL"
    is_qualifying = (
        bool(attempt.is_cbt_mode)
        and submission_type in QUALIFYING_SUBMISSION_TYPES
        and (attempt.test_type or "") in QUALIFYING_TEST_TYPES
    )

    attempt.submitted_at = now_str
    attempt.submission_type = submission_type
    attempt.duration_seconds = elapsed_seconds
    attempt.active_time_seconds = final_active_sec
    attempt.hidden_time_seconds = final_hidden_sec
    attempt.subject_movement = final_movement
    attempt.attempted_count = attempted_count
    attempt.correct_count = correct_count
    attempt.incorrect_count = incorrect_count
    attempt.unattempted_count = unattempted_count
    attempt.marked_for_review_count = marked_for_review_count
    attempt.total_score = round(total_score, 2)
    attempt.max_score = round(max_score, 2)
    attempt.accuracy_percentage = accuracy
    attempt.responses = evaluated_responses
    attempt.subject_wise_score = legacy_subject_wise
    attempt.is_submitted = True
    attempt.is_qualifying = is_qualifying

    summary = AttemptSummary(
        id=f"sum-{uuid.uuid4().hex[:10]}",
        attempt_id=attempt.id,
        user_id=attempt.user_id,
        test_id=attempt.test_id,
        test_title=attempt.test_title,
        exam_id=attempt.exam_id,
        exam_name=exam_name,
        test_type=attempt.test_type or "CUSTOM_PRACTICE",
        submission_type=submission_type,
        started_at=attempt.started_at,
        submitted_at=now_str,
        planned_duration_seconds=planned_sec,
        elapsed_seconds=elapsed_seconds,
        active_time_seconds=final_active_sec,
        hidden_time_seconds=final_hidden_sec,
        total_questions=total_questions,
        attempted_count=attempted_count,
        correct_count=correct_count,
        incorrect_count=incorrect_count,
        unattempted_count=unattempted_count,
        marked_for_review_count=marked_for_review_count,
        not_visited_count=not_visited_count,
        total_score=round(total_score, 2),
        max_score=round(max_score, 2),
        positive_score=round(positive_score, 2),
        negative_marks_lost=round(negative_marks_lost, 2),
        accuracy_percentage=accuracy,
        target_time_per_question_sec=target_time_per_q,
        total_visits=total_visits,
        total_answer_changes=total_answer_changes,
        marking_scheme=attempt.marking_scheme or {},
        subject_breakdown=subject_breakdown,
        chapter_breakdown=chapter_breakdown,
        difficulty_breakdown=difficulty_map,
        time_quality=time_quality,
        attempt_quality=attempt_quality,
        subject_movement=final_movement,
        computed_at=now_str,
    )
    db.add(summary)

    # Update student profile daily completed questions (only once per attempt)
    user = db.query(User).filter(User.id == attempt.user_id).first()
    if user:
        user.daily_completed_questions = (user.daily_completed_questions or 0) + attempted_count

    try:
        db.commit()
    except IntegrityError:
        # Concurrent double-submit lost the unique constraint race; return the winner safely
        db.rollback()
        fresh = db.query(TestAttempt).filter(TestAttempt.id == attempt_id).first()
        return to_test_attempt_schema(fresh)

    db.refresh(attempt)
    return to_test_attempt_schema(attempt)


def get_attempt_result(db: Session, attempt_id: str) -> TestAttemptSchema:
    attempt = db.query(TestAttempt).filter(TestAttempt.id == attempt_id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    return to_test_attempt_schema(attempt)


def get_attempt_review(db: Session, attempt_id: str) -> Dict[str, Any]:
    """
    Returns full test questions WITH answer keys and step-by-step solutions
    alongside the student's evaluated responses.
    """
    attempt = db.query(TestAttempt).filter(TestAttempt.id == attempt_id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    test = db.query(Test).filter(Test.id == attempt.test_id).first()
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    return {
        "attempt": to_test_attempt_schema(attempt),
        "questions": test.questions
    }


def get_user_attempts(db: Session, user_id: str) -> List[TestAttemptSchema]:
    attempts = (
        db.query(TestAttempt)
        .filter(TestAttempt.is_submitted == True, TestAttempt.user_id == user_id)
        .order_by(TestAttempt.submitted_at.desc())
        .all()
    )
    return [to_test_attempt_schema(a) for a in attempts]


def to_test_attempt_schema(a: TestAttempt) -> TestAttemptSchema:
    resp_schemas = {}
    for qid, r in (a.responses or {}).items():
        resp_schemas[qid] = QuestionResponseSchema(
            questionId=r.get("questionId", qid),
            state=r.get("state", "NOT_VISITED"),
            selectedOption=r.get("selectedOption"),
            selectedOptions=r.get("selectedOptions"),
            numericalInput=r.get("numericalInput"),
            timeSpentSeconds=float(r.get("timeSpentSeconds", 0)),
            hiddenTimeSeconds=r.get("hiddenTimeSeconds"),
            visitCount=r.get("visitCount"),
            answerChanges=r.get("answerChanges"),
            firstAnsweredOffsetSec=r.get("firstAnsweredOffsetSec"),
            lastAnsweredOffsetSec=r.get("lastAnsweredOffsetSec"),
            wasMarkedForReview=r.get("wasMarkedForReview"),
            isCorrect=r.get("isCorrect"),
            scoreAwarded=r.get("scoreAwarded"),
        )

    subj_schemas = {}
    for sid, s in (a.subject_wise_score or {}).items():
        subj_schemas[sid] = SubjectScoreSchema(
            subjectName=s.get("subjectName", sid),
            attempted=s.get("attempted", 0),
            correct=s.get("correct", 0),
            incorrect=s.get("incorrect", 0),
            score=s.get("score", 0.0),
            maxScore=s.get("maxScore", 100.0),
            accuracy=s.get("accuracy", 0.0)
        )

    return TestAttemptSchema(
        id=a.id,
        testId=a.test_id,
        testTitle=a.test_title,
        testType=a.test_type,
        examId=a.exam_id,
        isCbtMode=bool(a.is_cbt_mode),
        submissionType=a.submission_type,
        isQualifying=bool(a.is_qualifying),
        markingScheme=a.marking_scheme or {},
        startedAt=a.started_at,
        submittedAt=a.submitted_at,
        plannedDurationSeconds=int(a.planned_duration_seconds or 0),
        durationSeconds=int(a.duration_seconds or 0),
        activeTimeSeconds=float(a.active_time_seconds or 0.0),
        hiddenTimeSeconds=float(a.hidden_time_seconds or 0.0),
        totalQuestions=a.total_questions,
        attemptedCount=a.attempted_count,
        correctCount=a.correct_count,
        incorrectCount=a.incorrect_count,
        unattemptedCount=a.unattempted_count,
        markedForReviewCount=a.marked_for_review_count,
        totalScore=a.total_score,
        maxScore=a.max_score,
        accuracyPercentage=a.accuracy_percentage,
        responses=resp_schemas,
        subjectWiseScore=subj_schemas
    )
