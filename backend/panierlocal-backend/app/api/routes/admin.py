from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.db import get_db
from app.core.errors import AppError
from app.models.enums import Region, UserRole, WarehouseType
from app.models.identity import User
from app.schemas.auth import (
    AdminUserCreate,
    AdminUserUpdate,
    SupplierVerifyRequest,
    UserOut,
)
from app.schemas.catalog import (
    AdminProductOut,
    AdminProductUpdate,
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    SeasonalImportReport,
    WarehouseCreate,
    WarehouseOut,
    WarehouseUpdate,
    WilayaOut,
    WilayaUpdate,
)
from app.schemas.common import PaginationEnvelope
from app.schemas.logistics import (
    AdminAnalyticsOut,
    ReplenishmentRunOut,
    SystemSettingsOut,
    SystemSettingsPatch,
    TransferOut,
    TransferOverrideRequest,
)
from app.schemas.orders import ForceCancelRequest, OrderOut
from app.services import (
    analytics_service,
    auth_service,
    catalog_service,
    order_service,
    replenishment_service,
    seasonal_import_service,
    settings_service,
    transfer_service,
)

router = APIRouter(prefix="/admin", tags=["Admin"])
ADMIN_DEP = Depends(require_roles(UserRole.ADMIN))


@router.get("/users", response_model=PaginationEnvelope[UserOut])
def list_users(
    role: UserRole | None = None,
    is_active: bool | None = None,
    q: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> PaginationEnvelope[UserOut]:
    return auth_service.list_admin_users(db, role, q, is_active, page, page_size)


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: AdminUserCreate,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> UserOut:
    return auth_service.create_admin_user(db, payload)


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: UUID,
    payload: AdminUserUpdate,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> UserOut:
    return auth_service.update_admin_user(db, user_id, payload)


@router.post("/suppliers/{supplier_id}/verify", response_model=UserOut)
def verify_supplier(
    supplier_id: UUID,
    payload: SupplierVerifyRequest,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> UserOut:
    return auth_service.verify_supplier(db, supplier_id, payload.is_verified)


@router.post("/seasonal-produce/import", response_model=SeasonalImportReport)
async def import_seasonal_produce(
    file: UploadFile = File(...),
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> SeasonalImportReport:
    raw = await file.read()
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise AppError(422, "VALIDATION_ERROR", "CSV file must be UTF-8 encoded") from exc
    return seasonal_import_service.import_seasonal_csv(
        db, text, source_name=file.filename or "upload.csv"
    )


@router.get("/products", response_model=PaginationEnvelope[AdminProductOut])
def list_products(
    q: str | None = None,
    supplier_id: UUID | None = None,
    is_active: bool | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> PaginationEnvelope[AdminProductOut]:
    return catalog_service.list_admin_products(db, q, supplier_id, is_active, page, page_size)


@router.patch("/products/{product_id}", response_model=AdminProductOut)
def update_product(
    product_id: UUID,
    payload: AdminProductUpdate,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> AdminProductOut:
    return catalog_service.update_admin_product(db, product_id, payload)


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> list[CategoryOut]:
    return catalog_service.list_categories(db)


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> CategoryOut:
    return catalog_service.create_category(db, payload)


@router.patch("/categories/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: UUID,
    payload: CategoryUpdate,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> CategoryOut:
    return catalog_service.update_category(db, category_id, payload)


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    category_id: UUID,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> None:
    catalog_service.delete_category(db, category_id)


@router.get("/wilayas", response_model=list[WilayaOut])
def list_wilayas(
    region: Region | None = None,
    served: bool | None = None,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> list[WilayaOut]:
    return catalog_service.list_wilayas(db, region=region, served=served)


@router.patch("/wilayas/{code}", response_model=WilayaOut)
def update_wilaya(
    code: int,
    payload: WilayaUpdate,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> WilayaOut:
    return catalog_service.update_wilaya(db, code, payload)


@router.get("/warehouses", response_model=list[WarehouseOut])
def list_warehouses(
    type: WarehouseType | None = None,
    region: Region | None = None,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> list[WarehouseOut]:
    return catalog_service.list_warehouses(db, wh_type=type, region=region)


@router.post("/warehouses", response_model=WarehouseOut, status_code=status.HTTP_201_CREATED)
def create_warehouse(
    payload: WarehouseCreate,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> WarehouseOut:
    return catalog_service.create_warehouse(db, payload)


@router.patch("/warehouses/{warehouse_id}", response_model=WarehouseOut)
def update_warehouse(
    warehouse_id: UUID,
    payload: WarehouseUpdate,
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> WarehouseOut:
    return catalog_service.update_warehouse(db, warehouse_id, payload)


@router.post("/replenishment/run", response_model=ReplenishmentRunOut)
def run_replenishment(
    admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> ReplenishmentRunOut:
    return replenishment_service.run_replenishment_check(db, admin.id)


@router.get("/settings", response_model=SystemSettingsOut)
def get_settings_endpoint(
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> SystemSettingsOut:
    return settings_service.get_runtime_settings(db)


@router.patch("/settings", response_model=SystemSettingsOut)
def update_settings_endpoint(
    payload: SystemSettingsPatch,
    admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> SystemSettingsOut:
    return settings_service.patch_runtime_settings(db, payload, admin.id)


@router.post("/orders/{order_id}/force-cancel", response_model=OrderOut)
def force_cancel_order(
    order_id: UUID,
    payload: ForceCancelRequest,
    admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> OrderOut:
    return order_service.force_cancel_order(db, order_id, admin, payload.reason)


@router.post(
    "/transfers/override",
    response_model=TransferOut,
    status_code=status.HTTP_201_CREATED,
)
def override_transfer(
    payload: TransferOverrideRequest,
    admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> TransferOut:
    return transfer_service.create_transfer(db, admin, payload)


@router.get("/analytics", response_model=AdminAnalyticsOut)
def get_analytics(
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    _admin: User = ADMIN_DEP,
    db: Session = Depends(get_db),
) -> AdminAnalyticsOut:
    return analytics_service.get_admin_analytics(db, date_from, date_to)
