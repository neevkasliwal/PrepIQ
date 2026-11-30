from typing import List, Optional
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import User
from backend.app.schemas.entities import UploadedDocumentSchema
from backend.app.services.document_service import (
    upload_and_process_document,
    get_user_documents,
    delete_document
)

router = APIRouter(prefix="/documents", tags=["Documents"])

@router.get("", response_model=List[UploadedDocumentSchema])
def list_documents(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else None
    return get_user_documents(db, user_id)

@router.post("/upload", response_model=UploadedDocumentSchema, status_code=201)
def upload_document(
    file: UploadFile = File(...),
    examId: str = Form("jee-main"),
    subjectId: str = Form("sub-phy"),
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else None
    return upload_and_process_document(db, file, examId, subjectId, user_id)

@router.delete("/{document_id}")
def remove_document(
    document_id: str,
    db: Session = Depends(get_db)
):
    success = delete_document(db, document_id)
    if not success:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"status": "deleted"}
