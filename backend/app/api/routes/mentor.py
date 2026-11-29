from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import User
from backend.app.schemas.entities import ChatMessageSchema, SendMessageRequest
from backend.app.services.mentor_service import (
    process_mentor_message,
    get_chat_history,
    clear_chat_history
)

router = APIRouter(prefix="/chat", tags=["AI Mentor"])

@router.get("/messages", response_model=List[ChatMessageSchema])
def get_messages(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    return get_chat_history(db, user)

@router.post("/messages", response_model=ChatMessageSchema)
def post_message(
    req: SendMessageRequest,
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    return process_mentor_message(db, user, req.content)

@router.delete("/messages")
def clear_messages(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    clear_chat_history(db, user)
    return {"status": "cleared"}
