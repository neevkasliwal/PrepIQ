from typing import List, Optional
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import ExamReference
from backend.app.schemas.entities import ExamReferenceSchema

router = APIRouter(prefix="/references", tags=["References & Syllabi"])

@router.get("", response_model=List[ExamReferenceSchema])
def list_references(
    examId: Optional[str] = None,
    sourceType: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(ExamReference)
    if examId and examId != "ALL":
        query = query.filter(ExamReference.exam_id == examId)
    if sourceType and sourceType != "ALL":
        query = query.filter(ExamReference.source_type == sourceType)
    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        query = query.filter(ExamReference.title.ilike(term))
    refs = query.all()

    return [
        ExamReferenceSchema(
            id=r.id,
            title=r.title,
            examId=r.exam_id,
            year=r.year,
            sourceOrganization=r.source_organization,
            sourceType=r.source_type,
            officialUrl=r.official_url,
            verifiedDate=r.verified_date,
            subjectId=r.subject_id,
            chapterId=r.chapter_id,
            description=r.description or "",
            isOfficial=r.is_official
        )
        for r in refs
    ]
