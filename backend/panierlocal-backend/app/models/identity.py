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
    String,
    Text,
    text,
)
from sqlalchemy import (
    Enum as SAEnum,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, utcnow
from app.models.enums import Region, UserRole, WarehouseType


class Wilaya(Base):
    __tablename__ = "wilayas"
    __table_args__ = (CheckConstraint("code >= 1 AND code <= 58", name="wilaya_code_range"),)

    code: Mapped[int] = mapped_column(Integer, primary_key=True)
    name_fr: Mapped[str] = mapped_column(String(80), nullable=False)
    name_ar: Mapped[str] = mapped_column(String(80), nullable=False)
    region: Mapped[Region] = mapped_column(
        SAEnum(Region, name="region", create_constraint=False),
        nullable=False,
    )

    warehouses: Mapped[list["Warehouse"]] = relationship(back_populates="wilaya")


class Warehouse(Base):
    __tablename__ = "warehouses"
    __table_args__ = (
        Index("ix_warehouses_wilaya_code", "wilaya_code"),
        Index("ix_warehouses_parent_rdc_id", "parent_rdc_id"),
        Index(
            "uq_warehouses_active_local_per_wilaya",
            "wilaya_code",
            unique=True,
            postgresql_where=text("type = 'LOCAL_WILAYA' AND is_active IS TRUE"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    name_fr: Mapped[str] = mapped_column(String(120), nullable=False)
    name_ar: Mapped[str] = mapped_column(String(120), nullable=False)
    type: Mapped[WarehouseType] = mapped_column(
        SAEnum(WarehouseType, name="warehouse_type", create_constraint=False),
        nullable=False,
    )
    region: Mapped[Region] = mapped_column(
        SAEnum(Region, name="region", create_constraint=False),
        nullable=False,
    )
    wilaya_code: Mapped[int] = mapped_column(Integer, ForeignKey("wilayas.code"), nullable=False)
    parent_rdc_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=True
    )
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    wilaya: Mapped["Wilaya"] = relationship(back_populates="warehouses")
    parent_rdc: Mapped["Warehouse | None"] = relationship(
        remote_side=[id], foreign_keys=[parent_rdc_id]
    )


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        Index("ix_users_assigned_warehouse_id", "assigned_warehouse_id"),
        Index("ix_users_role", "role"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    phone: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, name="user_role", create_constraint=False),
        nullable=False,
    )
    assigned_warehouse_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("warehouses.id"), nullable=True
    )
    preferred_lang: Mapped[str] = mapped_column(String(2), default="fr", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    assigned_warehouse: Mapped["Warehouse | None"] = relationship(
        foreign_keys=[assigned_warehouse_id]
    )
    supplier_profile: Mapped["SupplierProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    addresses: Mapped[list["Address"]] = relationship(
        back_populates="customer", cascade="all, delete-orphan"
    )


class SupplierProfile(Base):
    __tablename__ = "supplier_profiles"
    __table_args__ = (Index("ix_supplier_profiles_wilaya_code", "wilaya_code"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    farm_name_fr: Mapped[str] = mapped_column(String(150), nullable=False)
    farm_name_ar: Mapped[str] = mapped_column(String(150), nullable=False)
    wilaya_code: Mapped[int] = mapped_column(Integer, ForeignKey("wilayas.code"), nullable=False)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    description_fr: Mapped[str | None] = mapped_column(Text, nullable=True)
    description_ar: Mapped[str | None] = mapped_column(Text, nullable=True)
    logo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="supplier_profile")
    wilaya: Mapped["Wilaya"] = relationship()


class Address(Base):
    __tablename__ = "addresses"
    __table_args__ = (
        Index("ix_addresses_customer_id", "customer_id"),
        Index("ix_addresses_wilaya_code", "wilaya_code"),
        Index(
            "uq_addresses_one_default_per_customer",
            "customer_id",
            unique=True,
            postgresql_where=text("is_default IS TRUE"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    label: Mapped[str] = mapped_column(String(50), nullable=False)
    wilaya_code: Mapped[int] = mapped_column(Integer, ForeignKey("wilayas.code"), nullable=False)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    customer: Mapped["User"] = relationship(back_populates="addresses")
    wilaya: Mapped["Wilaya"] = relationship()
