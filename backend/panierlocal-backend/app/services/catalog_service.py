from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import false, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.domain.inventory_rules import compute_availability
from app.domain.pricing import antigaspi_active, compute_effective_price, format_money
from app.domain.quantities import (
    QuantityValidationError,
    format_quantity,
    validate_product_step_rules,
)
from app.domain.seasonality import is_in_season, normalize_produce_name
from app.models.base import utcnow
from app.models.catalog import Category, Product, SeasonalProduce
from app.models.enums import InventoryStatus, Region, WarehouseType
from app.models.identity import SupplierProfile, User, Warehouse, Wilaya
from app.models.inventory import WarehouseInventory
from app.schemas.catalog import (
    AdminProductOut,
    AdminProductUpdate,
    AlternativesResponse,
    CategoryBrief,
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    ProductCatalogOut,
    SupplierBrief,
    SupplierProductCreate,
    SupplierProductOut,
    SupplierProductUpdate,
    WarehouseCreate,
    WarehouseOut,
    WarehouseUpdate,
    WilayaOut,
    WilayaUpdate,
)
from app.schemas.common import PaginationEnvelope, to_iso_utc
from app.services.settings_service import get_antigaspi_params


def resolve_local_warehouse(db: Session, wilaya_code: int) -> Warehouse | None:
    return db.scalar(
        select(Warehouse).where(
            Warehouse.wilaya_code == wilaya_code,
            Warehouse.type == WarehouseType.LOCAL_WILAYA,
            Warehouse.is_active.is_(True),
        )
    )


def list_wilayas(
    db: Session, region: Region | None = None, served: bool | None = None
) -> list[WilayaOut]:
    served_codes = set(
        db.scalars(
            select(Warehouse.wilaya_code).where(
                Warehouse.type == WarehouseType.LOCAL_WILAYA,
                Warehouse.is_active.is_(True),
            )
        ).all()
    )
    stmt = select(Wilaya).order_by(Wilaya.code.asc())
    if region is not None:
        stmt = stmt.where(Wilaya.region == region)
    rows = db.scalars(stmt).all()
    out: list[WilayaOut] = []
    for w in rows:
        is_served = w.code in served_codes
        if served is not None and is_served != served:
            continue
        out.append(
            WilayaOut(
                code=w.code,
                name_fr=w.name_fr,
                name_ar=w.name_ar,
                region=w.region,
                is_served=is_served,
            )
        )
    return out


def update_wilaya(db: Session, code: int, payload: WilayaUpdate) -> WilayaOut:
    w = db.get(Wilaya, code)
    if w is None:
        raise AppError(404, "NOT_FOUND", "Wilaya not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(w, field, val)
    db.commit()
    db.refresh(w)
    is_served = resolve_local_warehouse(db, w.code) is not None
    return WilayaOut(
        code=w.code,
        name_fr=w.name_fr,
        name_ar=w.name_ar,
        region=w.region,
        is_served=is_served,
    )


def list_categories(db: Session) -> list[CategoryOut]:
    rows = db.scalars(
        select(Category).order_by(Category.sort_order.asc(), Category.name_fr.asc())
    ).all()
    return [CategoryOut.model_validate(c) for c in rows]


def create_category(db: Session, payload: CategoryCreate) -> CategoryOut:
    if payload.parent_id is not None and db.get(Category, payload.parent_id) is None:
        raise AppError(404, "NOT_FOUND", "Parent category not found")
    cat = Category(
        slug=payload.slug.strip().lower(),
        name_fr=payload.name_fr.strip(),
        name_ar=payload.name_ar.strip(),
        parent_id=payload.parent_id,
        sort_order=payload.sort_order,
    )
    db.add(cat)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            409, "DUPLICATE", "Category slug already exists", details={"field": "slug"}
        ) from exc
    db.refresh(cat)
    return CategoryOut.model_validate(cat)


