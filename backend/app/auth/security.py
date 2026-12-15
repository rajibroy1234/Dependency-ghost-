from __future__ import annotations

import hashlib
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from pwdlib import PasswordHash

password_hash = PasswordHash.recommended()
JWT_SECRET = os.getenv("GHOST_CANVAS_JWT_SECRET") or os.getenv("JWT_SECRET") or os.getenv("SECRET_KEY")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_MINUTES = int(os.getenv("ACCESS_TOKEN_MINUTES", "30"))
REFRESH_TOKEN_DAYS = int(os.getenv("REFRESH_TOKEN_DAYS", "30"))


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, encoded: str) -> bool:
    try:
        return password_hash.verify(password, encoded)
    except (ValueError, TypeError):
        return False


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_token(user_id: str, token_type: str) -> tuple[str, datetime]:
    if not JWT_SECRET:
        raise RuntimeError("Set JWT_SECRET (or SECRET_KEY) before using authentication")
    now = datetime.now(timezone.utc)
    expires = now + (timedelta(minutes=ACCESS_TOKEN_MINUTES) if token_type == "access" else timedelta(days=REFRESH_TOKEN_DAYS))
    encoded = jwt.encode({"sub": user_id, "type": token_type, "jti": str(uuid.uuid4()), "iat": now, "exp": expires}, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return encoded, expires


def decode_token(token: str, expected_type: str) -> dict[str, Any]:
    if not JWT_SECRET:
        raise RuntimeError("Set JWT_SECRET (or SECRET_KEY) before using authentication")
    try:
        claims = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if claims.get("type") != expected_type or not claims.get("sub"):
            raise jwt.InvalidTokenError("Invalid token type or subject")
        return claims
    except jwt.PyJWTError as exc:
        raise ValueError("Invalid or expired token") from exc
