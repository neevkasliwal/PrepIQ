from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import FormulaCard
from backend.app.schemas.entities import FormulaCardSchema

router = APIRouter(prefix="/formulas", tags=["Formula Cards"])

@router.get("", response_model=List[FormulaCardSchema])
def list_formulas(
    subjectId: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(FormulaCard)
    if subjectId and subjectId != "ALL":
        query = query.filter(FormulaCard.subject_id == subjectId)
    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        query = query.filter(FormulaCard.name.ilike(term))
    cards = query.all()

    return [
        FormulaCardSchema(
            id=c.id,
            name=c.name,
            formulaLatex=c.formula_latex,
            explanation=c.explanation,
            variableDefinitions=c.variable_definitions or [],
            subjectId=c.subject_id,
            chapterId=c.chapter_id,
            topicId=c.topic_id,
            relatedQuestionIds=c.related_question_ids or [],
            isBookmarked=c.is_bookmarked
        )
        for c in cards
    ]

@router.post("/{formula_id}/toggle-bookmark")
def toggle_formula_bookmark(
    formula_id: str,
    db: Session = Depends(get_db)
):
    c = db.query(FormulaCard).filter(FormulaCard.id == formula_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Formula card not found.")
    c.is_bookmarked = not c.is_bookmarked
    db.commit()
    return {"id": c.id, "isBookmarked": c.is_bookmarked}
