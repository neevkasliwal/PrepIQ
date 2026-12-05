from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from backend.app.models.entities import User
from backend.app.schemas.entities import (
    UserRegisterRequest,
    UserLoginRequest,
    UserProfileSchema,
    AuthResponse,
    VerifyPasswordRequest,
    VerifyPasswordResponse
)
from backend.app.core.security import get_password_hash, verify_password, create_access_token

def register_user(db: Session, req: UserRegisterRequest) -> AuthResponse:
    email_norm = req.email.strip().lower()
    name_clean = req.name.strip()
    if not name_clean:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Full name is required."
        )
    if len(req.password) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 6 characters."
        )

    existing = db.query(User).filter(User.email == email_norm).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists."
        )

    user = User(
        name=name_clean,
        email=email_norm,
        hashed_password=get_password_hash(req.password),
        target_exam_id=req.targetExamId,
        exam_year=req.examYear,
        target_score=req.targetScore,
        preparation_stage="Beginner",
        selected_subjects=["sub-phy", "sub-chem", "sub-math"]
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return AuthResponse(user=to_user_profile(user), token=token)

def login_user(db: Session, req: UserLoginRequest) -> AuthResponse:
    email_norm = req.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm).first()
    if not user or not verify_password(req.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password."
        )

    token = create_access_token(user.id)
    return AuthResponse(user=to_user_profile(user), token=token)

def verify_user_password(db: Session, req: VerifyPasswordRequest) -> VerifyPasswordResponse:
    email_norm = req.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm).first()
    if not user or not req.password or not verify_password(req.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid password."
        )
    return VerifyPasswordResponse(verified=True)

def to_user_profile(user: User) -> UserProfileSchema:
    return UserProfileSchema(
        id=user.id,
        name=user.name,
        email=user.email,
        avatarUrl=user.avatar_url or "",
        targetExamId=user.target_exam_id,
        examYear=user.exam_year,
        targetScore=user.target_score,
        preparationStage=user.preparation_stage,
        selectedSubjects=user.selected_subjects or [],
        joinedDate=user.joined_date,
        dailyGoalQuestions=user.daily_goal_questions,
        dailyCompletedQuestions=user.daily_completed_questions
    )