def update_category(db: Session, category_id: UUID, payload: CategoryUpdate) -> CategoryOut:
    cat = db.get(Category, category_id)
    if cat is None:
        raise AppError(404, "NOT_FOUND", "Category not found")
    updates = payload.model_dump(exclude_unset=True)
    if "parent_id" in updates and updates["parent_id"] is not None:
        if updates["parent_id"] == category_id:
            raise AppError(422, "VALIDATION_ERROR", "Category cannot be its own parent")
        if db.get(Category, updates["parent_id"]) is None:
            raise AppError(404, "NOT_FOUND", "Parent category not found")
    for field, val in updates.items():
        setattr(cat, field, val)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            409, "DUPLICATE", "Category slug already exists", details={"field": "slug"}
        ) from exc
    db.refresh(cat)
    return CategoryOut.model_validate(cat)


def delete_category(db: Session, category_id: UUID) -> None:
    cat = db.get(Category, category_id)
    if cat is None:
        raise AppError(404, "NOT_FOUND", "Category not found")
    has_products = db.scalar(select(Product.id).where(Product.category_id == category_id).limit(1))
    if has_products is not None:
        raise AppError(409, "STATE_CONFLICT", "Cannot delete category that still has products")
    db.delete(cat)
    db.commit()


def serialize_warehouse(wh: Warehouse) -> WarehouseOut:
    return WarehouseOut(
        id=wh.id,
        code=wh.code,
        name_fr=wh.name_fr,
        name_ar=wh.name_ar,
        type=wh.type,
        region=wh.region,
        wilaya_code=wh.wilaya_code,
        parent_rdc_id=wh.parent_rdc_id,
        address=wh.address,
        latitude=str(wh.latitude) if wh.latitude is not None else None,
        longitude=str(wh.longitude) if wh.longitude is not None else None,
        is_active=wh.is_active,
    )


def list_warehouses(
    db: Session,
    wh_type: WarehouseType | None = None,
    region: Region | None = None,
) -> list[WarehouseOut]:
    stmt = select(Warehouse).order_by(Warehouse.code.asc())
    if wh_type is not None:
        stmt = stmt.where(Warehouse.type == wh_type)
    if region is not None:
        stmt = stmt.where(Warehouse.region == region)
    return [serialize_warehouse(w) for w in db.scalars(stmt).all()]


def create_warehouse(db: Session, payload: WarehouseCreate) -> WarehouseOut:
    if db.get(Wilaya, payload.wilaya_code) is None:
        raise AppError(422, "VALIDATION_ERROR", "Unknown wilaya_code")
    if payload.type == WarehouseType.LOCAL_WILAYA:
        if payload.parent_rdc_id is None:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "parent_rdc_id is required for LOCAL_WILAYA warehouses",
            )
        parent = db.get(Warehouse, payload.parent_rdc_id)
        if parent is None or parent.type != WarehouseType.REGIONAL_DC:
            raise AppError(422, "VALIDATION_ERROR", "parent_rdc_id must reference a REGIONAL_DC")

    wh = Warehouse(
        code=payload.code.strip().upper(),
        name_fr=payload.name_fr.strip(),
        name_ar=payload.name_ar.strip(),
        type=payload.type,
        region=payload.region,
        wilaya_code=payload.wilaya_code,
        parent_rdc_id=payload.parent_rdc_id,
        address=payload.address,
        latitude=payload.latitude,
        longitude=payload.longitude,
        is_active=True,
    )
    db.add(wh)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            409,
            "DUPLICATE",
            "Warehouse code already exists or active local warehouse already exists for this wilaya",
        ) from exc
    db.refresh(wh)
    return serialize_warehouse(wh)


