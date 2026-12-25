from collections.abc import Callable
from uuid import UUID

from fastapi import Depends, Header
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.db import get_db
from app.core.errors import AppError
from app.core.security import decode_access_token
from app.models.enums import UserRole
from app.models.identity import User


def get_current_user(
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise AppError(401, "NOT_AUTHENTICATED", "Missing or invalid Authorization header")
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise AppError(401, "NOT_AUTHENTICATED", "Missing authentication token")

    payload = decode_access_token(token)
    try:
        user_id = UUID(str(payload.get("sub")))
    except (ValueError, TypeError) as exc:
        raise AppError(401, "NOT_AUTHENTICATED", "Invalid authentication token") from exc

    user = db.scalar(
        select(User)
        .options(
            selectinload(User.supplier_profile),
            selectinload(User.assigned_warehouse),
        )
        .where(User.id == user_id)
    )
    if user is None or not user.is_active:
        raise AppError(401, "NOT_AUTHENTICATED", "User not found or inactive")
    return user


def require_roles(*roles: UserRole) -> Callable[..., User]:
    allowed = set(roles)

    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            raise AppError(
                403,
                "FORBIDDEN",
                f"Role {current_user.role.value} is not allowed for this endpoint",
            )
        return current_user

    return _dependency
