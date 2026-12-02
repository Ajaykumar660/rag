import hashlib
import os
import re
from pathlib import Path
from fastapi import UploadFile


ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}


def sanitize_filename(filename: str) -> str:
    base = Path(filename or "document").name
    cleaned = re.sub(r"[^A-Za-z0-9._\-\s]", "_", base).strip()
    return cleaned or "document"


def get_file_extension(filename: str) -> str:
    return Path(filename or "").suffix.lower()


def is_allowed_file(filename: str) -> bool:
    return get_file_extension(filename) in ALLOWED_EXTENSIONS


def compute_sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


async def read_validated_upload(
    upload: UploadFile, max_size_bytes: int
) -> tuple[str, str, bytes, str]:
    raw_name = upload.filename or "document"
    safe_name = sanitize_filename(raw_name)
    ext = get_file_extension(safe_name)

    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext or 'unknown'}'. Allowed: PDF, DOCX, TXT."
        )

    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_size_bytes:
            raise ValueError(
                f"File '{safe_name}' exceeds maximum allowed size of "
                f"{max_size_bytes // (1024 * 1024)} MB."
            )
        chunks.append(chunk)

    data = b"".join(chunks)
    if not data:
        raise ValueError(f"File '{safe_name}' is empty.")

    file_hash = compute_sha256_bytes(data)
    return safe_name, ext, data, file_hash


def get_directory_size_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    if path.is_file():
        return path.stat().st_size
    total = 0
    for root, _, files in os.walk(path):
        for fname in files:
            if fname == ".gitkeep":
                continue
            fpath = Path(root) / fname
            try:
                total += fpath.stat().st_size
            except OSError:
                pass
    return total
