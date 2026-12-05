from datetime import date
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def bcrypt_length(value: str) -> str:
    if len(value.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 UTF-8 bytes")
    return value


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    phone: str = Field(default="", max_length=32)

    @field_validator("password")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        return bcrypt_length(value)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=72)

    @field_validator("password")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        return bcrypt_length(value)


class FirebaseExchangeIn(BaseModel):
    id_token: str = Field(min_length=20)
    name: str = Field(default="", max_length=120)
    phone: str = Field(default="", max_length=32)


class AppointmentIn(BaseModel):
    doctor_id: int
    appointment_date: date
    note: str = Field(default="", max_length=500)


class WalkInIn(AppointmentIn):
    patient_name: str = Field(min_length=2, max_length=120)
    patient_email: EmailStr | None = None
    phone: str = Field(default="", max_length=32)


class RescheduleIn(BaseModel):
    appointment_date: date
    doctor_id: int | None = None


class StaffIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=12, max_length=72)
    role: str
    department_id: int | None = None
    room: str = Field(default="—", max_length=32)
    slot_minutes: int = Field(default=15, ge=5, le=120)

    @field_validator("password")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        return bcrypt_length(value)


class UserOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str
    model_config = ConfigDict(from_attributes=True)
