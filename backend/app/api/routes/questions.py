from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.schemas.entities import (
    QuestionItemSchema,
    QuestionGenerateRequest,
    QuestionVariationRequest
)
from backend.app.services.question_service import (
    generate_grounded_questions,
    generate_variations,
    get_question_by_id,
    get_questions
)

router = APIRouter(prefix="/questions", tags=["Question Generation"])

@router.get("", response_model=List[QuestionItemSchema])
def list_questions(
    examId: Optional[str] = None,
    subjectId: Optional[str] = None,
    chapterId: Optional[str] = None,
    source: Optional[str] = None,
    db: Session = Depends(get_db)
):
    return get_questions(db, exam_id=examId, subject_id=subjectId, chapter_id=chapterId, source=source)

@router.post("/generate", response_model=List[QuestionItemSchema])
def generate_questions(
    req: QuestionGenerateRequest,
    db: Session = Depends(get_db)
):
    return generate_grounded_questions(db, req)

@router.post("/{question_id}/variations", response_model=List[QuestionItemSchema])
def create_variations(
    question_id: str,
    req: QuestionVariationRequest,
    db: Session = Depends(get_db)
):
    return generate_variations(db, question_id, req)

@router.get("/{question_id}", response_model=QuestionItemSchema)
def get_question(question_id: str, db: Session = Depends(get_db)):
    q = get_question_by_id(db, question_id)
    if not q:
        raise HTTPException(status_code=404, detail="Question not found.")
    return q
