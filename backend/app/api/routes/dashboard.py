from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user_optional
from backend.app.models.entities import User
from backend.app.schemas.entities import DashboardOverviewSchema
from backend.app.services.analytics_service import get_dashboard_overview

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

@router.get("/overview", response_model=DashboardOverviewSchema)
def get_overview(
    user: User = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    return get_dashboard_overview(db, user)
