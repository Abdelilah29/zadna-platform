from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import Field

from app.models.enums import InventoryStatus, Region, UnitType, WarehouseType
from app.schemas.common import BaseSchema


class WilayaOut(BaseSchema):
    code: int
    name_fr: str
    name_ar: str
    region: Region
    is_served: bool


class WilayaUpdate(BaseSchema):
    name_fr: str | None = Field(default=None, min_length=1, max_length=80)
    name_ar: str | None = Field(default=None, min_length=1, max_length=80)
    region: Region | None = None


class CategoryOut(BaseSchema):
    id: UUID
    slug: str
    name_fr: str
    name_ar: str
    parent_id: UUID | None = None
    sort_order: int


class CategoryCreate(BaseSchema):
    slug: str = Field(..., min_length=1, max_length=100)
    name_fr: str = Field(..., min_length=1, max_length=100)
    name_ar: str = Field(..., min_length=1, max_length=100)
    parent_id: UUID | None = None
    sort_order: int = 0


class CategoryUpdate(BaseSchema):
    slug: str | None = Field(default=None, min_length=1, max_length=100)
    name_fr: str | None = Field(default=None, min_length=1, max_length=100)
    name_ar: str | None = Field(default=None, min_length=1, max_length=100)
    parent_id: UUID | None = None
    sort_order: int | None = None


class WarehouseOut(BaseSchema):
    id: UUID
    code: str
    name_fr: str
    name_ar: str
    type: WarehouseType
    region: Region
    wilaya_code: int
    parent_rdc_id: UUID | None = None
    address: str | None = None
    latitude: str | None = None
    longitude: str | None = None
    is_active: bool


class WarehouseCreate(BaseSchema):
    code: str = Field(..., min_length=2, max_length=20)
    name_fr: str = Field(..., min_length=1, max_length=120)
    name_ar: str = Field(..., min_length=1, max_length=120)
    type: WarehouseType
    region: Region
    wilaya_code: int = Field(..., ge=1, le=58)
    parent_rdc_id: UUID | None = None
    address: str | None = None
    latitude: Decimal | None = None
    longitude: Decimal | None = None


class WarehouseUpdate(BaseSchema):
    name_fr: str | None = Field(default=None, min_length=1, max_length=120)
    name_ar: str | None = Field(default=None, min_length=1, max_length=120)
    parent_rdc_id: UUID | None = None
    address: str | None = None
    latitude: Decimal | None = None
    longitude: Decimal | None = None
    is_active: bool | None = None


class CategoryBrief(BaseSchema):
    id: UUID
    slug: str
    name_fr: str
    name_ar: str


class SupplierBrief(BaseSchema):
    id: UUID
    farm_name_fr: str
    farm_name_ar: str
    wilaya_code: int


class ProductCatalogOut(BaseSchema):
    id: UUID
    sku: str
    name_fr: str
    name_ar: str
    category: CategoryBrief
    unit_type: UnitType
    qty_step: str
    min_order_qty: str
    base_price_dzd: str
    effective_price_dzd: str
    antigaspi_active: bool
    antigaspi_discount_pct: str
    is_in_season: bool
    availability: Literal["IN_STOCK", "COMING_SOON", "UNAVAILABLE"]
    stock_status: InventoryStatus
    available_qty: str
    image_url: str | None = None
    supplier: SupplierBrief


class AlternativesResponse(BaseSchema):
    items: list[ProductCatalogOut]


class SupplierProductOut(BaseSchema):
    id: UUID
    sku: str
    name_fr: str
    name_ar: str
    description_fr: str | None = None
    description_ar: str | None = None
    category_id: UUID
    unit_type: UnitType
    base_price_dzd: str
    qty_step: str
    min_order_qty: str
    is_fresh: bool
    antigaspi_stock_threshold: str
    seasonal_produce_id: UUID | None = None
    image_url: str | None = None
    is_active: bool
    created_at: str
    updated_at: str


class AdminProductOut(SupplierProductOut):
    supplier: SupplierBrief


class SupplierProductCreate(BaseSchema):
    sku: str = Field(..., min_length=1, max_length=40)
    name_fr: str = Field(..., min_length=1, max_length=150)
    name_ar: str = Field(..., min_length=1, max_length=150)
    description_fr: str | None = None
    description_ar: str | None = None
    category_id: UUID
    unit_type: UnitType
    base_price_dzd: Decimal = Field(..., gt=0)
    qty_step: Decimal = Field(..., gt=0)
    min_order_qty: Decimal = Field(..., gt=0)
    is_fresh: bool = False
    antigaspi_stock_threshold: Decimal | None = Field(default=None, ge=0)
    image_url: str | None = None
    target_rdc_id: UUID | None = None


class SupplierProductUpdate(BaseSchema):
    name_fr: str | None = Field(default=None, min_length=1, max_length=150)
    name_ar: str | None = Field(default=None, min_length=1, max_length=150)
    description_fr: str | None = None
    description_ar: str | None = None
    category_id: UUID | None = None
    base_price_dzd: Decimal | None = Field(default=None, gt=0)
    qty_step: Decimal | None = Field(default=None, gt=0)
    min_order_qty: Decimal | None = Field(default=None, gt=0)
    is_fresh: bool | None = None
    antigaspi_stock_threshold: Decimal | None = Field(default=None, ge=0)
    image_url: str | None = None
    is_active: bool | None = None


class AdminProductUpdate(SupplierProductUpdate):
    sku: str | None = Field(default=None, min_length=1, max_length=40)
    unit_type: UnitType | None = None


class SeasonalImportRejectedRow(BaseSchema):
    line: int
    raw: str
    reason: str


class SeasonalImportReport(BaseSchema):
    rows_read: int
    inserted: int
    updated: int
    unchanged: int
    rejected: int
    linked_products: int
    rejected_rows: list[SeasonalImportRejectedRow]
