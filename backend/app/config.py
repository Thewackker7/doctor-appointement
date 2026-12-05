from pydantic_settings import BaseSettings, SettingsConfigDict
from datetime import datetime
from zoneinfo import ZoneInfo


class Settings(BaseSettings):
    database_url: str = "sqlite:///./carequeue.db"
    jwt_secret: str = "development-only-change-this-secret"
    jwt_expire_minutes: int = 720
    frontend_origins: str = "http://localhost:5173"
    demo_mode: bool = False
    admin_email: str = ""
    admin_password: str = ""
    clinic_timezone: str = "Asia/Kolkata"
    firebase_project_id: str = ""
    firebase_service_account_json: str = ""
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def origins(self) -> list[str]:
        return [origin.strip() for origin in self.frontend_origins.split(",") if origin.strip()]


settings = Settings()


def clinic_today():
    return datetime.now(ZoneInfo(settings.clinic_timezone)).date()
