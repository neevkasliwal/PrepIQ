from datetime import datetime
from typing import List, Optional
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from backend.app.models.entities import User, AuthActivity, local_now
from backend.app.schemas.entities import (
    UserRegisterRequest,
    UserLoginRequest,
    UserProfileSchema,
    AuthResponse,
    AuthActivitySchema,
    VerifyPasswordRequest,
    VerifyPasswordResponse
)
from backend.app.core.security import get_password_hash, verify_password, create_access_token

def _format_local_timestamp(dt: Optional[datetime]) -> str:
    if not dt:
        return ""
    tz_label = datetime.now().astimezone().tzname() or "Local"
    return dt.strftime(f"%Y-%m-%d %I:%M:%S %p {tz_label}")

def _log_auth_event(
    db: Session,
    event_type: str,
    status_label: str,
    email: str,
    name: str = "",
    user_id: Optional[str] = None,
    target_exam_id: str = "",
) -> AuthActivity:
    now = local_now()
    entry = AuthActivity(
        user_id=user_id,
        event_type=event_type,
        status=status_label,
        name=name,
        email=email,
        target_exam_id=target_exam_id,
        created_at=now,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    user_part = f" name={name!r}" if name else ""
    exam_part = f" exam={target_exam_id}" if target_exam_id else ""
    id_part = f" user_id={user_id}" if user_id else ""
    print(f"[{_format_local_timestamp(now)}] [AUTH {event_type} - {status_label}] email={email}{user_part}{exam_part}{id_part}", flush=True)
    return entry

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
        _log_auth_event(db, "REGISTER", "FAILED", email_norm, name=name_clean, target_exam_id=req.targetExamId)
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

    _log_auth_event(
        db,
        "REGISTER",
        "SUCCESS",
        user.email,
        name=user.name,
        user_id=user.id,
        target_exam_id=user.target_exam_id,
    )

    token = create_access_token(user.id)
    return AuthResponse(user=to_user_profile(user), token=token)

def login_user(db: Session, req: UserLoginRequest) -> AuthResponse:
    email_norm = req.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm).first()
    if not user or not verify_password(req.password, user.hashed_password):
        _log_auth_event(
            db,
            "LOGIN",
            "FAILED",
            email_norm,
            name=user.name if user else "",
            user_id=user.id if user else None,
            target_exam_id=user.target_exam_id if user else "",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password."
        )

    _log_auth_event(
        db,
        "LOGIN",
        "SUCCESS",
        user.email,
        name=user.name,
        user_id=user.id,
        target_exam_id=user.target_exam_id,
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

def list_all_users(db: Session) -> List[UserProfileSchema]:
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [to_user_profile(u) for u in users]

def list_auth_activity(db: Session, limit: int = 50) -> List[AuthActivitySchema]:
    rows = (
        db.query(AuthActivity)
        .order_by(AuthActivity.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        AuthActivitySchema(
            id=row.id,
            eventType=row.event_type,
            status=row.status,
            userId=row.user_id,
            name=row.name or "",
            email=row.email,
            targetExamId=row.target_exam_id or "",
            timestamp=_format_local_timestamp(row.created_at),
        )
        for row in rows
    ]