def update_warehouse(db: Session, warehouse_id: UUID, payload: WarehouseUpdate) -> WarehouseOut:
    wh = db.get(Warehouse, warehouse_id)
    if wh is None:
        raise AppError(404, "NOT_FOUND", "Warehouse not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(wh, field, val)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(409, "DUPLICATE", "Conflicting active local warehouse for wilaya") from exc
    db.refresh(wh)
    return serialize_warehouse(wh)


def build_product_catalog_dto(
    product: Product,
    local_inv: WarehouseInventory | None,
    rdc_available_qty: Decimal,
    antigaspi_hours: int,
    antigaspi_discount_pct: Decimal,
    now: datetime,
) -> ProductCatalogOut:
    local_avail = local_inv.available_qty if local_inv is not None else Decimal("0.000")
    harvested = local_inv.harvested_at if local_inv is not None else None
    stock_status = local_inv.status if local_inv is not None else InventoryStatus.OUT_OF_STOCK
    availability = compute_availability(local_avail, rdc_available_qty)
    is_ag = antigaspi_active(
        is_fresh=product.is_fresh,
        harvested_at=harvested,
        available_qty=local_avail,
        threshold=product.antigaspi_stock_threshold,
        now=now,
        hours=antigaspi_hours,
    )
    effective_price = compute_effective_price(product.base_price_dzd, is_ag, antigaspi_discount_pct)
    season_mask = (
        product.seasonal_produce.months_mask if product.seasonal_produce is not None else None
    )
    in_season = is_in_season(season_mask, now.month)
    unit = product.unit_type.value
    sp = product.supplier.supplier_profile

    return ProductCatalogOut(
        id=product.id,
        sku=product.sku,
        name_fr=product.name_fr,
        name_ar=product.name_ar,
        category=CategoryBrief(
            id=product.category.id,
            slug=product.category.slug,
            name_fr=product.category.name_fr,
            name_ar=product.category.name_ar,
        ),
        unit_type=product.unit_type,
        qty_step=format_quantity(product.qty_step, unit),
        min_order_qty=format_quantity(product.min_order_qty, unit),
        base_price_dzd=format_money(product.base_price_dzd),
        effective_price_dzd=format_money(effective_price),
        antigaspi_active=is_ag,
        antigaspi_discount_pct=format_money(antigaspi_discount_pct) if is_ag else "0.00",
        is_in_season=in_season,
        availability=availability,  # type: ignore[arg-type]
        stock_status=stock_status,
        available_qty=format_quantity(local_avail, unit),
        image_url=product.image_url,
        supplier=SupplierBrief(
            id=product.supplier_id,
            farm_name_fr=sp.farm_name_fr if sp else product.supplier.full_name,
            farm_name_ar=sp.farm_name_ar if sp else product.supplier.full_name,
            wilaya_code=sp.wilaya_code if sp else 16,
        ),
    )


def _load_warehouse_inventories_map(
    db: Session,
    warehouse_id: UUID | None,
    product_ids: list[UUID],
) -> dict[UUID, WarehouseInventory]:
    if warehouse_id is None or not product_ids:
        return {}
    rows = db.scalars(
        select(WarehouseInventory).where(
            WarehouseInventory.warehouse_id == warehouse_id,
            WarehouseInventory.product_id.in_(product_ids),
        )
    ).all()
    return {r.product_id: r for r in rows}


def _filter_by_category_slug(stmt, db: Session, slug: str):
    """Restrict a Product query to a category (by slug) and its direct sub-categories."""
    root_id = db.scalar(select(Category.id).where(Category.slug == slug))
    if root_id is None:
        return stmt.where(false())
    ids = select(Category.id).where(or_(Category.id == root_id, Category.parent_id == root_id))
    return stmt.where(Product.category_id.in_(ids))


def list_catalog_products(
    db: Session,
    wilaya_code: int,
    q: str | None = None,
    category_slug: str | None = None,
    antigaspi_only: bool = False,
    in_season_only: bool = False,
    available_only: bool = False,
    supplier_id: UUID | None = None,
    sort: str = "newest",
    page: int = 1,
    page_size: int = 20,
) -> PaginationEnvelope[ProductCatalogOut]:
    if db.get(Wilaya, wilaya_code) is None:
        raise AppError(422, "VALIDATION_ERROR", "Unknown wilaya_code")

    local_wh = resolve_local_warehouse(db, wilaya_code)
    rdc_id = local_wh.parent_rdc_id if local_wh is not None else None

    stmt = (
        select(Product)
        .join(User, Product.supplier_id == User.id)
        .join(SupplierProfile, SupplierProfile.user_id == User.id)
        .options(
            selectinload(Product.category),
            selectinload(Product.seasonal_produce),
            selectinload(Product.supplier).selectinload(User.supplier_profile),
        )
        .where(Product.is_active.is_(True), SupplierProfile.is_verified.is_(True))
    )
    if category_slug:
        stmt = _filter_by_category_slug(stmt, db, category_slug)
    if supplier_id is not None:
        stmt = stmt.where(Product.supplier_id == supplier_id)
    if q:
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Product.name_fr).like(term),
                func.lower(Product.name_ar).like(term),
                func.lower(Product.sku).like(term),
            )
        )

    products = db.scalars(stmt.order_by(Product.created_at.desc())).all()
    product_ids = [p.id for p in products]

    local_map = _load_warehouse_inventories_map(db, local_wh.id if local_wh else None, product_ids)
    rdc_map = _load_warehouse_inventories_map(db, rdc_id, product_ids)
    hours, discount_pct = get_antigaspi_params(db)
    now = utcnow()

    dtos: list[ProductCatalogOut] = []
    for p in products:
        local_inv = local_map.get(p.id)
        rdc_inv = rdc_map.get(p.id)
        rdc_avail = rdc_inv.available_qty if rdc_inv is not None else Decimal("0.000")
        dto = build_product_catalog_dto(p, local_inv, rdc_avail, hours, discount_pct, now)
        if antigaspi_only and not dto.antigaspi_active:
            continue
        if in_season_only and not dto.is_in_season:
            continue
        if available_only and dto.availability != "IN_STOCK":
            continue
        dtos.append(dto)

    if sort == "price_asc":
        dtos.sort(key=lambda d: Decimal(d.effective_price_dzd))
    elif sort == "price_desc":
        dtos.sort(key=lambda d: Decimal(d.effective_price_dzd), reverse=True)
    elif sort == "name":
        dtos.sort(key=lambda d: d.name_fr.lower())

    total = len(dtos)
    start = (page - 1) * page_size
    return PaginationEnvelope(
        items=dtos[start : start + page_size],
        page=page,
        page_size=page_size,
        total=total,
    )


