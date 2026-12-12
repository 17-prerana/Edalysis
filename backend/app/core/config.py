from __future__ import annotations

import os
from pathlib import Path
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "Edalysis"
    APP_ENV: str = "development"
    DEBUG: bool = True
    MAX_UPLOAD_SIZE_MB: int = 50
    SESSION_TTL_MINUTES: int = 120
    STORAGE_DIR: str = str(Path(__file__).resolve().parents[2] / "tmp_storage")
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    SAMPLE_DATA_DIR: str = str(Path(__file__).resolve().parents[2] / "sample_data")
    GEMINI_API_KEY: Optional[str] = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


settings = Settings()
os.makedirs(settings.STORAGE_DIR, exist_ok=True)
