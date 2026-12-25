"""Initial schema: all 23 tables, 15 PostgreSQL enums, constraints, partial uniques and indexes.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-20 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0001_initial_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


user_role = postgresql.ENUM(
    "CUSTOMER",
    "SUPPLIER",
    "REGIONAL_MGR",
    "LOCAL_MGR",
    "DELIVERY_AGENT",
    "ADMIN",
    name="user_role",
    create_type=False,
)
region = postgresql.ENUM("NORTH", "EAST", "WEST", "SOUTH", name="region", create_type=False)
warehouse_type = postgresql.ENUM(
    "REGIONAL_DC", "LOCAL_WILAYA", name="warehouse_type", create_type=False
)
unit_type = postgresql.ENUM("UNIT", "WEIGHT_KG", name="unit_type", create_type=False)
produce_type = postgresql.ENUM(
    "FRUIT", "VEGETABLE", "OTHER", name="produce_type", create_type=False
)
inventory_status = postgresql.ENUM(
    "AVAILABLE", "LOW_STOCK", "OUT_OF_STOCK", name="inventory_status", create_type=False
)
movement_type = postgresql.ENUM(
    "SUPPLY_IN",
    "TRANSFER_OUT",
    "TRANSFER_IN",
    "RESERVE",
    "RELEASE",
    "SALE_OUT",
    "ADJUSTMENT",
    "EXPIRED_WASTE",
    name="movement_type",
    create_type=False,
)
reference_type = postgresql.ENUM(
    "ORDER",
    "SUB_ORDER",
    "STOCK_TRANSFER",
    "SUPPLY_REQUEST",
    "MANUAL",
    name="reference_type",
    create_type=False,
)
order_status = postgresql.ENUM(
    "PENDING",
    "CONFIRMED",
    "PREPARING",
    "READY",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
    name="order_status",
    create_type=False,
)
sub_order_status = postgresql.ENUM(
    "PENDING",
    "CONFIRMED",
    "REJECTED",
    "PREPARING",
    "READY",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
    name="sub_order_status",
    create_type=False,
)
transfer_type = postgresql.ENUM(
    "RDC_TO_LOCAL", "RDC_TO_RDC", name="transfer_type", create_type=False
)
transfer_status = postgresql.ENUM(
    "REQUESTED",
    "APPROVED",
    "IN_TRANSIT",
    "RECEIVED",
    "REJECTED",
    "CANCELLED",
    name="transfer_status",
    create_type=False,
)
supply_status = postgresql.ENUM(
    "REQUESTED",
    "APPROVED",
    "IN_TRANSIT",
    "RECEIVED",
    "REJECTED",
    "CANCELLED",
    name="supply_status",
    create_type=False,
)
supply_origin = postgresql.ENUM(
    "AUTO_REPLENISHMENT",
    "SUPPLIER_PROPOSAL",
    "MANUAL",
    name="supply_origin",
    create_type=False,
)
alert_type = postgresql.ENUM(
    "LOW_STOCK", "OUT_OF_STOCK", "ANTIGASPI", name="alert_type", create_type=False
)

ALL_ENUMS = [
    user_role,
    region,
    warehouse_type,
    unit_type,
    produce_type,
    inventory_status,
    movement_type,
    reference_type,
    order_status,
    sub_order_status,
    transfer_type,
    transfer_status,
    supply_status,
    supply_origin,
    alert_type,
]


def upgrade() -> None:
    bind = op.get_bind()
    for enum_obj in ALL_ENUMS:
        enum_obj.create(bind, checkfirst=True)

    # 1. wilayas
    op.create_table(
        "wilayas",
        sa.Column("code", sa.Integer(), nullable=False),
        sa.Column("name_fr", sa.String(length=80), nullable=False),
        sa.Column("name_ar", sa.String(length=80), nullable=False),
        sa.Column("region", region, nullable=False),
        sa.CheckConstraint("code >= 1 AND code <= 58", name="ck_wilayas_wilaya_code_range"),
        sa.PrimaryKeyConstraint("code", name="pk_wilayas"),
    )

    # 2. warehouses
    op.create_table(
        "warehouses",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=20), nullable=False),
        sa.Column("name_fr", sa.String(length=120), nullable=False),
        sa.Column("name_ar", sa.String(length=120), nullable=False),
        sa.Column("type", warehouse_type, nullable=False),
        sa.Column("region", region, nullable=False),
        sa.Column("wilaya_code", sa.Integer(), nullable=False),
        sa.Column("parent_rdc_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("latitude", sa.Numeric(precision=9, scale=6), nullable=True),
        sa.Column("longitude", sa.Numeric(precision=9, scale=6), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.ForeignKeyConstraint(
            ["wilaya_code"], ["wilayas.code"], name="fk_warehouses_wilaya_code_wilayas"
        ),
        sa.ForeignKeyConstraint(
            ["parent_rdc_id"], ["warehouses.id"], name="fk_warehouses_parent_rdc_id_warehouses"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_warehouses"),
        sa.UniqueConstraint("code", name="uq_warehouses_code"),
    )
    op.create_index("ix_warehouses_wilaya_code", "warehouses", ["wilaya_code"])
    op.create_index("ix_warehouses_parent_rdc_id", "warehouses", ["parent_rdc_id"])
    op.create_index(
        "uq_warehouses_active_local_per_wilaya",
        "warehouses",
        ["wilaya_code"],
        unique=True,
        postgresql_where=sa.text("type = 'LOCAL_WILAYA' AND is_active IS TRUE"),
    )

    # 3. users
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", user_role, nullable=False),
        sa.Column("assigned_warehouse_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("preferred_lang", sa.String(length=2), nullable=False, server_default="fr"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("is_available", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["assigned_warehouse_id"],
            ["warehouses.id"],
            name="fk_users_assigned_warehouse_id_warehouses",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_users"),
        sa.UniqueConstraint("email", name="uq_users_email"),
        sa.UniqueConstraint("phone", name="uq_users_phone"),
    )
    op.create_index("ix_users_assigned_warehouse_id", "users", ["assigned_warehouse_id"])
    op.create_index("ix_users_role", "users", ["role"])

    # 4. supplier_profiles
    op.create_table(
        "supplier_profiles",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("farm_name_fr", sa.String(length=150), nullable=False),
        sa.Column("farm_name_ar", sa.String(length=150), nullable=False),
        sa.Column("wilaya_code", sa.Integer(), nullable=False),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("description_fr", sa.Text(), nullable=True),
        sa.Column("description_ar", sa.Text(), nullable=True),
        sa.Column("logo_url", sa.Text(), nullable=True),
        sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="CASCADE", name="fk_supplier_profiles_user_id_users"
        ),
        sa.ForeignKeyConstraint(
            ["wilaya_code"], ["wilayas.code"], name="fk_supplier_profiles_wilaya_code_wilayas"
        ),
        sa.PrimaryKeyConstraint("user_id", name="pk_supplier_profiles"),
    )
    op.create_index("ix_supplier_profiles_wilaya_code", "supplier_profiles", ["wilaya_code"])

    # 5. addresses
    op.create_table(
        "addresses",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("label", sa.String(length=50), nullable=False),
        sa.Column("wilaya_code", sa.Integer(), nullable=False),
        sa.Column("address", sa.Text(), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=False),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["customer_id"], ["users.id"], ondelete="CASCADE", name="fk_addresses_customer_id_users"
        ),
        sa.ForeignKeyConstraint(
            ["wilaya_code"], ["wilayas.code"], name="fk_addresses_wilaya_code_wilayas"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_addresses"),
    )
    op.create_index("ix_addresses_customer_id", "addresses", ["customer_id"])
    op.create_index("ix_addresses_wilaya_code", "addresses", ["wilaya_code"])
    op.create_index(
        "uq_addresses_one_default_per_customer",
        "addresses",
        ["customer_id"],
        unique=True,
        postgresql_where=sa.text("is_default IS TRUE"),
    )

    # 6. categories
    op.create_table(
        "categories",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name_fr", sa.String(length=100), nullable=False),
        sa.Column("name_ar", sa.String(length=100), nullable=False),
        sa.Column("slug", sa.String(length=100), nullable=False),
        sa.Column("parent_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.ForeignKeyConstraint(
            ["parent_id"], ["categories.id"], name="fk_categories_parent_id_categories"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_categories"),
        sa.UniqueConstraint("slug", name="uq_categories_slug"),
    )
    op.create_index("ix_categories_parent_id", "categories", ["parent_id"])

    # 7. seasonal_produce
    op.create_table(
        "seasonal_produce",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name_display", sa.String(length=150), nullable=False),
        sa.Column("name_normalized", sa.String(length=150), nullable=False),
        sa.Column("produce_type", produce_type, nullable=False),
        sa.Column("months_mask", sa.SmallInteger(), nullable=False),
        sa.Column("source", sa.String(length=255), nullable=True),
        sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "months_mask >= 1 AND months_mask <= 4095", name="ck_seasonal_produce_months_mask_range"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_seasonal_produce"),
        sa.UniqueConstraint("name_normalized", name="uq_seasonal_produce_name_normalized"),
    )

    # 8. products
    op.create_table(
        "products",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("supplier_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("category_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("sku", sa.String(length=40), nullable=False),
        sa.Column("name_fr", sa.String(length=150), nullable=False),
        sa.Column("name_ar", sa.String(length=150), nullable=False),
        sa.Column("description_fr", sa.Text(), nullable=True),
        sa.Column("description_ar", sa.Text(), nullable=True),
        sa.Column("unit_type", unit_type, nullable=False),
        sa.Column("base_price_dzd", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("qty_step", sa.Numeric(precision=6, scale=3), nullable=False),
        sa.Column("min_order_qty", sa.Numeric(precision=8, scale=3), nullable=False),
        sa.Column("is_fresh", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("antigaspi_stock_threshold", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("seasonal_produce_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("image_url", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("base_price_dzd > 0", name="ck_products_base_price_positive"),
        sa.CheckConstraint("qty_step > 0", name="ck_products_qty_step_positive"),
        sa.CheckConstraint("min_order_qty > 0", name="ck_products_min_order_qty_positive"),
        sa.CheckConstraint(
            "antigaspi_stock_threshold >= 0", name="ck_products_antigaspi_threshold_non_negative"
        ),
        sa.CheckConstraint(
            "unit_type != 'UNIT' OR qty_step = floor(qty_step)",
            name="ck_products_unit_qty_step_integer",
        ),
        sa.CheckConstraint(
            "unit_type != 'UNIT' OR min_order_qty = floor(min_order_qty)",
            name="ck_products_unit_min_order_qty_integer",
        ),
        sa.ForeignKeyConstraint(
            ["supplier_id"], ["users.id"], name="fk_products_supplier_id_users"
        ),
        sa.ForeignKeyConstraint(
            ["category_id"], ["categories.id"], name="fk_products_category_id_categories"
        ),
        sa.ForeignKeyConstraint(
            ["seasonal_produce_id"],
            ["seasonal_produce.id"],
            name="fk_products_seasonal_produce_id_seasonal_produce",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_products"),
        sa.UniqueConstraint("supplier_id", "sku", name="uq_products_supplier_sku"),
    )
    op.create_index("ix_products_supplier_id", "products", ["supplier_id"])
    op.create_index("ix_products_category_active", "products", ["category_id", "is_active"])
    op.create_index("ix_products_seasonal_produce_id", "products", ["seasonal_produce_id"])
    op.execute("CREATE INDEX ix_products_lower_name_fr ON products (lower(name_fr))")

    # 9. carts
    op.create_table(
        "carts",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("wilaya_code", sa.Integer(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["customer_id"], ["users.id"], ondelete="CASCADE", name="fk_carts_customer_id_users"
        ),
        sa.ForeignKeyConstraint(
            ["wilaya_code"], ["wilayas.code"], name="fk_carts_wilaya_code_wilayas"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_carts"),
        sa.UniqueConstraint("customer_id", name="uq_carts_customer_id"),
    )
    op.create_index("ix_carts_wilaya_code", "carts", ["wilaya_code"])

    # 10. cart_items
    op.create_table(
        "cart_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("cart_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=10, scale=3), nullable=False),
        sa.Column("added_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_cart_items_cart_item_qty_positive"),
        sa.ForeignKeyConstraint(
            ["cart_id"], ["carts.id"], ondelete="CASCADE", name="fk_cart_items_cart_id_carts"
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name="fk_cart_items_product_id_products"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_cart_items"),
        sa.UniqueConstraint("cart_id", "product_id", name="uq_cart_items_cart_product"),
    )
    op.create_index("ix_cart_items_cart_id", "cart_items", ["cart_id"])
    op.create_index("ix_cart_items_product_id", "cart_items", ["product_id"])

    # 11. orders
    op.create_table(
        "orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("order_number", sa.String(length=30), nullable=False),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("wilaya_code", sa.Integer(), nullable=False),
        sa.Column("local_warehouse_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("delivery_agent_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("address_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", order_status, nullable=False, server_default="PENDING"),
        sa.Column("subtotal_dzd", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("discount_total_dzd", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("delivery_fee_dzd", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("total_dzd", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("payment_method", sa.String(length=20), nullable=False),
        sa.Column("delivery_address", sa.Text(), nullable=False),
        sa.Column("delivery_phone", sa.String(length=20), nullable=False),
        sa.Column("customer_note", sa.Text(), nullable=True),
        sa.Column("idempotency_key", sa.String(length=64), nullable=False),
        sa.Column("delivery_code", sa.String(length=6), nullable=False),
        sa.Column("delivery_failed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("delivery_fail_reason", sa.Text(), nullable=True),
        sa.Column("pod_photo_url", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["customer_id"], ["users.id"], name="fk_orders_customer_id_users"),
        sa.ForeignKeyConstraint(
            ["wilaya_code"], ["wilayas.code"], name="fk_orders_wilaya_code_wilayas"
        ),
        sa.ForeignKeyConstraint(
            ["local_warehouse_id"],
            ["warehouses.id"],
            name="fk_orders_local_warehouse_id_warehouses",
        ),
        sa.ForeignKeyConstraint(
            ["delivery_agent_id"], ["users.id"], name="fk_orders_delivery_agent_id_users"
        ),
        sa.ForeignKeyConstraint(
            ["address_id"],
            ["addresses.id"],
            ondelete="SET NULL",
            name="fk_orders_address_id_addresses",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_orders"),
        sa.UniqueConstraint("order_number", name="uq_orders_order_number"),
        sa.UniqueConstraint(
            "customer_id", "idempotency_key", name="uq_orders_customer_idempotency"
        ),
    )
    op.create_index("ix_orders_customer_created", "orders", ["customer_id", "created_at"])
    op.create_index("ix_orders_wilaya_code", "orders", ["wilaya_code"])
    op.create_index("ix_orders_local_warehouse_id", "orders", ["local_warehouse_id"])
    op.create_index("ix_orders_delivery_agent_id", "orders", ["delivery_agent_id"])
    op.create_index("ix_orders_address_id", "orders", ["address_id"])

    # 12. sub_orders
    op.create_table(
        "sub_orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("sub_order_number", sa.String(length=40), nullable=False),
        sa.Column("order_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("supplier_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status", sub_order_status, nullable=False, server_default="PENDING"),
        sa.Column("subtotal_dzd", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("discount_total_dzd", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("total_dzd", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ready_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["order_id"], ["orders.id"], ondelete="CASCADE", name="fk_sub_orders_order_id_orders"
        ),
        sa.ForeignKeyConstraint(
            ["supplier_id"], ["users.id"], name="fk_sub_orders_supplier_id_users"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_sub_orders"),
        sa.UniqueConstraint("sub_order_number", name="uq_sub_orders_sub_order_number"),
        sa.UniqueConstraint("order_id", "supplier_id", name="uq_sub_orders_order_supplier"),
    )
    op.create_index("ix_sub_orders_order_id", "sub_orders", ["order_id"])
    op.create_index("ix_sub_orders_supplier_status", "sub_orders", ["supplier_id", "status"])

    # 13. order_items
    op.create_table(
        "order_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("sub_order_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("order_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_name_fr", sa.String(length=150), nullable=False),
        sa.Column("unit_type", unit_type, nullable=False),
        sa.Column("is_antigaspi", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("quantity", sa.Numeric(precision=10, scale=3), nullable=False),
        sa.Column("unit_price", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("discount_pct", sa.Numeric(precision=5, scale=2), nullable=False),
        sa.Column("discount_applied", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("line_total", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_order_items_order_item_qty_positive"),
        sa.CheckConstraint("unit_price > 0", name="ck_order_items_order_item_unit_price_positive"),
        sa.ForeignKeyConstraint(
            ["sub_order_id"],
            ["sub_orders.id"],
            ondelete="CASCADE",
            name="fk_order_items_sub_order_id_sub_orders",
        ),
        sa.ForeignKeyConstraint(
            ["order_id"], ["orders.id"], ondelete="CASCADE", name="fk_order_items_order_id_orders"
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name="fk_order_items_product_id_products"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_order_items"),
        sa.UniqueConstraint("sub_order_id", "product_id", name="uq_order_items_sub_order_product"),
    )
    op.create_index("ix_order_items_sub_order_id", "order_items", ["sub_order_id"])
    op.create_index("ix_order_items_order_id", "order_items", ["order_id"])
    op.create_index("ix_order_items_product_id", "order_items", ["product_id"])

    # 14. sub_order_status_history
    op.create_table(
        "sub_order_status_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("sub_order_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("from_status", sub_order_status, nullable=True),
        sa.Column("to_status", sub_order_status, nullable=False),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["sub_order_id"],
            ["sub_orders.id"],
            ondelete="CASCADE",
            name="fk_sub_order_status_history_sub_order_id_sub_orders",
        ),
        sa.ForeignKeyConstraint(
            ["actor_id"], ["users.id"], name="fk_sub_order_status_history_actor_id_users"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_sub_order_status_history"),
    )
    op.create_index(
        "ix_sub_order_status_history_sub_order_id", "sub_order_status_history", ["sub_order_id"]
    )
    op.create_index(
        "ix_sub_order_status_history_actor_id", "sub_order_status_history", ["actor_id"]
    )

    # 15. order_ratings
    op.create_table(
        "order_ratings",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("order_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("stars", sa.SmallInteger(), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "stars >= 1 AND stars <= 5", name="ck_order_ratings_order_rating_stars_range"
        ),
        sa.ForeignKeyConstraint(
            ["order_id"], ["orders.id"], ondelete="CASCADE", name="fk_order_ratings_order_id_orders"
        ),
        sa.ForeignKeyConstraint(
            ["customer_id"], ["users.id"], name="fk_order_ratings_customer_id_users"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_order_ratings"),
        sa.UniqueConstraint("order_id", name="uq_order_ratings_order_id"),
    )
    op.create_index("ix_order_ratings_customer_id", "order_ratings", ["customer_id"])

    # 16. warehouse_inventories
    op.create_table(
        "warehouse_inventories",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("warehouse_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "available_qty",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="0.000",
        ),
        sa.Column(
            "reserved_qty",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="0.000",
        ),
        sa.Column(
            "incoming_qty",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="0.000",
        ),
        sa.Column(
            "min_threshold",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="10.000",
        ),
        sa.Column(
            "reorder_qty",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="50.000",
        ),
        sa.Column("harvested_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", inventory_status, nullable=False, server_default="OUT_OF_STOCK"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "available_qty >= 0", name="ck_warehouse_inventories_inv_available_non_negative"
        ),
        sa.CheckConstraint(
            "reserved_qty >= 0", name="ck_warehouse_inventories_inv_reserved_non_negative"
        ),
        sa.CheckConstraint(
            "incoming_qty >= 0", name="ck_warehouse_inventories_inv_incoming_non_negative"
        ),
        sa.CheckConstraint(
            "min_threshold >= 0", name="ck_warehouse_inventories_inv_min_threshold_non_negative"
        ),
        sa.CheckConstraint(
            "reorder_qty >= 0", name="ck_warehouse_inventories_inv_reorder_qty_non_negative"
        ),
        sa.ForeignKeyConstraint(
            ["warehouse_id"],
            ["warehouses.id"],
            name="fk_warehouse_inventories_warehouse_id_warehouses",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name="fk_warehouse_inventories_product_id_products"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_warehouse_inventories"),
        sa.UniqueConstraint("warehouse_id", "product_id", name="uq_warehouse_inventories_wh_prod"),
    )
    op.create_index(
        "ix_warehouse_inventories_wh_prod", "warehouse_inventories", ["warehouse_id", "product_id"]
    )
    op.create_index("ix_warehouse_inventories_product_id", "warehouse_inventories", ["product_id"])

    # 17. inventory_movements
    op.create_table(
        "inventory_movements",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("warehouse_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("movement_type", movement_type, nullable=False),
        sa.Column("qty_delta", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column(
            "reserved_delta",
            sa.Numeric(precision=12, scale=3),
            nullable=False,
            server_default="0.000",
        ),
        sa.Column("available_after", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("reference_type", reference_type, nullable=False),
        sa.Column("reference_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["warehouse_id"],
            ["warehouses.id"],
            name="fk_inventory_movements_warehouse_id_warehouses",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name="fk_inventory_movements_product_id_products"
        ),
        sa.ForeignKeyConstraint(
            ["actor_id"], ["users.id"], name="fk_inventory_movements_actor_id_users"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_inventory_movements"),
    )
    op.create_index(
        "ix_inventory_movements_wh_prod_created",
        "inventory_movements",
        ["warehouse_id", "product_id", "created_at"],
    )
    op.create_index("ix_inventory_movements_actor_id", "inventory_movements", ["actor_id"])

    # 18. alerts
    op.create_table(
        "alerts",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("warehouse_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("alert_type", alert_type, nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("is_resolved", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["warehouse_id"], ["warehouses.id"], name="fk_alerts_warehouse_id_warehouses"
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name="fk_alerts_product_id_products"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_alerts"),
    )
    op.create_index("ix_alerts_warehouse_id", "alerts", ["warehouse_id"])
    op.create_index("ix_alerts_product_id", "alerts", ["product_id"])
    op.create_index(
        "uq_alerts_unresolved_per_wh_prod_type",
        "alerts",
        ["warehouse_id", "product_id", "alert_type"],
        unique=True,
        postgresql_where=sa.text("is_resolved IS FALSE"),
    )

    # 19. stock_transfers
    op.create_table(
        "stock_transfers",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("transfer_number", sa.String(length=30), nullable=False),
        sa.Column("transfer_type", transfer_type, nullable=False),
        sa.Column("source_warehouse_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("dest_warehouse_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("parent_transfer_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", transfer_status, nullable=False, server_default="REQUESTED"),
        sa.Column("trigger_inventory_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("requested_by", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("approved_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("estimated_arrival_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("shipped_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["source_warehouse_id"],
            ["warehouses.id"],
            name="fk_stock_transfers_source_warehouse_id_warehouses",
        ),
        sa.ForeignKeyConstraint(
            ["dest_warehouse_id"],
            ["warehouses.id"],
            name="fk_stock_transfers_dest_warehouse_id_warehouses",
        ),
        sa.ForeignKeyConstraint(
            ["parent_transfer_id"],
            ["stock_transfers.id"],
            name="fk_stock_transfers_parent_transfer_id_stock_transfers",
        ),
        sa.ForeignKeyConstraint(
            ["trigger_inventory_id"],
            ["warehouse_inventories.id"],
            name="fk_stock_transfers_trigger_inventory_id_warehouse_inventories",
        ),
        sa.ForeignKeyConstraint(
            ["requested_by"], ["users.id"], name="fk_stock_transfers_requested_by_users"
        ),
        sa.ForeignKeyConstraint(
            ["approved_by"], ["users.id"], name="fk_stock_transfers_approved_by_users"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_stock_transfers"),
        sa.UniqueConstraint("transfer_number", name="uq_stock_transfers_transfer_number"),
    )
    op.create_index(
        "ix_stock_transfers_source_warehouse_id", "stock_transfers", ["source_warehouse_id"]
    )
    op.create_index(
        "ix_stock_transfers_dest_warehouse_id", "stock_transfers", ["dest_warehouse_id"]
    )
    op.create_index(
        "ix_stock_transfers_parent_transfer_id", "stock_transfers", ["parent_transfer_id"]
    )
    op.create_index(
        "ix_stock_transfers_trigger_inventory_id", "stock_transfers", ["trigger_inventory_id"]
    )
    op.create_index("ix_stock_transfers_requested_by", "stock_transfers", ["requested_by"])
    op.create_index("ix_stock_transfers_approved_by", "stock_transfers", ["approved_by"])

    # 20. stock_transfer_items
    op.create_table(
        "stock_transfer_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("transfer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("qty_requested", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("qty_shipped", sa.Numeric(precision=12, scale=3), nullable=True),
        sa.Column("qty_received", sa.Numeric(precision=12, scale=3), nullable=True),
        sa.CheckConstraint(
            "qty_requested > 0", name="ck_stock_transfer_items_trf_item_qty_requested_positive"
        ),
        sa.CheckConstraint(
            "qty_shipped IS NULL OR qty_shipped >= 0",
            name="ck_stock_transfer_items_trf_item_qty_shipped_non_negative",
        ),
        sa.CheckConstraint(
            "qty_received IS NULL OR qty_received >= 0",
            name="ck_stock_transfer_items_trf_item_qty_received_non_negative",
        ),
        sa.ForeignKeyConstraint(
            ["transfer_id"],
            ["stock_transfers.id"],
            ondelete="CASCADE",
            name="fk_stock_transfer_items_transfer_id_stock_transfers",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name="fk_stock_transfer_items_product_id_products"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_stock_transfer_items"),
        sa.UniqueConstraint("transfer_id", "product_id", name="uq_stock_transfer_items_trf_prod"),
    )
    op.create_index("ix_stock_transfer_items_transfer_id", "stock_transfer_items", ["transfer_id"])
    op.create_index("ix_stock_transfer_items_product_id", "stock_transfer_items", ["product_id"])

    # 21. supply_requests
    op.create_table(
        "supply_requests",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("request_number", sa.String(length=30), nullable=False),
        sa.Column("origin", supply_origin, nullable=False),
        sa.Column("supplier_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("dest_warehouse_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("qty_requested", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("proposed_qty", sa.Numeric(precision=12, scale=3), nullable=True),
        sa.Column("proposed_price_dzd", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column("proposed_delivery_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("qty_received", sa.Numeric(precision=12, scale=3), nullable=True),
        sa.Column("quality_approved", sa.Boolean(), nullable=True),
        sa.Column("qa_note", sa.Text(), nullable=True),
        sa.Column("harvested_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("purchase_order_draft", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("supplier_invoice_url", sa.Text(), nullable=True),
        sa.Column("status", supply_status, nullable=False, server_default="REQUESTED"),
        sa.Column("trigger_inventory_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("requested_by", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("approved_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("shipped_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivery_info", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("quality_photo_url", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "qty_requested > 0", name="ck_supply_requests_supply_qty_requested_positive"
        ),
        sa.ForeignKeyConstraint(
            ["supplier_id"], ["users.id"], name="fk_supply_requests_supplier_id_users"
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name="fk_supply_requests_product_id_products"
        ),
        sa.ForeignKeyConstraint(
            ["dest_warehouse_id"],
            ["warehouses.id"],
            name="fk_supply_requests_dest_warehouse_id_warehouses",
        ),
        sa.ForeignKeyConstraint(
            ["trigger_inventory_id"],
            ["warehouse_inventories.id"],
            name="fk_supply_requests_trigger_inventory_id_warehouse_inventories",
        ),
        sa.ForeignKeyConstraint(
            ["requested_by"], ["users.id"], name="fk_supply_requests_requested_by_users"
        ),
        sa.ForeignKeyConstraint(
            ["approved_by"], ["users.id"], name="fk_supply_requests_approved_by_users"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_supply_requests"),
        sa.UniqueConstraint("request_number", name="uq_supply_requests_request_number"),
    )
    op.create_index("ix_supply_requests_supplier_id", "supply_requests", ["supplier_id"])
    op.create_index("ix_supply_requests_product_id", "supply_requests", ["product_id"])
    op.create_index(
        "ix_supply_requests_dest_warehouse_id", "supply_requests", ["dest_warehouse_id"]
    )
    op.create_index(
        "ix_supply_requests_trigger_inventory_id", "supply_requests", ["trigger_inventory_id"]
    )
    op.create_index("ix_supply_requests_requested_by", "supply_requests", ["requested_by"])
    op.create_index("ix_supply_requests_approved_by", "supply_requests", ["approved_by"])

    # 22. notifications
    op.create_table(
        "notifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("type", sa.String(length=40), nullable=False),
        sa.Column("title", sa.String(length=150), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("reference_type", reference_type, nullable=True),
        sa.Column("reference_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="CASCADE", name="fk_notifications_user_id_users"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_notifications"),
    )
    op.create_index("ix_notifications_user_is_read", "notifications", ["user_id", "is_read"])

    # 23. system_settings
    op.create_table(
        "system_settings",
        sa.Column("key", sa.String(length=50), nullable=False),
        sa.Column("value", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["updated_by"], ["users.id"], name="fk_system_settings_updated_by_users"
        ),
        sa.PrimaryKeyConstraint("key", name="pk_system_settings"),
    )
    op.create_index("ix_system_settings_updated_by", "system_settings", ["updated_by"])


def downgrade() -> None:
    op.drop_table("system_settings")
    op.drop_table("notifications")
    op.drop_table("supply_requests")
    op.drop_table("stock_transfer_items")
    op.drop_table("stock_transfers")
    op.drop_table("alerts")
    op.drop_table("inventory_movements")
    op.drop_table("warehouse_inventories")
    op.drop_table("order_ratings")
    op.drop_table("sub_order_status_history")
    op.drop_table("order_items")
    op.drop_table("sub_orders")
    op.drop_table("orders")
    op.drop_table("cart_items")
    op.drop_table("carts")
    op.drop_table("products")
    op.drop_table("seasonal_produce")
    op.drop_table("categories")
    op.drop_table("addresses")
    op.drop_table("supplier_profiles")
    op.drop_table("users")
    op.drop_table("warehouses")
    op.drop_table("wilayas")

    bind = op.get_bind()
    for enum_obj in reversed(ALL_ENUMS):
        enum_obj.drop(bind, checkfirst=True)
