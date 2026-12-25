from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.enums import Region
from app.schemas.catalog import (
    AlternativesResponse,
    CategoryOut,
    ProductCatalogOut,
    WilayaOut,
)
from app.schemas.common import PaginationEnvelope
from app.services import catalog_service

router = APIRouter(tags=["Public Catalog"])


@router.get("/wilayas", response_model=list[WilayaOut])
def get_wilayas(
    region: Region | None = None,
    served: bool | None = None,
    db: Session = Depends(get_db),
) -> list[WilayaOut]:
    return catalog_service.list_wilayas(db, region=region, served=served)


@router.get("/categories", response_model=list[CategoryOut])
def get_categories(db: Session = Depends(get_db)) -> list[CategoryOut]:
    return catalog_service.list_categories(db)


@router.get("/catalog", response_model=PaginationEnvelope[ProductCatalogOut])
def get_catalog(
    wilaya_code: int = Query(..., alias="wilaya", ge=1, le=58),
    q: str | None = None,
    category: str | None = None,
    antigaspi_only: bool = Query(default=False, alias="antigaspi"),
    in_season_only: bool = Query(default=False, alias="in_season"),
    available_only: bool = False,
    supplier_id: UUID | None = None,
    sort: str = Query(default="newest", pattern="^(price_asc|price_desc|newest|name)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[ProductCatalogOut]:
    return catalog_service.list_catalog_products(
        db=db,
        wilaya_code=wilaya_code,
        q=q,
        category_slug=category,
        antigaspi_only=antigaspi_only,
        in_season_only=in_season_only,
        available_only=available_only,
        supplier_id=supplier_id,
        sort=sort,
        page=page,
        page_size=page_size,
    )


@router.get("/catalog/{product_id}", response_model=ProductCatalogOut)
def get_catalog_product_detail(
    product_id: UUID,
    wilaya_code: int = Query(..., alias="wilaya", ge=1, le=58),
    db: Session = Depends(get_db),
) -> ProductCatalogOut:
    return catalog_service.get_catalog_product_detail(db, product_id, wilaya_code)


@router.get("/catalog/{product_id}/alternatives", response_model=AlternativesResponse)
def get_catalog_product_alternatives(
    product_id: UUID,
    wilaya_code: int = Query(..., alias="wilaya", ge=1, le=58),
    limit: int = Query(default=4, ge=1, le=12),
    db: Session = Depends(get_db),
) -> AlternativesResponse:
    return catalog_service.get_product_alternatives(db, product_id, wilaya_code, limit)
