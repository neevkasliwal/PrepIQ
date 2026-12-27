from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import User
from backend.app.schemas.entities import (
    QuestionAttemptResultSchema,
    QuestionAttemptSubmitRequest,
    QuestionGenerateRequest,
    QuestionItemSchema,
    QuestionVariationRequest,
)
from backend.app.services.question_service import (
    generate_grounded_questions,
    generate_variations,
    get_question_by_id,
    get_questions,
    submit_question_attempt,
)

router = APIRouter(prefix="/questions", tags=["Question Generation"])


def _resolve_owner_id(user: Optional[User]) -> str:
    return user.id if user else "user-aarav-sharma"


@router.get("", response_model=List[QuestionItemSchema])
def list_questions(
    examId: Optional[str] = None,
    subjectId: Optional[str] = None,
    chapterId: Optional[str] = None,
    source: Optional[str] = None,
    sourceType: Optional[str] = None,
    documentId: Optional[str] = None,
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    return get_questions(
        db,
        exam_id=examId,
        subject_id=subjectId,
        chapter_id=chapterId,
        source=source,
        document_id=documentId,
        source_type=sourceType,
        user_id=_resolve_owner_id(user),
    )


@router.post("/generate", response_model=List[QuestionItemSchema])
def generate_questions(
    req: QuestionGenerateRequest,
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    return generate_grounded_questions(db, req, user_id=_resolve_owner_id(user))


@router.post("/{question_id}/variations", response_model=List[QuestionItemSchema])
def create_variations(
    question_id: str,
    req: QuestionVariationRequest,
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    return generate_variations(db, question_id, req, user_id=_resolve_owner_id(user))


@router.post("/{question_id}/attempt", response_model=QuestionAttemptResultSchema)
def attempt_question(
    question_id: str,
    req: QuestionAttemptSubmitRequest,
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    return submit_question_attempt(db, question_id, _resolve_owner_id(user), req)


@router.get("/{question_id}", response_model=QuestionItemSchema)
def get_question(
    question_id: str,
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    q = get_question_by_id(db, question_id, user_id=_resolve_owner_id(user))
    if not q:
        raise HTTPException(status_code=404, detail="Question not found.")
    return q
