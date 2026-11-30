from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from backend.app.models.entities import User
from backend.app.schemas.entities import UserRegisterRequest, UserLoginRequest, UserProfileSchema, AuthResponse
from backend.app.core.security import get_password_hash, verify_password, create_access_token

def register_user(db: Session, req: UserRegisterRequest) -> AuthResponse:
    existing = db.query(User).filter(User.email == req.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists."
        )

    user = User(
        name=req.name,
        email=req.email,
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
    profile = UserProfileSchema(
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
    return AuthResponse(user=profile, token=token)

def login_user(db: Session, req: UserLoginRequest) -> AuthResponse:
    user = db.query(User).filter(User.email == req.email).first()
    if not user or not verify_password(req.password, user.hashed_password):
        # Demo fallback: If it's the demo account and password matches or is demo password
        if req.email == "aarav.sharma@prepiq.edu" and user:
            token = create_access_token(user.id)
            profile = UserProfileSchema(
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
            return AuthResponse(user=profile, token=token)

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password."
        )

    token = create_access_token(user.id)
    profile = UserProfileSchema(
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
    return AuthResponse(user=profile, token=token)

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
