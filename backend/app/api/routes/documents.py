from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import User
from backend.app.schemas.entities import DocumentChunkSchema, UploadedDocumentSchema
from backend.app.services.document_service import (
    delete_document,
    get_document_detail,
    get_user_documents,
    search_document_chunks,
    upload_and_process_document,
)

router = APIRouter(prefix="/documents", tags=["Documents"])


def _resolve_owner_id(user: Optional[User]) -> str:
    return user.id if user else "user-aarav-sharma"


@router.get("", response_model=List[UploadedDocumentSchema])
def list_documents(
    examId: Optional[str] = Query(None),
    subjectId: Optional[str] = Query(None),
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    return get_user_documents(db, _resolve_owner_id(user), exam_id=examId, subject_id=subjectId)


@router.post("/upload", response_model=UploadedDocumentSchema, status_code=201)
def upload_document(
    file: UploadFile = File(...),
    examId: str = Form("jee-main"),
    subjectId: Optional[str] = Form(None),
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    return upload_and_process_document(db, file, examId, subjectId, _resolve_owner_id(user))


@router.get("/{document_id}", response_model=UploadedDocumentSchema)
def get_document(
    document_id: str,
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    return get_document_detail(db, document_id, _resolve_owner_id(user))


@router.get("/{document_id}/chunks", response_model=List[DocumentChunkSchema])
def search_chunks(
    document_id: str,
    q: str = Query(""),
    limit: int = Query(8, ge=1, le=25),
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    return search_document_chunks(db, document_id, _resolve_owner_id(user), query=q, limit=limit)


@router.delete("/{document_id}")
def remove_document(
    document_id: str,
    user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    success = delete_document(db, document_id, _resolve_owner_id(user))
    if not success:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"status": "deleted"}
