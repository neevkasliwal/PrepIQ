from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.schemas.entities import (
    ExamConfigurationSchema,
    SubjectSchema,
    ChapterSchema,
    TopicSchema
)
from backend.app.services.exam_service import (
    get_all_exams,
    get_exam_config,
    get_subjects_by_exam,
    get_chapters,
    get_topics_by_chapter
)

router = APIRouter(tags=["Exams & Syllabus"])

@router.get("/exams", response_model=List[ExamConfigurationSchema])
def list_exams(db: Session = Depends(get_db)):
    return get_all_exams(db)

@router.get("/exams/{exam_id}/config", response_model=ExamConfigurationSchema)
def get_config(exam_id: str, db: Session = Depends(get_db)):
    config = get_exam_config(db, exam_id)
    if not config:
        raise HTTPException(status_code=404, detail="Exam configuration not found.")
    return config

@router.get("/exams/{exam_id}/subjects", response_model=List[SubjectSchema])
def get_subjects(exam_id: str, db: Session = Depends(get_db)):
    return get_subjects_by_exam(db, exam_id)

@router.get("/chapters", response_model=List[ChapterSchema])
def list_chapters(
    subjectId: Optional[str] = None,
    examId: Optional[str] = None,
    db: Session = Depends(get_db)
):
    return get_chapters(db, subject_id=subjectId, exam_id=examId)

@router.get("/topics", response_model=List[TopicSchema])
def list_topics(
    chapterId: Optional[str] = None,
    db: Session = Depends(get_db)
):
    return get_topics_by_chapter(db, chapter_id=chapterId)
