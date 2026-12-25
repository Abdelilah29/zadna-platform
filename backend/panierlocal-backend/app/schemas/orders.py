from typing import Literal
from uuid import UUID

from pydantic import Field

from app.models.enums import OrderStatus, SubOrderStatus, UnitType
from app.schemas.common import BaseSchema


class OrderItemOut(BaseSchema):
    product_id: UUID
    product_name_fr: str
    unit_type: UnitType
    quantity: str
    unit_price: str
    discount_pct: str
    discount_applied: str
    line_total: str
    is_antigaspi: bool


class SubOrderSupplierBrief(BaseSchema):
    id: UUID
    farm_name_fr: str


class SubOrderOut(BaseSchema):
    id: UUID
    sub_order_number: str
    supplier: SubOrderSupplierBrief
    status: SubOrderStatus
    subtotal_dzd: str
    discount_total_dzd: str
    total_dzd: str
    confirmed_at: str | None = None
    ready_at: str | None = None
    delivered_at: str | None = None
    rejection_reason: str | None = None
    allowed_transitions: list[SubOrderStatus]
    items: list[OrderItemOut]


class DeliveryAgentBrief(BaseSchema):
    full_name: str
    phone: str


class DeliveryAgentAssignedBrief(BaseSchema):
    id: UUID
    full_name: str
    phone: str


class OrderOut(BaseSchema):
    id: UUID
    order_number: str
    status: OrderStatus
    subtotal_dzd: str
    discount_total_dzd: str
    delivery_fee_dzd: str
    total_dzd: str
    payment_method: str
    delivery_address: str
    delivery_phone: str
    customer_note: str | None = None
    delivery_code: str | None = None
    delivery_agent: DeliveryAgentBrief | None = None
    created_at: str
    delivered_at: str | None = None
    sub_orders: list[SubOrderOut]


class CheckoutRequest(BaseSchema):
    payment_method: Literal["COD"] = "COD"
    address_id: UUID | None = None
    delivery_address: str | None = Field(default=None, min_length=3)
    delivery_phone: str | None = Field(default=None, min_length=8, max_length=20)
    customer_note: str | None = None


class CheckoutResponse(BaseSchema):
    order: OrderOut
    sub_orders: list[SubOrderOut]


class TransitionRequest(BaseSchema):
    to_status: SubOrderStatus
    reason: str | None = None
    delivery_code: str | None = Field(default=None, min_length=6, max_length=6)


class TransitionResponse(BaseSchema):
    sub_order: SubOrderOut
    order_status: OrderStatus


class OrderRatingCreate(BaseSchema):
    stars: int = Field(..., ge=1, le=5)
    comment: str | None = None


class OrderRatingOut(BaseSchema):
    id: UUID
    order_id: UUID
    stars: int
    comment: str | None = None
    created_at: str


class SupplierDashboardOut(BaseSchema):
    sub_orders: dict[str, int]
    products_total: int
    products_active: int
    revenue_delivered_dzd: str
    is_verified: bool


class SupplierSubOrderCustomerBrief(BaseSchema):
    full_name: str


class SupplierSubOrderOut(BaseSchema):
    id: UUID
    sub_order_number: str
    status: SubOrderStatus
    created_at: str
    customer: SupplierSubOrderCustomerBrief
    items: list[OrderItemOut]
    total_dzd: str
    allowed_transitions: list[SubOrderStatus]


class WarehouseOrderCustomerBrief(BaseSchema):
    full_name: str
    phone: str


class WarehouseOrderOut(BaseSchema):
    id: UUID
    order_number: str
    status: OrderStatus
    customer: WarehouseOrderCustomerBrief
    total_dzd: str
    delivery_address: str
    delivery_agent: DeliveryAgentAssignedBrief | None = None
    sub_orders: list[SubOrderOut]


class WarehouseAgentOut(BaseSchema):
    id: UUID
    full_name: str
    phone: str
    is_available: bool
    active_deliveries: int


class AssignAgentRequest(BaseSchema):
    delivery_agent_id: UUID


class AssignAgentResponse(BaseSchema):
    order_id: UUID
    delivery_agent: DeliveryAgentAssignedBrief


class ForceCancelRequest(BaseSchema):
    reason: str = Field(..., min_length=2)
