from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import Field

from app.schemas.catalog import ProductCatalogOut
from app.schemas.common import BaseSchema


class CartItemOut(BaseSchema):
    product: ProductCatalogOut
    quantity: str
    unit_price: str
    effective_price_dzd: str
    line_total: str
    is_antigaspi: bool
    problem: Literal["INSUFFICIENT_STOCK", "UNAVAILABLE"] | None = None


class CartOut(BaseSchema):
    id: UUID
    wilaya_code: int | None = None
    items: list[CartItemOut]
    subtotal_dzd: str
    discount_total_dzd: str
    delivery_fee_dzd: str
    total_dzd: str


class CartItemUpsertRequest(BaseSchema):
    product_id: UUID
    quantity: Decimal = Field(..., gt=0)
    wilaya_code: int | None = Field(default=None, ge=1, le=58)
