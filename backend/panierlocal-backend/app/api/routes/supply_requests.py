from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.db import get_db
from app.models.enums import SupplyOrigin, SupplyStatus, UserRole
from app.models.identity import User
from app.schemas.common import PaginationEnvelope
from app.schemas.logistics import (
    SupplyRequestCreate,
    SupplyRequestDispatch,
    SupplyRequestOut,
    SupplyRequestReceive,
    SupplyRequestReject,
)
from app.services import supply_service

router = APIRouter(tags=["Supply Requests & RDC Reception"])


@router.get(
    "/suppliers/supply-requests",
    response_model=PaginationEnvelope[SupplyRequestOut],
)
def list_supplier_supply_requests(
    status_filter: SupplyStatus | None = Query(default=None, alias="status"),
    origin: SupplyOrigin | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[SupplyRequestOut]:
    return supply_service.list_supply_requests(
        db, current_user, status_filter, origin, page, page_size
    )


@router.post(
    "/suppliers/supply-requests",
    response_model=SupplyRequestOut,
    status_code=status.HTTP_201_CREATED,
)
def create_supplier_supply_request(
    payload: SupplyRequestCreate,
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> SupplyRequestOut:
    return supply_service.create_supply_request(db, current_user, payload)


@router.post(
    "/suppliers/supply-requests/{supply_id}/dispatch",
    response_model=SupplyRequestOut,
)
def dispatch_supplier_supply_request(
    supply_id: UUID,
    payload: SupplyRequestDispatch,
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> SupplyRequestOut:
    return supply_service.dispatch_supply_request(db, supply_id, current_user, payload)


@router.get("/rdc/supplies", response_model=PaginationEnvelope[SupplyRequestOut])
def list_rdc_supplies(
    status_filter: SupplyStatus | None = Query(default=None, alias="status"),
    origin: SupplyOrigin | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.REGIONAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[SupplyRequestOut]:
    return supply_service.list_supply_requests(
        db, current_user, status_filter, origin, page, page_size
    )


@router.post("/rdc/supplies/{supply_id}/approve", response_model=SupplyRequestOut)
def approve_rdc_supply(
    supply_id: UUID,
    current_user: User = Depends(require_roles(UserRole.REGIONAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> SupplyRequestOut:
    return supply_service.approve_supply_request(db, supply_id, current_user)


@router.post("/rdc/supplies/{supply_id}/reject", response_model=SupplyRequestOut)
def reject_rdc_supply(
    supply_id: UUID,
    payload: SupplyRequestReject,
    current_user: User = Depends(require_roles(UserRole.REGIONAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> SupplyRequestOut:
    return supply_service.reject_supply_request(db, supply_id, current_user, payload)


@router.post("/rdc/supplies/{supply_id}/receive", response_model=SupplyRequestOut)
def receive_rdc_supply(
    supply_id: UUID,
    payload: SupplyRequestReceive,
    current_user: User = Depends(require_roles(UserRole.REGIONAL_MGR)),
    db: Session = Depends(get_db),
) -> SupplyRequestOut:
    return supply_service.receive_supply_request(db, supply_id, current_user, payload)
