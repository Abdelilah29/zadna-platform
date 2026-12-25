import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy import (
    Enum as SAEnum,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, utcnow
from app.models.enums import ProduceType, UnitType


class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (Index("ix_categories_parent_id", "parent_id"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name_fr: Mapped[str] = mapped_column(String(100), nullable=False)
    name_ar: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id"), nullable=True
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    parent: Mapped["Category | None"] = relationship(remote_side=[id], foreign_keys=[parent_id])


class SeasonalProduce(Base):
    __tablename__ = "seasonal_produce"
    __table_args__ = (
        CheckConstraint(
            "months_mask >= 1 AND months_mask <= 4095",
            name="months_mask_range",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name_display: Mapped[str] = mapped_column(String(150), nullable=False)
    name_normalized: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    produce_type: Mapped[ProduceType] = mapped_column(
        SAEnum(ProduceType, name="produce_type", create_constraint=False),
        nullable=False,
    )
    months_mask: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    source: Mapped[str | None] = mapped_column(String(255), nullable=True)
    imported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("supplier_id", "sku", name="uq_products_supplier_sku"),
        CheckConstraint("base_price_dzd > 0", name="base_price_positive"),
        CheckConstraint("qty_step > 0", name="qty_step_positive"),
        CheckConstraint("min_order_qty > 0", name="min_order_qty_positive"),
        CheckConstraint(
            "antigaspi_stock_threshold >= 0",
            name="antigaspi_threshold_non_negative",
        ),
        CheckConstraint(
            "unit_type != 'UNIT' OR qty_step = floor(qty_step)",
            name="unit_qty_step_integer",
        ),
        CheckConstraint(
            "unit_type != 'UNIT' OR min_order_qty = floor(min_order_qty)",
            name="unit_min_order_qty_integer",
        ),
        Index("ix_products_supplier_id", "supplier_id"),
        Index("ix_products_category_active", "category_id", "is_active"),
        Index("ix_products_seasonal_produce_id", "seasonal_produce_id"),
        Index("ix_products_lower_name_fr", func.lower("name_fr")),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id"), nullable=False
    )
    sku: Mapped[str] = mapped_column(String(40), nullable=False)
    name_fr: Mapped[str] = mapped_column(String(150), nullable=False)
    name_ar: Mapped[str] = mapped_column(String(150), nullable=False)
    description_fr: Mapped[str | None] = mapped_column(Text, nullable=True)
    description_ar: Mapped[str | None] = mapped_column(Text, nullable=True)
    unit_type: Mapped[UnitType] = mapped_column(
        SAEnum(UnitType, name="unit_type", create_constraint=False),
        nullable=False,
    )
    base_price_dzd: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    qty_step: Mapped[Decimal] = mapped_column(Numeric(6, 3), nullable=False)
    min_order_qty: Mapped[Decimal] = mapped_column(Numeric(8, 3), nullable=False)
    is_fresh: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    antigaspi_stock_threshold: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    seasonal_produce_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("seasonal_produce.id"), nullable=True
    )
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    supplier = relationship("User", foreign_keys=[supplier_id])
    category: Mapped["Category"] = relationship()
    seasonal_produce: Mapped["SeasonalProduce | None"] = relationship()
