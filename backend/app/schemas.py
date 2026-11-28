from pydantic import BaseModel, EmailStr, Field, ConfigDict


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    role: str = "Property Owner"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    full_name: str
    role: str
    is_active: bool


class PropertyIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    address: str = Field(min_length=3, max_length=300)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    postal_code: str = Field(min_length=2, max_length=20)
    property_type: str = Field(min_length=2, max_length=100)
    building_area: float = Field(gt=0)
    land_area: float | None = Field(default=None, gt=0)
    year_built: int | None = Field(default=None, ge=1800, le=2100)
    current_assessed_value: float = Field(gt=0)
    current_annual_tax: float | None = Field(default=None, ge=0)
    assessment_year: int = Field(ge=1900, le=2100)
    parcel_id: str | None = Field(default=None, max_length=100)
    currency: str = Field(default="USD", min_length=3, max_length=3)
    area_unit: str = "sq ft"


class PropertyPatch(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    address: str | None = Field(default=None, min_length=3, max_length=300)
    city: str | None = Field(default=None, min_length=2, max_length=100)
    state: str | None = Field(default=None, min_length=2, max_length=100)
    postal_code: str | None = Field(default=None, min_length=2, max_length=20)
    property_type: str | None = Field(default=None, min_length=2, max_length=100)
    building_area: float | None = Field(default=None, gt=0)
    land_area: float | None = Field(default=None, gt=0)
    year_built: int | None = Field(default=None, ge=1800, le=2100)
    current_assessed_value: float | None = Field(default=None, gt=0)
    current_annual_tax: float | None = Field(default=None, ge=0)
    assessment_year: int | None = Field(default=None, ge=1900, le=2100)
    parcel_id: str | None = Field(default=None, max_length=100)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    area_unit: str | None = None
