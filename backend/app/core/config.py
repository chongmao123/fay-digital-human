"""应用配置：集中读取 .env，优先级 环境变量 > .env > 默认值。"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ 目录：相对路径都以它为基准
BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Fay Digital Human Backend"
    APP_ENV: str = "dev"
    DEBUG: bool = True
    API_PREFIX: str = "/api"

    # 教师数据库
    DATABASE_URL: str = (
        "mysql+asyncmy://root:password@127.0.0.1:3306/fay_digital_human?charset=utf8mb4"
    )
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_RECYCLE: int = 3600

    @property
    def data_dir(self) -> Path:
        return BASE_DIR / "app" / "data"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
