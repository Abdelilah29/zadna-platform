from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.core.rate_limit import login_rate_limiter
from app.core.security import create_access_token, hash_password, verify_password
from app.models.base import utcnow
from app.models.enums import UserRole
from app.models.identity import SupplierProfile, User, Warehouse, Wilaya
from app.schemas.auth import (
    AdminUserCreate,
    AdminUserUpdate,
    AssignedWarehouseBrief,
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    SupplierProfileOut,
    UserOut,
)
from app.schemas.common import PaginationEnvelope, to_iso_utc


def serialize_user(user: User) -> UserOut:
    assigned_wh = None
    if user.assigned_warehouse is not None:
        assigned_wh = AssignedWarehouseBrief(
            id=user.assigned_warehouse.id,
            code=user.assigned_warehouse.code,
            name_fr=user.assigned_warehouse.name_fr,
            type=user.assigned_warehouse.type,
        )
    sp = None
    if user.supplier_profile is not None:
        sp = SupplierProfileOut(
            farm_name_fr=user.supplier_profile.farm_name_fr,
            farm_name_ar=user.supplier_profile.farm_name_ar,
            wilaya_code=user.supplier_profile.wilaya_code,
            address=user.supplier_profile.address,
            description_fr=user.supplier_profile.description_fr,
            description_ar=user.supplier_profile.description_ar,
            logo_url=user.supplier_profile.logo_url,
            is_verified=user.supplier_profile.is_verified,
        )
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        role=user.role,
        preferred_lang=user.preferred_lang,
        is_active=user.is_active,
        is_available=user.is_available if user.role == UserRole.DELIVERY_AGENT else None,
        assigned_warehouse=assigned_wh,
        supplier_profile=sp,
        created_at=to_iso_utc(user.created_at) or "",
        last_login_at=to_iso_utc(user.last_login_at),
    )


def _load_user_full(db: Session, user_id: UUID) -> User:
    user = db.scalar(
        select(User)
        .options(
            selectinload(User.assigned_warehouse),
            selectinload(User.supplier_profile),
        )
        .where(User.id == user_id)
    )
    if user is None:
        raise AppError(404, "NOT_FOUND", "User not found")
    return user


def _check_unique_email_phone(
    db: Session, email: str, phone: str, exclude_id: UUID | None = None
) -> None:
    stmt_email = select(User.id).where(func.lower(User.email) == email.strip().lower())
    if exclude_id:
        stmt_email = stmt_email.where(User.id != exclude_id)
    if db.scalar(stmt_email) is not None:
        raise AppError(409, "DUPLICATE", "Email already in use", details={"field": "email"})

    stmt_phone = select(User.id).where(User.phone == phone.strip())
    if exclude_id:
        stmt_phone = stmt_phone.where(User.id != exclude_id)
    if db.scalar(stmt_phone) is not None:
        raise AppError(409, "DUPLICATE", "Phone already in use", details={"field": "phone"})


def register_user(db: Session, payload: RegisterRequest) -> AuthResponse:
    email_norm = payload.email.strip().lower()
    phone_norm = payload.phone.strip()
    _check_unique_email_phone(db, email_norm, phone_norm)

    role = UserRole(payload.role)
    if role == UserRole.SUPPLIER:
        assert payload.supplier_profile is not None
        if db.get(Wilaya, payload.supplier_profile.wilaya_code) is None:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "Invalid wilaya_code",
                details=[{"field": "supplier_profile.wilaya_code", "message": "Unknown wilaya"}],
            )

    user = User(
        full_name=payload.full_name.strip(),
        email=email_norm,
        phone=phone_norm,
        password_hash=hash_password(payload.password),
        role=role,
        preferred_lang=payload.preferred_lang.lower(),
        is_active=True,
        is_available=True,
    )
    db.add(user)
    db.flush()

    if role == UserRole.SUPPLIER and payload.supplier_profile is not None:
        sp = payload.supplier_profile
        db.add(
            SupplierProfile(
                user_id=user.id,
                farm_name_fr=sp.farm_name_fr.strip(),
                farm_name_ar=sp.farm_name_ar.strip(),
                wilaya_code=sp.wilaya_code,
                address=sp.address,
                description_fr=sp.description_fr,
                description_ar=sp.description_ar,
                logo_url=sp.logo_url,
                is_verified=False,
            )
        )

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            409, "DUPLICATE", "Email or phone already in use", details={"field": "email"}
        ) from exc

    loaded = _load_user_full(db, user.id)
    token, expires_in = create_access_token(loaded.id, loaded.role.value)
    return AuthResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        user=serialize_user(loaded),
    )


