from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import User
from backend.app.schemas.entities import (
    TestAttemptSchema,
    ProtectedQuestionSchema,
    SaveResponseRequest,
    StartAttemptRequest,
    SubmitAttemptRequest
)
from backend.app.services.cbt_service import (
    start_attempt,
    get_protected_questions,
    get_attempt_state,
    save_response,
    submit_attempt,
    get_attempt_result,
    get_attempt_review,
    get_user_attempts
)

router = APIRouter(tags=["CBT Engine & Attempts"])

@router.post("/tests/{test_id}/start")
def start_test_attempt(
    test_id: str,
    req: Optional[StartAttemptRequest] = Body(default=None),
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    return start_attempt(
        db,
        test_id,
        user_id,
        is_cbt_mode=(req.isCbtMode if req is not None else True),
        test_snapshot=(req.testSnapshot if req is not None else None),
    )

@router.get("/attempts/{attempt_id}/state")
def get_cbt_attempt_state(
    attempt_id: str,
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    return get_attempt_state(db, attempt_id, user_id)

@router.get("/attempts/{attempt_id}/questions", response_model=List[ProtectedQuestionSchema])
def get_cbt_questions(
    attempt_id: str,
    db: Session = Depends(get_db)
):
    return get_protected_questions(db, attempt_id)

@router.put("/attempts/{attempt_id}/responses/{question_id}")
def put_response(
    attempt_id: str,
    question_id: str,
    req: SaveResponseRequest,
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    return save_response(db, attempt_id, question_id, req, user_id)

@router.post("/attempts/{attempt_id}/submit", response_model=TestAttemptSchema)
def submit_test_attempt(
    attempt_id: str,
    req: SubmitAttemptRequest,
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    return submit_attempt(db, attempt_id, req, user_id)

@router.get("/attempts/{attempt_id}/result", response_model=TestAttemptSchema)
def get_result(
    attempt_id: str,
    db: Session = Depends(get_db)
):
    return get_attempt_result(db, attempt_id)

@router.get("/attempts/{attempt_id}/review")
def get_review(
    attempt_id: str,
    db: Session = Depends(get_db)
):
    return get_attempt_review(db, attempt_id)

@router.get("/attempts", response_model=List[TestAttemptSchema])
def list_attempts(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    return get_user_attempts(db, user_id)
