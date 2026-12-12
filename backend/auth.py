"""
CattleEye – authentication for the FastAPI backend.

The login system itself (register, login, refresh, e-mail verification, 2FA ...) is the separate
"secure-auth-service" (Node.js). It signs a short-lived JWT (HS256). THIS file only VERIFIES that
token, so FastAPI knows who is calling and can protect /predict and /history.

Both services must share:  JWT_ACCESS_SECRET, JWT_ISSUER, JWT_AUDIENCE  and the same MongoDB database.
"""
import os
from typing import Optional

import jwt  # PyJWT
from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from database.db import users

load_dotenv()

JWT_SECRET = os.getenv("JWT_ACCESS_SECRET", "")
JWT_ISSUER = os.getenv("JWT_ISSUER", "secure-auth-service")
JWT_AUDIENCE = os.getenv("JWT_AUDIENCE", "secure-auth-clients")

# Fail fast: a missing/short secret must never silently disable security.
if len(JWT_SECRET) < 32:
    raise RuntimeError(
        "JWT_ACCESS_SECRET is missing or shorter than 32 characters. "
        "It must be set and identical to the auth service's JWT_ACCESS_SECRET."
    )

bearer = HTTPBearer(auto_error=False)


def _unauthorized(code: str, message: str) -> HTTPException:
    return HTTPException(
        status_code=401,
        detail={"code": code, "message": message},
        headers={"WWW-Authenticate": "Bearer"},
    )


def _verify_token(token: str) -> dict:
    """Checks signature, expiry, issuer and audience. The algorithm is PINNED to HS256."""
    try:
        return jwt.decode(
            token,
            JWT_SECRET,
            algorithms=["HS256"],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            options={"require": ["exp", "sub", "iss", "aud"]},
        )
    except jwt.PyJWTError:
        raise _unauthorized("TOKEN_INVALID", "Invalid or expired access token")


def _load_user(payload: dict) -> dict:
    """
    Looks the user up in MongoDB. This gives INSTANT revocation: after a password change,
    "log out everywhere" or an account ban the old token stops working immediately.
    The role is read from the database, never trusted from the token.
    """
    try:
        oid = ObjectId(payload["sub"])
    except (InvalidId, TypeError, KeyError):
        raise _unauthorized("TOKEN_INVALID", "Invalid access token")

    doc = users.find_one(
        {"_id": oid},
        {"email": 1, "name": 1, "role": 1, "isActive": 1, "tokenVersion": 1},
    )
    if (
        not doc
        or not doc.get("isActive", False)
        or doc.get("tokenVersion", 0) != payload.get("tv")
    ):
        raise _unauthorized("TOKEN_INVALID", "Session is no longer valid")

    return {
        "id": str(doc["_id"]),
        "email": doc.get("email"),
        "name": doc.get("name"),
        "role": doc.get("role", "user"),
    }


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
) -> dict:
    """Use on routes that REQUIRE login:  user: dict = Depends(get_current_user)"""
    if creds is None:
        raise _unauthorized("TOKEN_MISSING", "Missing access token")
    return _load_user(_verify_token(creds.credentials))


def get_optional_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
) -> Optional[dict]:
    """Login is optional: returns None for guests, but a PRESENT bad token is still rejected."""
    if creds is None:
        return None
    return _load_user(_verify_token(creds.credentials))


def require_role(*roles: str):
    """Use on admin routes:  Depends(require_role("admin"))"""

    def checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(
                status_code=403,
                detail={"code": "FORBIDDEN", "message": "You do not have permission"},
            )
        return user

    return checker
