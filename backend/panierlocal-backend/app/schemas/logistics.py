from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import Field

from app.models.enums import (
    AlertType,
    InventoryStatus,
    OrderStatus,
    ReferenceType,
    SupplyOrigin,
    SupplyStatus,
    TransferStatus,
    TransferType,
    UnitType,
)
from app.schemas.common import BaseSchema


# --- Addresses ---
class AddressOut(BaseSchema):
    id: UUID
    label: str
    wilaya_code: int
    address: str
    phone: str
    is_default: bool
    created_at: str


class AddressCreate(BaseSchema):
    label: str = Field(..., min_length=1, max_length=50)
    wilaya_code: int = Field(..., ge=1, le=58)
    address: str = Field(..., min_length=3)
    phone: str = Field(..., min_length=8, max_length=20)
    is_default: bool = False


class AddressUpdate(BaseSchema):
    label: str | None = Field(default=None, min_length=1, max_length=50)
    wilaya_code: int | None = Field(default=None, ge=1, le=58)
    address: str | None = Field(default=None, min_length=3)
    phone: str | None = Field(default=None, min_length=8, max_length=20)
    is_default: bool | None = None


# --- Notifications ---
class NotificationOut(BaseSchema):
    id: UUID
    type: str
    title: str
    body: str
    reference_type: ReferenceType | None = None
    reference_id: UUID | None = None
    is_read: bool
    created_at: str


class NotificationListOut(BaseSchema):
    items: list[NotificationOut]
    page: int
    page_size: int
    total: int
    unread_count: int


# --- Inventory & Alerts ---
class InventoryWarehouseBrief(BaseSchema):
    id: UUID
    code: str
    name_fr: str


class InventoryProductBrief(BaseSchema):
    id: UUID
    sku: str
    name_fr: str
    unit_type: UnitType


class InventoryRowOut(BaseSchema):
    id: UUID
    warehouse: InventoryWarehouseBrief
    product: InventoryProductBrief
    available_qty: str
    reserved_qty: str
    incoming_qty: str
    min_threshold: str
    reorder_qty: str
    harvested_at: str | None = None
    status: InventoryStatus
    antigaspi_active: bool
    updated_at: str


class InventoryAdjustRequest(BaseSchema):
    product_id: UUID
    qty_delta: Decimal
    reason: str = Field(..., min_length=2)
    harvested_at: datetime | None = None
    warehouse_id: UUID | None = None


class AlertProductBrief(BaseSchema):
    id: UUID
    name_fr: str


class AlertOut(BaseSchema):
    id: UUID
    warehouse_id: UUID
    product: AlertProductBrief
    alert_type: AlertType
    message: str
    is_resolved: bool
    created_at: str
    resolved_at: str | None = None


class ReplenishmentRunOut(BaseSchema):
    inventories_checked: int
    low_stock_found: int
    transfers_created: int
    supply_requests_created: int
    alerts_created: int


# --- Supply Requests ---
class SupplyProductBrief(BaseSchema):
    id: UUID
    name_fr: str
    unit_type: UnitType


class SupplySupplierBrief(BaseSchema):
    id: UUID
    farm_name_fr: str


class SupplyRequestOut(BaseSchema):
    id: UUID
    request_number: str
    origin: SupplyOrigin
    status: SupplyStatus
    product: SupplyProductBrief
    supplier: SupplySupplierBrief
    dest_warehouse: InventoryWarehouseBrief
    qty_requested: str
    proposed_qty: str | None = None
    proposed_price_dzd: str | None = None
    proposed_delivery_at: str | None = None
    qty_received: str | None = None
    quality_approved: bool | None = None
    qa_note: str | None = None
    harvested_at: str | None = None
    delivery_info: dict[str, Any] | None = None
    quality_photo_url: str | None = None
    supplier_invoice_url: str | None = None
    created_at: str
    approved_at: str | None = None
    shipped_at: str | None = None
    received_at: str | None = None


class SupplyRequestCreate(BaseSchema):
    product_id: UUID
    dest_warehouse_id: UUID
    qty_requested: Decimal = Field(..., gt=0)
    harvested_at: datetime | None = None
    proposed_price_dzd: Decimal | None = Field(default=None, gt=0)
    proposed_delivery_at: datetime | None = None
    delivery_info: dict[str, Any] | None = None


class SupplyRequestDispatch(BaseSchema):
    delivery_info: dict[str, Any] | None = None
    supplier_invoice_url: str | None = None


