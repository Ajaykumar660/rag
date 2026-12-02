from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_ROOT / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_embedding_model: str = "gemini-embedding-001"

    chunk_size: int = 900
    chunk_overlap: int = 180
    retrieval_top_k: int = 5
    similarity_threshold: float = 0.25

    max_file_size_mb: int = 25
    upload_dir: str = "uploads"
    chroma_db_dir: str = "chroma_db"
    sqlite_db_path: str = "documind.db"

    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "capacitor://localhost,http://localhost,https://localhost"
    )

    host: str = "0.0.0.0"
    port: int = 8000

    @property
    def upload_path(self) -> Path:
        p = Path(self.upload_dir)
        return p if p.is_absolute() else BACKEND_ROOT / p

    @property
    def chroma_path(self) -> Path:
        p = Path(self.chroma_db_dir)
        return p if p.is_absolute() else BACKEND_ROOT / p

    @property
    def sqlite_path(self) -> Path:
        p = Path(self.sqlite_db_path)
        return p if p.is_absolute() else BACKEND_ROOT / p

    @property
    def max_file_size_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return origins or ["*"]

    @property
    def is_gemini_configured(self) -> bool:
        key = (self.gemini_api_key or "").strip()
        return bool(key) and key != "your_gemini_api_key_here"


_cached_mtime: float | None = None
_cached_settings: Settings | None = None


def get_settings() -> Settings:
    global _cached_mtime, _cached_settings
    mtime = ENV_FILE.stat().st_mtime if ENV_FILE.exists() else None
    if _cached_settings is None or mtime != _cached_mtime:
        _cached_mtime = mtime
        _cached_settings = Settings()
    return _cached_settings


get_settings.cache_clear = lambda: globals().update(
    _cached_mtime=None, _cached_settings=None
)
