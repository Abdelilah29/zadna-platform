from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.db import get_db
from app.models.enums import TransferStatus, TransferType, UserRole
from app.models.identity import User
from app.schemas.common import PaginationEnvelope
from app.schemas.logistics import (
    TransferCreate,
    TransferDispatchRequest,
    TransferOut,
    TransferReceiveRequest,
    TransferRejectRequest,
)
from app.services import transfer_service

router = APIRouter(prefix="/transfers", tags=["Stock Transfers"])

TRANSFER_ROLES = (UserRole.LOCAL_MGR, UserRole.REGIONAL_MGR, UserRole.ADMIN)


@router.get("", response_model=PaginationEnvelope[TransferOut])
def list_transfers(
    status_filter: TransferStatus | None = Query(default=None, alias="status"),
    transfer_type: TransferType | None = None,
    direction: str | None = Query(default=None, pattern="^(inbound|outbound)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(*TRANSFER_ROLES)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[TransferOut]:
    return transfer_service.list_transfers(
        db, current_user, status_filter, transfer_type, direction, page, page_size
    )


@router.post("", response_model=TransferOut, status_code=status.HTTP_201_CREATED)
def create_transfer(
    payload: TransferCreate,
    current_user: User = Depends(require_roles(UserRole.LOCAL_MGR, UserRole.REGIONAL_MGR)),
    db: Session = Depends(get_db),
) -> TransferOut:
    return transfer_service.create_transfer(db, current_user, payload)


@router.patch("/{transfer_id}/approve", response_model=TransferOut)
def approve_transfer(
    transfer_id: UUID,
    current_user: User = Depends(require_roles(UserRole.REGIONAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> TransferOut:
    return transfer_service.approve_transfer(db, transfer_id, current_user)


@router.patch("/{transfer_id}/dispatch", response_model=TransferOut)
def dispatch_transfer(
    transfer_id: UUID,
    payload: TransferDispatchRequest,
    current_user: User = Depends(require_roles(UserRole.REGIONAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> TransferOut:
    return transfer_service.dispatch_transfer(db, transfer_id, current_user, payload)


@router.patch("/{transfer_id}/receive", response_model=TransferOut)
def receive_transfer(
    transfer_id: UUID,
    payload: TransferReceiveRequest,
    current_user: User = Depends(require_roles(*TRANSFER_ROLES)),
    db: Session = Depends(get_db),
) -> TransferOut:
    return transfer_service.receive_transfer(db, transfer_id, current_user, payload)


@router.patch("/{transfer_id}/reject", response_model=TransferOut)
def reject_transfer(
    transfer_id: UUID,
    payload: TransferRejectRequest,
    current_user: User = Depends(require_roles(UserRole.REGIONAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> TransferOut:
    return transfer_service.reject_transfer(db, transfer_id, current_user, payload)


@router.patch("/{transfer_id}/cancel", response_model=TransferOut)
def cancel_transfer(
    transfer_id: UUID,
    current_user: User = Depends(require_roles(*TRANSFER_ROLES)),
    db: Session = Depends(get_db),
) -> TransferOut:
    return transfer_service.cancel_transfer(db, transfer_id, current_user)
