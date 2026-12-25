from typing import Literal
from uuid import UUID

from pydantic import EmailStr, Field, field_validator, model_validator

from app.models.enums import UserRole, WarehouseType
from app.schemas.common import BaseSchema


class SupplierProfileIn(BaseSchema):
    farm_name_fr: str = Field(..., min_length=1, max_length=150)
    farm_name_ar: str = Field(..., min_length=1, max_length=150)
    wilaya_code: int = Field(..., ge=1, le=58)
    address: str | None = None
    description_fr: str | None = None
    description_ar: str | None = None
    logo_url: str | None = None


class SupplierProfileOut(BaseSchema):
    farm_name_fr: str
    farm_name_ar: str
    wilaya_code: int
    address: str | None = None
    description_fr: str | None = None
    description_ar: str | None = None
    logo_url: str | None = None
    is_verified: bool


class AssignedWarehouseBrief(BaseSchema):
    id: UUID
    code: str
    name_fr: str
    type: WarehouseType


class UserOut(BaseSchema):
    id: UUID
    full_name: str
    email: str
    phone: str
    role: UserRole
    preferred_lang: str
    is_active: bool
    is_available: bool | None = None
    assigned_warehouse: AssignedWarehouseBrief | None = None
    supplier_profile: SupplierProfileOut | None = None
    created_at: str
    last_login_at: str | None = None


class RegisterRequest(BaseSchema):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(..., min_length=8, max_length=20)
    password: str = Field(..., min_length=8, max_length=128)
    role: Literal["CUSTOMER", "SUPPLIER"]
    preferred_lang: Literal["fr", "ar", "FR", "AR"] = "fr"
    supplier_profile: SupplierProfileIn | None = None

    @field_validator("preferred_lang")
    @classmethod
    def normalize_lang(cls, v: str) -> str:
        return v.lower()

    @model_validator(mode="after")
    def validate_supplier_profile(self) -> "RegisterRequest":
        if self.role == "SUPPLIER" and self.supplier_profile is None:
            raise ValueError("supplier_profile is required when role is SUPPLIER")
        return self


class LoginRequest(BaseSchema):
    email: EmailStr
    password: str = Field(..., min_length=1)


class AuthResponse(BaseSchema):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class AdminUserCreate(BaseSchema):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(..., min_length=8, max_length=20)
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole
    assigned_warehouse_id: UUID | None = None
    preferred_lang: Literal["fr", "ar", "FR", "AR"] = "fr"

    @field_validator("preferred_lang")
    @classmethod
    def normalize_lang(cls, v: str) -> str:
        return v.lower()

    @model_validator(mode="after")
    def validate_staff_warehouse(self) -> "AdminUserCreate":
        if (
            self.role
            in {
                UserRole.REGIONAL_MGR,
                UserRole.LOCAL_MGR,
                UserRole.DELIVERY_AGENT,
            }
            and self.assigned_warehouse_id is None
        ):
            raise ValueError(f"assigned_warehouse_id is required for role {self.role.value}")
        return self


class AdminUserUpdate(BaseSchema):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=8, max_length=20)
    is_active: bool | None = None
    assigned_warehouse_id: UUID | None = None
    role: UserRole | None = None
    preferred_lang: Literal["fr", "ar", "FR", "AR"] | None = None

    @field_validator("preferred_lang")
    @classmethod
    def normalize_lang(cls, v: str | None) -> str | None:
        return v.lower() if v is not None else None


class SupplierVerifyRequest(BaseSchema):
    is_verified: bool