def login_user(db: Session, payload: LoginRequest, client_ip: str) -> AuthResponse:
    email_norm = payload.email.strip().lower()
    login_rate_limiter.check_and_record(client_ip, email_norm)

    user = db.scalar(
        select(User)
        .options(
            selectinload(User.assigned_warehouse),
            selectinload(User.supplier_profile),
        )
        .where(func.lower(User.email) == email_norm)
    )
    if (
        user is None
        or not user.is_active
        or not verify_password(payload.password, user.password_hash)
    ):
        raise AppError(401, "INVALID_CREDENTIALS", "Invalid email or password")

    user.last_login_at = utcnow()
    db.commit()
    db.refresh(user)
    token, expires_in = create_access_token(user.id, user.role.value)
    return AuthResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        user=serialize_user(user),
    )


def list_admin_users(
    db: Session,
    role: UserRole | None,
    q: str | None,
    is_active: bool | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[UserOut]:
    stmt = select(User).options(
        selectinload(User.assigned_warehouse),
        selectinload(User.supplier_profile),
    )
    if role is not None:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
    if q:
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(User.full_name).like(term),
                func.lower(User.email).like(term),
                func.lower(User.phone).like(term),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return PaginationEnvelope(
        items=[serialize_user(u) for u in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def create_admin_user(db: Session, payload: AdminUserCreate) -> UserOut:
    email_norm = payload.email.strip().lower()
    phone_norm = payload.phone.strip()
    _check_unique_email_phone(db, email_norm, phone_norm)

    if payload.assigned_warehouse_id is not None:
        if db.get(Warehouse, payload.assigned_warehouse_id) is None:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "Assigned warehouse not found",
                details=[{"field": "assigned_warehouse_id", "message": "Unknown warehouse"}],
            )

    user = User(
        full_name=payload.full_name.strip(),
        email=email_norm,
        phone=phone_norm,
        password_hash=hash_password(payload.password),
        role=payload.role,
        assigned_warehouse_id=payload.assigned_warehouse_id,
        preferred_lang=payload.preferred_lang.lower(),
        is_active=True,
        is_available=True,
    )
    db.add(user)
    db.commit()
    return serialize_user(_load_user_full(db, user.id))


def update_admin_user(db: Session, user_id: UUID, payload: AdminUserUpdate) -> UserOut:
    user = _load_user_full(db, user_id)
    updates = payload.model_dump(exclude_unset=True)
    if "phone" in updates and updates["phone"] is not None:
        _check_unique_email_phone(db, user.email, updates["phone"], exclude_id=user.id)
    if "assigned_warehouse_id" in updates and updates["assigned_warehouse_id"] is not None:
        if db.get(Warehouse, updates["assigned_warehouse_id"]) is None:
            raise AppError(404, "NOT_FOUND", "Warehouse not found")
    for field, val in updates.items():
        setattr(user, field, val)
    db.commit()
    return serialize_user(_load_user_full(db, user.id))


def verify_supplier(db: Session, supplier_id: UUID, is_verified: bool) -> UserOut:
    user = _load_user_full(db, supplier_id)
    if user.role != UserRole.SUPPLIER or user.supplier_profile is None:
        raise AppError(404, "NOT_FOUND", "Supplier not found")
    user.supplier_profile.is_verified = is_verified
    db.commit()
    return serialize_user(_load_user_full(db, user.id))