class SupplyRequestReject(BaseSchema):
    reason: str = Field(..., min_length=2)


class SupplyRequestReceive(BaseSchema):
    qty_received: Decimal = Field(..., ge=0)
    quality_approved: bool
    qa_note: str | None = None
    quality_photo_url: str | None = None


# --- Stock Transfers ---
class TransferItemProductBrief(BaseSchema):
    id: UUID
    name_fr: str


class TransferItemOut(BaseSchema):
    product: TransferItemProductBrief
    qty_requested: str
    qty_shipped: str | None = None
    qty_received: str | None = None


class TransferOut(BaseSchema):
    id: UUID
    transfer_number: str
    transfer_type: TransferType
    status: TransferStatus
    source_warehouse: InventoryWarehouseBrief
    dest_warehouse: InventoryWarehouseBrief
    items: list[TransferItemOut]
    estimated_arrival_at: str | None = None
    created_at: str
    approved_at: str | None = None
    shipped_at: str | None = None
    received_at: str | None = None


class TransferItemCreate(BaseSchema):
    product_id: UUID
    qty_requested: Decimal = Field(..., gt=0)


class TransferCreate(BaseSchema):
    transfer_type: TransferType
    source_warehouse_id: UUID
    dest_warehouse_id: UUID
    items: list[TransferItemCreate] = Field(..., min_length=1)


class TransferItemShip(BaseSchema):
    product_id: UUID
    qty_shipped: Decimal = Field(..., ge=0)


class TransferDispatchRequest(BaseSchema):
    items: list[TransferItemShip] = Field(..., min_length=1)
    estimated_arrival_at: datetime | None = None


class TransferItemReceive(BaseSchema):
    product_id: UUID
    qty_received: Decimal = Field(..., ge=0)


class TransferReceiveRequest(BaseSchema):
    items: list[TransferItemReceive] = Field(..., min_length=1)


class TransferRejectRequest(BaseSchema):
    reason: str = Field(..., min_length=2)


class TransferOverrideRequest(BaseSchema):
    transfer_type: TransferType
    source_warehouse_id: UUID
    dest_warehouse_id: UUID
    items: list[TransferItemCreate] = Field(..., min_length=1)
    reason: str = Field(..., min_length=2)


# --- Delivery App ---
class DeliveryCustomerBrief(BaseSchema):
    full_name: str
    phone: str


class DeliveryAssignedOut(BaseSchema):
    order_id: UUID
    order_number: str
    status: OrderStatus
    delivery_address: str
    customer: DeliveryCustomerBrief
    items_count: int
    total_dzd: str
    cod_amount_dzd: str
    payment_method: str


class DeliveryStartOut(BaseSchema):
    order_id: UUID
    status: OrderStatus


class DeliveryConfirmRequest(BaseSchema):
    delivery_code: str = Field(..., min_length=6, max_length=6)
    pod_photo_url: str | None = None


class DeliveryConfirmOut(BaseSchema):
    order_id: UUID
    status: OrderStatus
    delivered_at: str


class DeliveryFailRequest(BaseSchema):
    reason: str = Field(..., min_length=2)


class DeliveryFailOut(BaseSchema):
    order_id: UUID
    delivery_failed: bool


class DeliveryAvailabilityRequest(BaseSchema):
    is_available: bool


class DeliveryAvailabilityOut(BaseSchema):
    is_available: bool


class DeliverySummaryOut(BaseSchema):
    assigned: int
    completed_today: int
    failed_today: int
    cod_total_dzd: str


# --- Admin Settings & Analytics ---
class SystemSettingsOut(BaseSchema):
    antigaspi_hours: int
    antigaspi_discount_pct: int
    delivery_fee_dzd: int


class SystemSettingsPatch(BaseSchema):
    antigaspi_hours: int | None = Field(default=None, ge=1, le=720)
    antigaspi_discount_pct: int | None = Field(default=None, ge=1, le=90)
    delivery_fee_dzd: int | None = Field(default=None, ge=0, le=10000)


class AnalyticsTopProduct(BaseSchema):
    product_id: UUID
    name_fr: str
    quantity: str


class AdminAnalyticsOut(BaseSchema):
    orders_by_status: dict[str, int]
    revenue_dzd: str
    antigaspi_discount_total_dzd: str
    top_products: list[AnalyticsTopProduct]
    low_stock_open_alerts: int
