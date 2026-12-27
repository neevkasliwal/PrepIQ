from typing import List
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.dependencies import get_current_user
from backend.app.models.entities import User
from backend.app.schemas.entities import (
    UserRegisterRequest,
    UserLoginRequest,
    AuthResponse,
    AuthActivitySchema,
    UserProfileSchema,
    VerifyPasswordRequest,
    VerifyPasswordResponse
)
from backend.app.services.auth_service import (
    register_user,
    login_user,
    verify_user_password,
    to_user_profile,
    list_auth_activity,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.post("/register", response_model=AuthResponse, status_code=201)
def register(req: UserRegisterRequest, db: Session = Depends(get_db)):
    return register_user(db, req)

@router.post("/login", response_model=AuthResponse)
def login(req: UserLoginRequest, db: Session = Depends(get_db)):
    return login_user(db, req)

@router.post("/verify-password", response_model=VerifyPasswordResponse)
def verify_password_endpoint(req: VerifyPasswordRequest, db: Session = Depends(get_db)):
    return verify_user_password(db, req)

@router.get("/me", response_model=UserProfileSchema)
def get_me(user: User = Depends(get_current_user)):
    return to_user_profile(user)

@router.get("/activity", response_model=List[AuthActivitySchema])
def get_auth_activity(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_auth_activity(db, limit=limit)
