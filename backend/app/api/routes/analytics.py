from typing import Dict, Any, List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import User
from backend.app.schemas.entities import DashboardOverviewSchema
from backend.app.services.analytics_service import (
    get_dashboard_overview,
    get_latest_qualifying_attempt_analysis,
    get_weak_areas,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("/overview", response_model=DashboardOverviewSchema)
def get_analytics_overview(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    return get_dashboard_overview(db, user)

@router.get("/latest-attempt")
def get_latest_attempt_analysis(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    return get_latest_qualifying_attempt_analysis(db, user_id)

@router.get("/weak-areas")
def get_weak_area_diagnostics(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    user_id = user.id if user else "user-aarav-sharma"
    return get_weak_areas(db, user_id)
