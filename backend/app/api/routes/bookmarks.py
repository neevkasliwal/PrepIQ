import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import Bookmark, Notebook, Question, User
from backend.app.schemas.entities import (
    BookmarkItemSchema,
    BookmarkCreateRequest,
    NotebookSchema,
    NotebookCreateRequest
)
from backend.app.services.question_service import to_question_schema

router = APIRouter(tags=["Bookmarks & Notebooks"])

# Notebooks
@router.get("/notebooks", response_model=List[NotebookSchema])
def list_notebooks(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    notebooks = db.query(Notebook).all()
    return [
        NotebookSchema(
            id=nb.id,
            title=nb.title,
            description=nb.description or "",
            color=nb.color or "#3b82f6",
            itemCount=nb.item_count or 0,
            createdAt=nb.created_at
        )
        for nb in notebooks
    ]

@router.post("/notebooks", response_model=NotebookSchema, status_code=201)
def create_notebook(
    req: NotebookCreateRequest,
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    nb = Notebook(
        id=f"nb-{uuid.uuid4().hex[:8]}",
        user_id=user_id,
        title=req.title,
        description=req.description,
        color=req.color,
        item_count=0,
        created_at=datetime.now(timezone.utc).isoformat()
    )
    db.add(nb)
    db.commit()
    db.refresh(nb)
    return NotebookSchema(
        id=nb.id,
        title=nb.title,
        description=nb.description or "",
        color=nb.color or "#3b82f6",
        itemCount=0,
        createdAt=nb.created_at
    )

# Bookmarks
@router.get("/bookmarks", response_model=List[BookmarkItemSchema])
def list_bookmarks(
    notebookId: Optional[str] = None,
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    query = db.query(Bookmark)
    if notebookId and notebookId != "ALL":
        query = query.filter(Bookmark.notebook_id == notebookId)
    bookmarks = query.all()

    results = []
    for bm in bookmarks:
        q = db.query(Question).filter(Question.id == bm.question_id).first()
        results.append(BookmarkItemSchema(
            id=bm.id,
            questionId=bm.question_id,
            question=to_question_schema(q) if q else None,
            notebookId=bm.notebook_id,
            savedAt=bm.saved_at,
            notes=bm.notes
        ))
    return results

@router.post("/bookmarks", response_model=BookmarkItemSchema, status_code=201)
def add_bookmark(
    req: BookmarkCreateRequest,
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    bm = Bookmark(
        id=f"bm-{uuid.uuid4().hex[:8]}",
        user_id=user_id,
        question_id=req.questionId,
        notebook_id=req.notebookId,
        saved_at=datetime.now(timezone.utc).isoformat(),
        notes=req.notes
    )
    db.add(bm)

    # Update notebook item count
    nb = db.query(Notebook).filter(Notebook.id == req.notebookId).first()
    if nb:
        nb.item_count += 1

    # Update question bookmarked flag
    q = db.query(Question).filter(Question.id == req.questionId).first()
    if q:
        q.bookmarked = True

    db.commit()
    db.refresh(bm)

    return BookmarkItemSchema(
        id=bm.id,
        questionId=bm.question_id,
        question=to_question_schema(q) if q else None,
        notebookId=bm.notebook_id,
        savedAt=bm.saved_at,
        notes=bm.notes
    )

@router.delete("/bookmarks/{bookmark_id}")
def remove_bookmark(
    bookmark_id: str,
    db: Session = Depends(get_db)
):
    bm = db.query(Bookmark).filter(Bookmark.id == bookmark_id).first()
    if not bm:
        raise HTTPException(status_code=404, detail="Bookmark not found.")

    # Decrement notebook item count
    nb = db.query(Notebook).filter(Notebook.id == bm.notebook_id).first()
    if nb and nb.item_count > 0:
        nb.item_count -= 1

    # Unflag question if no other bookmarks
    other = db.query(Bookmark).filter(Bookmark.question_id == bm.question_id, Bookmark.id != bm.id).first()
    if not other:
        q = db.query(Question).filter(Question.id == bm.question_id).first()
        if q:
            q.bookmarked = False

    db.delete(bm)
    db.commit()
    return {"status": "removed"}