def get_catalog_product_detail(
    db: Session, product_id: UUID, wilaya_code: int
) -> ProductCatalogOut:
    if db.get(Wilaya, wilaya_code) is None:
        raise AppError(422, "VALIDATION_ERROR", "Unknown wilaya_code")
    product = db.scalar(
        select(Product)
        .options(
            selectinload(Product.category),
            selectinload(Product.seasonal_produce),
            selectinload(Product.supplier).selectinload(User.supplier_profile),
        )
        .where(Product.id == product_id, Product.is_active.is_(True))
    )
    if product is None:
        raise AppError(404, "NOT_FOUND", "Product not found")

    local_wh = resolve_local_warehouse(db, wilaya_code)
    local_inv = (
        db.scalar(
            select(WarehouseInventory).where(
                WarehouseInventory.warehouse_id == local_wh.id,
                WarehouseInventory.product_id == product.id,
            )
        )
        if local_wh is not None
        else None
    )
    rdc_avail = Decimal("0.000")
    if local_wh is not None and local_wh.parent_rdc_id is not None:
        rdc_inv = db.scalar(
            select(WarehouseInventory).where(
                WarehouseInventory.warehouse_id == local_wh.parent_rdc_id,
                WarehouseInventory.product_id == product.id,
            )
        )
        if rdc_inv is not None:
            rdc_avail = rdc_inv.available_qty

    hours, discount_pct = get_antigaspi_params(db)
    return build_product_catalog_dto(product, local_inv, rdc_avail, hours, discount_pct, utcnow())


def get_product_alternatives(
    db: Session, product_id: UUID, wilaya_code: int, limit: int = 4
) -> AlternativesResponse:
    product = db.get(Product, product_id)
    if product is None:
        raise AppError(404, "NOT_FOUND", "Product not found")

    catalog = list_catalog_products(
        db=db,
        wilaya_code=wilaya_code,
        category_id=product.category_id,
        available_only=True,
        page=1,
        page_size=50,
    )
    candidates = [item for item in catalog.items if item.id != product_id]
    # Rank: 1) in-season first, 2) price closest to original
    candidates.sort(
        key=lambda d: (
            0 if d.is_in_season else 1,
            abs(Decimal(d.effective_price_dzd) - product.base_price_dzd),
        )
    )
    return AlternativesResponse(items=candidates[:limit])


