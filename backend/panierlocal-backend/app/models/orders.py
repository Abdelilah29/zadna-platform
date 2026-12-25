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
)
from sqlalchemy import (
    Enum as SAEnum,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, utcnow
from app.models.enums import OrderStatus, SubOrderStatus, UnitType


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        UniqueConstraint("customer_id", "idempotency_key", name="uq_orders_customer_idempotency"),
        Index("ix_orders_customer_created", "customer_id", "created_at"),
        Index("ix_orders_wilaya_code", "wilaya_code"),
        Index("ix_orders_local_warehouse_id", "local_warehouse_id"),
        Index("ix_orders_delivery_agent_id", "delivery_agent_id"),
        Index("ix_orders_address_id", "address_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_number: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    wilaya_code: Mapped[int] = mapped_column(Integer, ForeignKey("wilayas.code"), nullable=False)
    local_warehouse_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=False
    )
    delivery_agent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    address_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("addresses.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[OrderStatus] = mapped_column(
        SAEnum(OrderStatus, name="order_status", create_constraint=False),
        default=OrderStatus.PENDING,
        nullable=False,
    )
    subtotal_dzd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount_total_dzd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    delivery_fee_dzd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_dzd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    payment_method: Mapped[str] = mapped_column(String(20), nullable=False)
    delivery_address: Mapped[str] = mapped_column(Text, nullable=False)
    delivery_phone: Mapped[str] = mapped_column(String(20), nullable=False)
    customer_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(64), nullable=False)
    delivery_code: Mapped[str] = mapped_column(String(6), nullable=False)
    delivery_failed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    delivery_fail_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    pod_photo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    customer = relationship("User", foreign_keys=[customer_id])
    delivery_agent = relationship("User", foreign_keys=[delivery_agent_id])
    local_warehouse = relationship("Warehouse", foreign_keys=[local_warehouse_id])
    sub_orders: Mapped[list["SubOrder"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )
    rating: Mapped["OrderRating | None"] = relationship(back_populates="order", uselist=False)


class SubOrder(Base):
    __tablename__ = "sub_orders"
    __table_args__ = (
        UniqueConstraint("order_id", "supplier_id", name="uq_sub_orders_order_supplier"),
        Index("ix_sub_orders_order_id", "order_id"),
        Index("ix_sub_orders_supplier_status", "supplier_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sub_order_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
    )
    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    status: Mapped[SubOrderStatus] = mapped_column(
        SAEnum(SubOrderStatus, name="sub_order_status", create_constraint=False),
        default=SubOrderStatus.PENDING,
        nullable=False,
    )
    subtotal_dzd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount_total_dzd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_dzd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ready_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    order: Mapped["Order"] = relationship(back_populates="sub_orders")
    supplier = relationship("User", foreign_keys=[supplier_id])
    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="sub_order", cascade="all, delete-orphan"
    )
    status_history: Mapped[list["SubOrderStatusHistory"]] = relationship(
        back_populates="sub_order", cascade="all, delete-orphan"
    )


class OrderItem(Base):
    __tablename__ = "order_items"
    __table_args__ = (
        UniqueConstraint("sub_order_id", "product_id", name="uq_order_items_sub_order_product"),
        CheckConstraint("quantity > 0", name="order_item_qty_positive"),
        CheckConstraint("unit_price > 0", name="order_item_unit_price_positive"),
        Index("ix_order_items_sub_order_id", "sub_order_id"),
        Index("ix_order_items_order_id", "order_id"),
        Index("ix_order_items_product_id", "product_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sub_order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("sub_orders.id", ondelete="CASCADE"),
        nullable=False,
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("products.id"), nullable=False
    )
    product_name_fr: Mapped[str] = mapped_column(String(150), nullable=False)
    unit_type: Mapped[UnitType] = mapped_column(
        SAEnum(UnitType, name="unit_type", create_constraint=False),
        nullable=False,
    )
    is_antigaspi: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    discount_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    discount_applied: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    sub_order: Mapped["SubOrder"] = relationship(back_populates="items")
    product = relationship("Product")


class SubOrderStatusHistory(Base):
    __tablename__ = "sub_order_status_history"
    __table_args__ = (
        Index("ix_sub_order_status_history_sub_order_id", "sub_order_id"),
        Index("ix_sub_order_status_history_actor_id", "actor_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sub_order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("sub_orders.id", ondelete="CASCADE"),
        nullable=False,
    )
    from_status: Mapped[SubOrderStatus | None] = mapped_column(
        SAEnum(SubOrderStatus, name="sub_order_status", create_constraint=False),
        nullable=True,
    )
    to_status: Mapped[SubOrderStatus] = mapped_column(
        SAEnum(SubOrderStatus, name="sub_order_status", create_constraint=False),
        nullable=False,
    )
    actor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    sub_order: Mapped["SubOrder"] = relationship(back_populates="status_history")


class OrderRating(Base):
    __tablename__ = "order_ratings"
    __table_args__ = (
        CheckConstraint("stars >= 1 AND stars <= 5", name="order_rating_stars_range"),
        Index("ix_order_ratings_customer_id", "customer_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("orders.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    stars: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    order: Mapped["Order"] = relationship(back_populates="rating")
