from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.db import get_db
from app.models.enums import AlertType, InventoryStatus, UserRole
from app.models.identity import User
from app.schemas.common import PaginationEnvelope
from app.schemas.logistics import AlertOut, InventoryAdjustRequest, InventoryRowOut
from app.services import inventory_service

router = APIRouter(tags=["Inventory & Alerts"])

INVENTORY_ROLES = (UserRole.LOCAL_MGR, UserRole.REGIONAL_MGR, UserRole.ADMIN)


@router.get("/warehouse/inventory", response_model=PaginationEnvelope[InventoryRowOut])
def list_inventory(
    status_filter: InventoryStatus | None = Query(default=None, alias="status"),
    q: str | None = None,
    warehouse_id: UUID | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(*INVENTORY_ROLES)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[InventoryRowOut]:
    return inventory_service.list_warehouse_inventory(
        db, current_user, status_filter, q, warehouse_id, page, page_size
    )


@router.post("/warehouse/inventory/adjust", response_model=InventoryRowOut)
def adjust_inventory(
    payload: InventoryAdjustRequest,
    current_user: User = Depends(require_roles(*INVENTORY_ROLES)),
    db: Session = Depends(get_db),
) -> InventoryRowOut:
    return inventory_service.adjust_warehouse_inventory(db, current_user, payload)


@router.get("/alerts", response_model=PaginationEnvelope[AlertOut])
def list_alerts(
    is_resolved: bool | None = None,
    alert_type: AlertType | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(*INVENTORY_ROLES)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[AlertOut]:
    return inventory_service.list_alerts(db, current_user, is_resolved, alert_type, page, page_size)
