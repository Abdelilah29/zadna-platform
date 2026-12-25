from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models.identity import Address, Wilaya
from app.schemas.common import to_iso_utc
from app.schemas.logistics import AddressCreate, AddressOut, AddressUpdate


def serialize_address(addr: Address) -> AddressOut:
    return AddressOut(
        id=addr.id,
        label=addr.label,
        wilaya_code=addr.wilaya_code,
        address=addr.address,
        phone=addr.phone,
        is_default=addr.is_default,
        created_at=to_iso_utc(addr.created_at) or "",
    )


def list_addresses(db: Session, customer_id: UUID) -> list[AddressOut]:
    rows = db.scalars(
        select(Address)
        .where(Address.customer_id == customer_id)
        .order_by(Address.is_default.desc(), Address.created_at.desc())
    ).all()
    return [serialize_address(a) for a in rows]


def create_address(db: Session, customer_id: UUID, payload: AddressCreate) -> AddressOut:
    if db.get(Wilaya, payload.wilaya_code) is None:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Invalid wilaya_code",
            details=[{"field": "wilaya_code", "message": "Unknown wilaya"}],
        )

    existing_count = len(
        db.scalars(select(Address.id).where(Address.customer_id == customer_id)).all()
    )
    make_default = payload.is_default or existing_count == 0
    if make_default:
        db.execute(
            update(Address)
            .where(Address.customer_id == customer_id, Address.is_default.is_(True))
            .values(is_default=False)
        )
        db.flush()

    addr = Address(
        customer_id=customer_id,
        label=payload.label.strip(),
        wilaya_code=payload.wilaya_code,
        address=payload.address.strip(),
        phone=payload.phone.strip(),
        is_default=make_default,
    )
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return serialize_address(addr)


def update_address(
    db: Session, customer_id: UUID, address_id: UUID, payload: AddressUpdate
) -> AddressOut:
    addr = db.scalar(
        select(Address).where(Address.id == address_id, Address.customer_id == customer_id)
    )
    if addr is None:
        raise AppError(404, "NOT_FOUND", "Address not found")

    updates = payload.model_dump(exclude_unset=True)
    if "wilaya_code" in updates and updates["wilaya_code"] is not None:
        if db.get(Wilaya, updates["wilaya_code"]) is None:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "Invalid wilaya_code",
                details=[{"field": "wilaya_code", "message": "Unknown wilaya"}],
            )

    if updates.get("is_default") is True:
        db.execute(
            update(Address)
            .where(
                Address.customer_id == customer_id,
                Address.id != address_id,
                Address.is_default.is_(True),
            )
            .values(is_default=False)
        )
        db.flush()

    for field, val in updates.items():
        if isinstance(val, str):
            val = val.strip()
        setattr(addr, field, val)

    db.commit()
    db.refresh(addr)
    return serialize_address(addr)


def delete_address(db: Session, customer_id: UUID, address_id: UUID) -> None:
    addr = db.scalar(
        select(Address).where(Address.id == address_id, Address.customer_id == customer_id)
    )
    if addr is None:
        raise AppError(404, "NOT_FOUND", "Address not found")
    was_default = addr.is_default
    db.delete(addr)
    db.flush()

    if was_default:
        replacement = db.scalar(
            select(Address)
            .where(Address.customer_id == customer_id)
            .order_by(Address.created_at.desc())
            .limit(1)
        )
        if replacement is not None:
            replacement.is_default = True
    db.commit()
