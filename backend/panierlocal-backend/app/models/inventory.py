import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy import (
    Enum as SAEnum,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, utcnow
from app.models.enums import (
    AlertType,
    InventoryStatus,
    MovementType,
    ReferenceType,
    SupplyOrigin,
    SupplyStatus,
    TransferStatus,
    TransferType,
)


class WarehouseInventory(Base):
    __tablename__ = "warehouse_inventories"
    __table_args__ = (
        UniqueConstraint("warehouse_id", "product_id", name="uq_warehouse_inventories_wh_prod"),
        CheckConstraint("available_qty >= 0", name="inv_available_non_negative"),
        CheckConstraint("reserved_qty >= 0", name="inv_reserved_non_negative"),
        CheckConstraint("incoming_qty >= 0", name="inv_incoming_non_negative"),
        CheckConstraint("min_threshold >= 0", name="inv_min_threshold_non_negative"),
        CheckConstraint("reorder_qty >= 0", name="inv_reorder_qty_non_negative"),
        Index("ix_warehouse_inventories_wh_prod", "warehouse_id", "product_id"),
        Index("ix_warehouse_inventories_product_id", "product_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    warehouse_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=False
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("products.id"), nullable=False
    )
    available_qty: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), default=Decimal("0.000"), nullable=False
    )
    reserved_qty: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), default=Decimal("0.000"), nullable=False
    )
    incoming_qty: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), default=Decimal("0.000"), nullable=False
    )
    min_threshold: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), default=Decimal("10.000"), nullable=False
    )
    reorder_qty: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), default=Decimal("50.000"), nullable=False
    )
    harvested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[InventoryStatus] = mapped_column(
        SAEnum(InventoryStatus, name="inventory_status", create_constraint=False),
        default=InventoryStatus.OUT_OF_STOCK,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    warehouse = relationship("Warehouse")
    product = relationship("Product")


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"
    __table_args__ = (
        Index(
            "ix_inventory_movements_wh_prod_created",
            "warehouse_id",
            "product_id",
            "created_at",
        ),
        Index("ix_inventory_movements_actor_id", "actor_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    warehouse_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=False
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("products.id"), nullable=False
    )
    movement_type: Mapped[MovementType] = mapped_column(
        SAEnum(MovementType, name="movement_type", create_constraint=False),
        nullable=False,
    )
    qty_delta: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    reserved_delta: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), default=Decimal("0.000"), nullable=False
    )
    available_after: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    reference_type: Mapped[ReferenceType] = mapped_column(
        SAEnum(ReferenceType, name="reference_type", create_constraint=False),
        nullable=False,
    )
    reference_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    actor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class Alert(Base):
    __tablename__ = "alerts"
    __table_args__ = (
        Index("ix_alerts_warehouse_id", "warehouse_id"),
        Index("ix_alerts_product_id", "product_id"),
        Index(
            "uq_alerts_unresolved_per_wh_prod_type",
            "warehouse_id",
            "product_id",
            "alert_type",
            unique=True,
            postgresql_where=text("is_resolved IS FALSE"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    warehouse_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=False
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("products.id"), nullable=False
    )
    alert_type: Mapped[AlertType] = mapped_column(
        SAEnum(AlertType, name="alert_type", create_constraint=False),
        nullable=False,
    )
    message: Mapped[str] = mapped_column(Text, nullable=False)
    is_resolved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    warehouse = relationship("Warehouse")
    product = relationship("Product")


class StockTransfer(Base):
    __tablename__ = "stock_transfers"
    __table_args__ = (
        Index("ix_stock_transfers_source_warehouse_id", "source_warehouse_id"),
        Index("ix_stock_transfers_dest_warehouse_id", "dest_warehouse_id"),
        Index("ix_stock_transfers_parent_transfer_id", "parent_transfer_id"),
        Index("ix_stock_transfers_trigger_inventory_id", "trigger_inventory_id"),
        Index("ix_stock_transfers_requested_by", "requested_by"),
        Index("ix_stock_transfers_approved_by", "approved_by"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    transfer_number: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    transfer_type: Mapped[TransferType] = mapped_column(
        SAEnum(TransferType, name="transfer_type", create_constraint=False),
        nullable=False,
    )
    source_warehouse_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=False
    )
    dest_warehouse_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=False
    )
    parent_transfer_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("stock_transfers.id"), nullable=True
    )
    status: Mapped[TransferStatus] = mapped_column(
        SAEnum(TransferStatus, name="transfer_status", create_constraint=False),
        default=TransferStatus.REQUESTED,
        nullable=False,
    )
    trigger_inventory_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouse_inventories.id"), nullable=True
    )
    requested_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    estimated_arrival_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    shipped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    source_warehouse = relationship("Warehouse", foreign_keys=[source_warehouse_id])
    dest_warehouse = relationship("Warehouse", foreign_keys=[dest_warehouse_id])
    items: Mapped[list["StockTransferItem"]] = relationship(
        back_populates="transfer", cascade="all, delete-orphan"
    )


class StockTransferItem(Base):
    __tablename__ = "stock_transfer_items"
    __table_args__ = (
        UniqueConstraint("transfer_id", "product_id", name="uq_stock_transfer_items_trf_prod"),
        CheckConstraint("qty_requested > 0", name="trf_item_qty_requested_positive"),
        CheckConstraint(
            "qty_shipped IS NULL OR qty_shipped >= 0",
            name="trf_item_qty_shipped_non_negative",
        ),
        CheckConstraint(
            "qty_received IS NULL OR qty_received >= 0",
            name="trf_item_qty_received_non_negative",
        ),
        Index("ix_stock_transfer_items_transfer_id", "transfer_id"),
        Index("ix_stock_transfer_items_product_id", "product_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    transfer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("stock_transfers.id", ondelete="CASCADE"),
        nullable=False,
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("products.id"), nullable=False
    )
    qty_requested: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    qty_shipped: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    qty_received: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)

    transfer: Mapped["StockTransfer"] = relationship(back_populates="items")
    product = relationship("Product")


class SupplyRequest(Base):
    __tablename__ = "supply_requests"
    __table_args__ = (
        CheckConstraint("qty_requested > 0", name="supply_qty_requested_positive"),
        Index("ix_supply_requests_supplier_id", "supplier_id"),
        Index("ix_supply_requests_product_id", "product_id"),
        Index("ix_supply_requests_dest_warehouse_id", "dest_warehouse_id"),
        Index("ix_supply_requests_trigger_inventory_id", "trigger_inventory_id"),
        Index("ix_supply_requests_requested_by", "requested_by"),
        Index("ix_supply_requests_approved_by", "approved_by"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    request_number: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    origin: Mapped[SupplyOrigin] = mapped_column(
        SAEnum(SupplyOrigin, name="supply_origin", create_constraint=False),
        nullable=False,
    )
    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("products.id"), nullable=False
    )
    dest_warehouse_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=False
    )
    qty_requested: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    proposed_qty: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    proposed_price_dzd: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    proposed_delivery_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    qty_received: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    quality_approved: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    qa_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    harvested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    purchase_order_draft: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    supplier_invoice_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[SupplyStatus] = mapped_column(
        SAEnum(SupplyStatus, name="supply_status", create_constraint=False),
        default=SupplyStatus.REQUESTED,
        nullable=False,
    )
    trigger_inventory_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouse_inventories.id"), nullable=True
    )
    requested_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    shipped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivery_info: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    quality_photo_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    supplier = relationship("User", foreign_keys=[supplier_id])
    product = relationship("Product")
    dest_warehouse = relationship("Warehouse", foreign_keys=[dest_warehouse_id])
