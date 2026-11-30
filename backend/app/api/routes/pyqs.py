from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.schemas.entities import QuestionItemSchema
from backend.app.services.question_service import get_pyqs, get_question_by_id

router = APIRouter(prefix="/pyqs", tags=["Previous Year Questions"])

@router.get("", response_model=List[QuestionItemSchema])
def list_pyqs(
    examId: Optional[str] = "jee-main",
    subjectId: Optional[str] = None,
    chapterId: Optional[str] = None,
    year: Optional[int] = None,
    difficulty: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    return get_pyqs(
        db,
        exam_id=examId,
        subject_id=subjectId,
        chapter_id=chapterId,
        year=year,
        difficulty=difficulty,
        search=search
    )

@router.get("/{question_id}", response_model=QuestionItemSchema)
def get_pyq_detail(question_id: str, db: Session = Depends(get_db)):
    q = get_question_by_id(db, question_id)
    if not q:
        raise HTTPException(status_code=404, detail="Question not found.")
    return q
