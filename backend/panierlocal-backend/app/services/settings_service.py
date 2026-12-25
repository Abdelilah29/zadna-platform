from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.base import utcnow
from app.models.platform import SystemSetting
from app.schemas.logistics import SystemSettingsOut, SystemSettingsPatch


def get_runtime_settings(db: Session) -> SystemSettingsOut:
    env = get_settings()
    defaults = {
        "antigaspi_hours": env.ANTIGASPI_HOURS,
        "antigaspi_discount_pct": env.ANTIGASPI_DISCOUNT_PCT,
        "delivery_fee_dzd": env.DELIVERY_FEE_DZD,
    }
    rows = db.scalars(
        select(SystemSetting).where(SystemSetting.key.in_(list(defaults.keys())))
    ).all()
    values = dict(defaults)
    for row in rows:
        if isinstance(row.value, (int, float)):
            values[row.key] = int(row.value)
        elif isinstance(row.value, dict) and "value" in row.value:
            values[row.key] = int(row.value["value"])
    return SystemSettingsOut(**values)


def get_antigaspi_params(db: Session) -> tuple[int, Decimal]:
    cfg = get_runtime_settings(db)
    return cfg.antigaspi_hours, Decimal(str(cfg.antigaspi_discount_pct))


def get_delivery_fee(db: Session) -> Decimal:
    cfg = get_runtime_settings(db)
    return Decimal(str(cfg.delivery_fee_dzd))


def patch_runtime_settings(
    db: Session,
    payload: SystemSettingsPatch,
    actor_id: UUID,
) -> SystemSettingsOut:
    updates = payload.model_dump(exclude_none=True)
    now = utcnow()
    for key, val in updates.items():
        row = db.get(SystemSetting, key)
        if row is None:
            row = SystemSetting(
                key=key,
                value=val,
                updated_by=actor_id,
                updated_at=now,
            )
            db.add(row)
        else:
            row.value = val
            row.updated_by = actor_id
            row.updated_at = now
    db.commit()
    return get_runtime_settings(db)