def serialize_supplier_product(p: Product) -> SupplierProductOut:
    unit = p.unit_type.value
    return SupplierProductOut(
        id=p.id,
        sku=p.sku,
        name_fr=p.name_fr,
        name_ar=p.name_ar,
        description_fr=p.description_fr,
        description_ar=p.description_ar,
        category_id=p.category_id,
        unit_type=p.unit_type,
        base_price_dzd=format_money(p.base_price_dzd),
        qty_step=format_quantity(p.qty_step, unit),
        min_order_qty=format_quantity(p.min_order_qty, unit),
        is_fresh=p.is_fresh,
        antigaspi_stock_threshold=format_quantity(p.antigaspi_stock_threshold, unit),
        seasonal_produce_id=p.seasonal_produce_id,
        image_url=p.image_url,
        is_active=p.is_active,
        created_at=to_iso_utc(p.created_at) or "",
        updated_at=to_iso_utc(p.updated_at) or "",
    )


def _auto_link_seasonal_produce(db: Session, name_fr: str) -> UUID | None:
    norm = normalize_produce_name(name_fr)
    exact = db.scalar(select(SeasonalProduce.id).where(SeasonalProduce.name_normalized == norm))
    if exact is not None:
        return exact
    # Fallback: match if a seasonal produce name is contained in product name_fr
    all_sp = db.scalars(select(SeasonalProduce)).all()
    for sp in all_sp:
        if sp.name_normalized and sp.name_normalized in norm:
            return sp.id
    return None


