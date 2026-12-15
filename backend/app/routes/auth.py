from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.auth.security import create_token, decode_token, hash_password, token_digest, verify_password
from app.db.database import get_db
from app.db.models import RefreshToken, User

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=1024)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=1024)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


def _token_response(user: User, db: Session) -> dict:
    access, _ = create_token(user.id, "access")
    refresh, refresh_expiry = create_token(user.id, "refresh")
    db.add(RefreshToken(token_hash=token_digest(refresh), user_id=user.id, expires_at=refresh_expiry))
    return {"access_token": access, "refresh_token": refresh, "user": {"id": user.id, "name": user.name, "email": user.email}}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="Email is already registered")
    user = User(name=payload.name.strip(), email=email, password_hash=hash_password(payload.password))
    if not user.name:
        raise HTTPException(status_code=422, detail="Name cannot be blank")
    db.add(user)
    db.flush()
    result = _token_response(user, db)
    db.commit()
    return result


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password", headers={"WWW-Authenticate": "Bearer"})
    result = _token_response(user, db)
    db.commit()
    return result


@router.post("/refresh")
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    try:
        claims = decode_token(payload.refresh_token, "refresh")
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")
    stored = db.get(RefreshToken, token_digest(payload.refresh_token))
    now = datetime.now(timezone.utc)
    if stored is None or stored.revoked_at is not None or stored.user_id != claims["sub"]:
        raise HTTPException(status_code=401, detail="Refresh token is revoked or unknown")
    expiry = stored.expires_at
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if expiry <= now:
        raise HTTPException(status_code=401, detail="Refresh token has expired")
    user = db.get(User, stored.user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    stored.revoked_at = now
    result = _token_response(user, db)
    db.commit()
    return {"access_token": result["access_token"], "refresh_token": result["refresh_token"]}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"id": user.id, "name": user.name, "email": user.email}
