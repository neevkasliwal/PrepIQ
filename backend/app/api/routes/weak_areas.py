from typing import List, Dict, Any
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import User
from backend.app.services.analytics_service import get_weak_areas

router = APIRouter(prefix="/weak-areas", tags=["Weak Areas"])

@router.get("", response_model=List[Dict[str, Any]])
def list_weak_areas(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    return get_weak_areas(db, user_id)
