from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.db import get_db
from app.models.enums import OrderStatus, UserRole
from app.models.identity import User
from app.schemas.common import PaginationEnvelope
from app.schemas.orders import (
    AssignAgentRequest,
    AssignAgentResponse,
    WarehouseAgentOut,
    WarehouseOrderOut,
)
from app.services import order_service

router = APIRouter(tags=["Warehouse Orders & Dispatch"])


@router.get("/warehouse/orders", response_model=PaginationEnvelope[WarehouseOrderOut])
def list_warehouse_orders(
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    unassigned: bool | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.LOCAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[WarehouseOrderOut]:
    return order_service.list_warehouse_orders(
        db, current_user, status_filter, unassigned, page, page_size
    )


@router.get("/warehouse/agents", response_model=list[WarehouseAgentOut])
def list_agents(
    available: bool | None = None,
    current_user: User = Depends(require_roles(UserRole.LOCAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> list[WarehouseAgentOut]:
    return order_service.list_warehouse_agents(db, current_user, available=available)


@router.post("/orders/{order_id}/assign-agent", response_model=AssignAgentResponse)
def assign_agent(
    order_id: UUID,
    payload: AssignAgentRequest,
    current_user: User = Depends(require_roles(UserRole.LOCAL_MGR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AssignAgentResponse:
    return order_service.assign_delivery_agent(
        db, order_id, payload.delivery_agent_id, current_user
    )
