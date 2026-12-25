from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models.enums import ReferenceType
from app.models.platform import Notification
from app.schemas.common import to_iso_utc
from app.schemas.logistics import NotificationListOut, NotificationOut


def create_notification(
    db: Session,
    user_id: UUID,
    notif_type: str,
    title: str,
    body: str,
    reference_type: ReferenceType | None = None,
    reference_id: UUID | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        type=notif_type,
        title=title[:150],
        body=body,
        reference_type=reference_type,
        reference_id=reference_id,
        is_read=False,
    )
    db.add(notif)
    return notif


def serialize_notification(n: Notification) -> NotificationOut:
    return NotificationOut(
        id=n.id,
        type=n.type,
        title=n.title,
        body=n.body,
        reference_type=n.reference_type,
        reference_id=n.reference_id,
        is_read=n.is_read,
        created_at=to_iso_utc(n.created_at) or "",
    )


def list_notifications(
    db: Session,
    user_id: UUID,
    unread: bool | None,
    page: int,
    page_size: int,
) -> NotificationListOut:
    stmt = select(Notification).where(Notification.user_id == user_id)
    if unread is True:
        stmt = stmt.where(Notification.is_read.is_(False))
    elif unread is False:
        stmt = stmt.where(Notification.is_read.is_(True))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    unread_count = (
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user_id, Notification.is_read.is_(False))
        )
        or 0
    )

    rows = db.scalars(
        stmt.order_by(Notification.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return NotificationListOut(
        items=[serialize_notification(n) for n in rows],
        page=page,
        page_size=page_size,
        total=total,
        unread_count=unread_count,
    )


def mark_notification_read(
    db: Session,
    notification_id: UUID,
    user_id: UUID,
) -> NotificationOut:
    notif = db.scalar(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == user_id,
        )
    )
    if notif is None:
        raise AppError(404, "NOT_FOUND", "Notification not found")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return serialize_notification(notif)
