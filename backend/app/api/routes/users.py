from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user
from backend.app.models.entities import User
from backend.app.schemas.entities import UserProfileSchema, UserUpdateRequest
from backend.app.services.auth_service import to_user_profile, list_all_users

router = APIRouter(prefix="/users", tags=["Users"])

@router.get("", response_model=List[UserProfileSchema])
def list_users(db: Session = Depends(get_db)):
    return list_all_users(db)

@router.get("/me", response_model=UserProfileSchema)
def get_user_profile(user: User = Depends(get_current_user)):
    return to_user_profile(user)

@router.patch("/me", response_model=UserProfileSchema)
def update_user_profile(
    updates: UserUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if updates.name is not None:
        user.name = updates.name
    if updates.email is not None:
        user.email = updates.email
    if updates.targetExamId is not None:
        user.target_exam_id = updates.targetExamId
    if updates.examYear is not None:
        user.exam_year = updates.examYear
    if updates.targetScore is not None:
        user.target_score = updates.targetScore
    if updates.preparationStage is not None:
        user.preparation_stage = updates.preparationStage
    if updates.dailyGoalQuestions is not None:
        user.daily_goal_questions = updates.dailyGoalQuestions
    if updates.dailyCompletedQuestions is not None:
        user.daily_completed_questions = updates.dailyCompletedQuestions

    db.commit()
    db.refresh(user)
    return to_user_profile(user)
