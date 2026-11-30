import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from backend.app.models.entities import Test, TestAttempt, Question, User
from backend.app.schemas.entities import (
    TestSchema,
    TestAttemptSchema,
    ProtectedQuestionSchema,
    QuestionResponseSchema,
    SaveResponseRequest,
    SubmitAttemptRequest,
    QuestionOptionSchema,
    SubjectScoreSchema
)
from backend.app.services.scoring_service import evaluate_single_response

def start_attempt(db: Session, test_id: str, user_id: str) -> Dict[str, Any]:
    test = db.query(Test).filter(Test.id == test_id).first()
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    attempt_id = f"att-{uuid.uuid4().hex[:10]}"
    now_str = datetime.now(timezone.utc).isoformat()

    attempt = TestAttempt(
        id=attempt_id,
        user_id=user_id,
        test_id=test.id,
        test_title=test.title,
        exam_id=test.exam_id,
        started_at=now_str,
        submitted_at=now_str,
        duration_seconds=0,
        total_questions=len(test.questions),
        attempted_count=0,
        correct_count=0,
        incorrect_count=0,
        unattempted_count=len(test.questions),
        marked_for_review_count=0,
        total_score=0.0,
        max_score=float(test.total_marks),
        accuracy_percentage=0.0,
        responses={},
        subject_wise_score={},
        is_submitted=False
    )
    db.add(attempt)
    db.commit()

    return {
        "attemptId": attempt_id,
        "testId": test.id,
        "testTitle": test.title,
        "examId": test.exam_id,
        "startedAt": now_str,
        "durationMinutes": test.duration_minutes,
        "totalQuestions": len(test.questions)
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
    if attempt.is_submitted:
        raise HTTPException(status_code=400, detail="This attempt has already been submitted.")

    current_responses = dict(attempt.responses or {})
    current_responses[question_id] = {
        "questionId": question_id,
        "state": req.state,
        "selectedOption": req.selectedOption,
        "selectedOptions": req.selectedOptions,
        "numericalInput": req.numericalInput,
        "timeSpentSeconds": req.timeSpentSeconds
    }
    attempt.responses = current_responses
    db.commit()
    return {"status": "saved"}

def submit_attempt(
    db: Session,
    attempt_id: str,
    req: SubmitAttemptRequest,
    user_id: str
) -> TestAttemptSchema:
    attempt = db.query(TestAttempt).filter(TestAttempt.id == attempt_id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Attempt not found.")

    test = db.query(Test).filter(Test.id == attempt.test_id).first()
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    # Idempotency check: If already submitted, return the saved result
    if attempt.is_submitted:
        return to_test_attempt_schema(attempt)

    # Use existing or submitted responses
    active_responses = req.responses if req.responses is not None else attempt.responses or {}
    
    # Evaluate every question securely on the backend
    correct_count = 0
    incorrect_count = 0
    unattempted_count = 0
    total_score = 0.0
    evaluated_responses: Dict[str, Any] = {}
    
    subject_map: Dict[str, Dict[str, Any]] = {}

    for q in test.questions:
        q_id = q.get("id")
        sub_id = q.get("subjectId", "sub-phy")
        resp_data = active_responses.get(q_id)
        
        if resp_data:
            resp_obj = QuestionResponseSchema(**resp_data) if isinstance(resp_data, dict) else resp_data
            is_correct, score = evaluate_single_response(test.exam_id, sub_id, q, resp_obj)
            
            if resp_obj.selectedOption is not None or resp_obj.numericalInput or resp_obj.selectedOptions:
                if is_correct:
                    correct_count += 1
                else:
                    incorrect_count += 1
            else:
                unattempted_count += 1
                score = 0.0
        else:
            is_correct = False
            score = 0.0
            unattempted_count += 1
            resp_obj = QuestionResponseSchema(questionId=q_id, state="NOT_VISITED", timeSpentSeconds=0)

        total_score += score
        evaluated_responses[q_id] = {
            "questionId": q_id,
            "state": resp_obj.state,
            "selectedOption": resp_obj.selectedOption,
            "selectedOptions": resp_obj.selectedOptions,
            "numericalInput": resp_obj.numericalInput,
            "timeSpentSeconds": resp_obj.timeSpentSeconds,
            "isCorrect": is_correct,
            "scoreAwarded": score
        }

        # Track per-subject stats
        if sub_id not in subject_map:
            subject_map[sub_id] = {
                "subjectName": "Physics" if "phy" in sub_id else "Chemistry" if "chem" in sub_id else "Mathematics",
                "attempted": 0,
                "correct": 0,
                "incorrect": 0,
                "score": 0.0,
                "maxScore": 0.0
            }
        subject_map[sub_id]["maxScore"] += 4.0
        if resp_obj.selectedOption is not None or resp_obj.numericalInput or resp_obj.selectedOptions:
            subject_map[sub_id]["attempted"] += 1
            if is_correct:
                subject_map[sub_id]["correct"] += 1
            else:
                subject_map[sub_id]["incorrect"] += 1
        subject_map[sub_id]["score"] += score

    attempted_count = correct_count + incorrect_count
    accuracy = round((correct_count / attempted_count * 100), 1) if attempted_count > 0 else 0.0
    
    # Calculate subject accuracy
    final_subject_wise = {}
    for sid, sdata in subject_map.items():
        s_att = sdata["attempted"]
        s_acc = round((sdata["correct"] / s_att * 100), 1) if s_att > 0 else 0.0
        final_subject_wise[sid] = {
            **sdata,
            "accuracy": s_acc
        }

    now_str = datetime.now(timezone.utc).isoformat()
    attempt.submitted_at = now_str
    attempt.duration_seconds = max(180, int((len(test.questions) * 90)))
    attempt.attempted_count = attempted_count
    attempt.correct_count = correct_count
    attempt.incorrect_count = incorrect_count
    attempt.unattempted_count = unattempted_count
    attempt.total_score = total_score
    attempt.accuracy_percentage = accuracy
    attempt.responses = evaluated_responses
    attempt.subject_wise_score = final_subject_wise
    attempt.is_submitted = True

    # Update student profile daily completed questions
    user = db.query(User).filter(User.id == attempt.user_id).first()
    if user:
        user.daily_completed_questions += attempted_count

    db.commit()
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
    attempts = db.query(TestAttempt).filter(TestAttempt.is_submitted == True).order_by(TestAttempt.submitted_at.desc()).all()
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
            timeSpentSeconds=r.get("timeSpentSeconds", 0),
            isCorrect=r.get("isCorrect"),
            scoreAwarded=r.get("scoreAwarded")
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
        examId=a.exam_id,
        startedAt=a.started_at,
        submittedAt=a.submitted_at,
        durationSeconds=a.duration_seconds,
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