def list_supplier_products(
    db: Session,
    supplier_id: UUID,
    page: int,
    page_size: int,
    q: str | None = None,
    category_slug: str | None = None,
    is_active: bool | None = None,
) -> PaginationEnvelope[SupplierProductOut]:
    stmt = select(Product).where(Product.supplier_id == supplier_id)
    if q:
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Product.name_fr).like(term),
                func.lower(Product.name_ar).like(term),
                func.lower(Product.sku).like(term),
            )
        )
    if category_slug:
        stmt = _filter_by_category_slug(stmt, db, category_slug)
    if is_active is not None:
        stmt = stmt.where(Product.is_active.is_(is_active))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(Product.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return PaginationEnvelope(
        items=[serialize_supplier_product(p) for p in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def create_supplier_product(
    db: Session, supplier: User, payload: SupplierProductCreate
) -> SupplierProductOut:
    try:
        validate_product_step_rules(
            payload.unit_type.value, payload.qty_step, payload.min_order_qty
        )
    except QuantityValidationError as exc:
        raise AppError(
            422,
            "INVALID_QUANTITY",
            exc.message,
            details=[{"field": "qty_step", "message": exc.message}],
        ) from exc

    if db.get(Category, payload.category_id) is None:
        raise AppError(404, "NOT_FOUND", "Category not found")

    threshold = (
        payload.antigaspi_stock_threshold
        if payload.antigaspi_stock_threshold is not None
        else Decimal("10.000")
    )
    sp_id = _auto_link_seasonal_produce(db, payload.name_fr)

    product = Product(
        supplier_id=supplier.id,
        category_id=payload.category_id,
        sku=payload.sku.strip().upper(),
        name_fr=payload.name_fr.strip(),
        name_ar=payload.name_ar.strip(),
        description_fr=payload.description_fr,
        description_ar=payload.description_ar,
        unit_type=payload.unit_type,
        base_price_dzd=payload.base_price_dzd,
        qty_step=payload.qty_step,
        min_order_qty=payload.min_order_qty,
        is_fresh=payload.is_fresh,
        antigaspi_stock_threshold=threshold,
        seasonal_produce_id=sp_id,
        image_url=payload.image_url,
        is_active=True,
    )
    db.add(product)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            409, "DUPLICATE", "SKU already exists for this supplier", details={"field": "sku"}
        ) from exc

    if payload.target_rdc_id is not None:
        rdc = db.get(Warehouse, payload.target_rdc_id)
        if rdc is None or rdc.type != WarehouseType.REGIONAL_DC:
            db.rollback()
            raise AppError(422, "VALIDATION_ERROR", "target_rdc_id must be a REGIONAL_DC")
        db.add(
            WarehouseInventory(
                warehouse_id=rdc.id,
                product_id=product.id,
                available_qty=Decimal("0.000"),
                reserved_qty=Decimal("0.000"),
                incoming_qty=Decimal("0.000"),
                min_threshold=Decimal("10.000"),
                reorder_qty=Decimal("50.000"),
                status=InventoryStatus.OUT_OF_STOCK,
            )
        )

    db.commit()
    db.refresh(product)
    return serialize_supplier_product(product)


def update_supplier_product(
    db: Session,
    supplier_id: UUID,
    product_id: UUID,
    payload: SupplierProductUpdate,
) -> SupplierProductOut:
    product = db.get(Product, product_id)
    if product is None:
        raise AppError(404, "NOT_FOUND", "Product not found")
    if product.supplier_id != supplier_id:
        raise AppError(404, "NOT_FOUND", "Product not found")

    updates = payload.model_dump(exclude_unset=True)
    new_step = updates.get("qty_step", product.qty_step)
    new_min = updates.get("min_order_qty", product.min_order_qty)
    try:
        validate_product_step_rules(product.unit_type.value, new_step, new_min)
    except QuantityValidationError as exc:
        raise AppError(422, "INVALID_QUANTITY", exc.message) from exc

    if "category_id" in updates and updates["category_id"] is not None:
        if db.get(Category, updates["category_id"]) is None:
            raise AppError(404, "NOT_FOUND", "Category not found")

    for field, val in updates.items():
        setattr(product, field, val)
    if "name_fr" in updates and updates["name_fr"]:
        product.seasonal_produce_id = _auto_link_seasonal_produce(db, product.name_fr)

    db.commit()
    db.refresh(product)
    return serialize_supplier_product(product)


def deactivate_supplier_product(db: Session, supplier_id: UUID, product_id: UUID) -> None:
    product = db.get(Product, product_id)
    if product is None:
        raise AppError(404, "NOT_FOUND", "Product not found")
    if product.supplier_id != supplier_id:
        raise AppError(404, "NOT_FOUND", "Product not found")
    product.is_active = False
    db.commit()


def list_admin_products(
    db: Session,
    q: str | None,
    supplier_id: UUID | None,
    is_active: bool | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[AdminProductOut]:
    stmt = select(Product).options(
        selectinload(Product.supplier).selectinload(User.supplier_profile)
    )
    if supplier_id is not None:
        stmt = stmt.where(Product.supplier_id == supplier_id)
    if is_active is not None:
        stmt = stmt.where(Product.is_active.is_(is_active))
    if q:
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Product.name_fr).like(term),
                func.lower(Product.sku).like(term),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(Product.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()

    items: list[AdminProductOut] = []
    for p in rows:
        base = serialize_supplier_product(p).model_dump()
        sp = p.supplier.supplier_profile
        items.append(
            AdminProductOut(
                **base,
                supplier=SupplierBrief(
                    id=p.supplier_id,
                    farm_name_fr=sp.farm_name_fr if sp else p.supplier.full_name,
                    farm_name_ar=sp.farm_name_ar if sp else p.supplier.full_name,
                    wilaya_code=sp.wilaya_code if sp else 16,
                ),
            )
        )
    return PaginationEnvelope(items=items, page=page, page_size=page_size, total=total)


def update_admin_product(
    db: Session, product_id: UUID, payload: AdminProductUpdate
) -> AdminProductOut:
    product = db.scalar(
        select(Product)
        .options(selectinload(Product.supplier).selectinload(User.supplier_profile))
        .where(Product.id == product_id)
    )
    if product is None:
        raise AppError(404, "NOT_FOUND", "Product not found")
    updates = payload.model_dump(exclude_unset=True)
    new_unit = updates.get("unit_type", product.unit_type)
    new_step = updates.get("qty_step", product.qty_step)
    new_min = updates.get("min_order_qty", product.min_order_qty)
    try:
        validate_product_step_rules(new_unit.value, new_step, new_min)
    except QuantityValidationError as exc:
        raise AppError(422, "INVALID_QUANTITY", exc.message) from exc
    for field, val in updates.items():
        setattr(product, field, val)
    db.commit()
    db.refresh(product)
    base = serialize_supplier_product(product).model_dump()
    sp = product.supplier.supplier_profile
    return AdminProductOut(
        **base,
        supplier=SupplierBrief(
            id=product.supplier_id,
            farm_name_fr=sp.farm_name_fr if sp else product.supplier.full_name,
            farm_name_ar=sp.farm_name_ar if sp else product.supplier.full_name,
            wilaya_code=sp.wilaya_code if sp else 16,
        ),
    )
