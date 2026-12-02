import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from app.config import get_settings


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class SQLiteDatabase:
    def __init__(self, db_path: Path):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

    @contextmanager
    def connection(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def init_db(self) -> None:
        with self.connection() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    filename TEXT NOT NULL,
                    file_ext TEXT NOT NULL,
                    file_size INTEGER NOT NULL,
                    file_hash TEXT UNIQUE NOT NULL,
                    storage_path TEXT NOT NULL,
                    page_count INTEGER NOT NULL DEFAULT 1,
                    chunk_count INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL,
                    error_message TEXT,
                    upload_date TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chat_messages (
                    id TEXT PRIMARY KEY,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    sources_json TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS activity_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    action TEXT NOT NULL,
                    detail TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )

    def health_check(self) -> str:
        try:
            with self.connection() as conn:
                conn.execute("SELECT 1").fetchone()
            return "connected"
        except Exception as exc:
            return f"error: {exc}"

    def get_document_by_hash(self, file_hash: str) -> dict | None:
        with self.connection() as conn:
            row = conn.execute(
                "SELECT * FROM documents WHERE file_hash = ?", (file_hash,)
            ).fetchone()
            return dict(row) if row else None

    def get_document_by_id(self, document_id: str) -> dict | None:
        with self.connection() as conn:
            row = conn.execute(
                "SELECT * FROM documents WHERE id = ?", (document_id,)
            ).fetchone()
            return dict(row) if row else None

    def create_document(
        self,
        *,
        doc_id: str,
        filename: str,
        file_ext: str,
        file_size: int,
        file_hash: str,
        storage_path: str,
        status: str = "processing",
        upload_date: str | None = None,
    ) -> dict:
        ts = upload_date or utc_now_iso()
        with self.connection() as conn:
            conn.execute(
                """
                INSERT INTO documents (
                    id, filename, file_ext, file_size, file_hash,
                    storage_path, page_count, chunk_count, status, error_message, upload_date
                ) VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, NULL, ?)
                """,
                (doc_id, filename, file_ext, file_size, file_hash, storage_path, status, ts),
            )
        return self.get_document_by_id(doc_id)

    def update_document_status(
        self,
        doc_id: str,
        *,
        status: str,
        page_count: int | None = None,
        chunk_count: int | None = None,
        error_message: str | None = None,
    ) -> dict | None:
        with self.connection() as conn:
            existing = conn.execute(
                "SELECT page_count, chunk_count FROM documents WHERE id = ?", (doc_id,)
            ).fetchone()
            if not existing:
                return None
            new_pages = page_count if page_count is not None else existing["page_count"]
            new_chunks = chunk_count if chunk_count is not None else existing["chunk_count"]
            conn.execute(
                """
                UPDATE documents
                SET status = ?, page_count = ?, chunk_count = ?, error_message = ?
                WHERE id = ?
                """,
                (status, new_pages, new_chunks, error_message, doc_id),
            )
        return self.get_document_by_id(doc_id)

    def list_documents(self, search: str | None = None, limit: int | None = None) -> list[dict]:
        query = "SELECT * FROM documents"
        params: list = []
        if search:
            query += " WHERE LOWER(filename) LIKE ?"
            params.append(f"%{search.strip().lower()}%")
        query += " ORDER BY upload_date DESC"
        if limit is not None:
            query += " LIMIT ?"
            params.append(limit)
        with self.connection() as conn:
            rows = conn.execute(query, tuple(params)).fetchall()
            return [dict(r) for r in rows]

    def delete_document(self, doc_id: str) -> dict | None:
        doc = self.get_document_by_id(doc_id)
        if not doc:
            return None
        with self.connection() as conn:
            conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
        return doc

    def add_chat_message(
        self,
        *,
        msg_id: str,
        role: str,
        content: str,
        sources: list[dict] | None = None,
        created_at: str | None = None,
    ) -> dict:
        ts = created_at or utc_now_iso()
        sources_json = json.dumps(sources or [])
        with self.connection() as conn:
            conn.execute(
                """
                INSERT INTO chat_messages (id, role, content, sources_json, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (msg_id, role, content, sources_json, ts),
            )
        return {
            "id": msg_id,
            "role": role,
            "content": content,
            "sources": sources or [],
            "created_at": ts,
        }

    def get_chat_history(self) -> list[dict]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT * FROM chat_messages ORDER BY created_at ASC, rowid ASC"
            ).fetchall()
        result = []
        for r in rows:
            item = dict(r)
            try:
                item["sources"] = json.loads(item.pop("sources_json", "[]"))
            except json.JSONDecodeError:
                item["sources"] = []
            result.append(item)
        return result

    def clear_chat_history(self) -> int:
        with self.connection() as conn:
            cur = conn.execute("DELETE FROM chat_messages")
            return cur.rowcount

    def count_user_questions(self) -> int:
        with self.connection() as conn:
            row = conn.execute(
                "SELECT COUNT(*) AS cnt FROM chat_messages WHERE role = 'user'"
            ).fetchone()
            return int(row["cnt"]) if row else 0

    def get_document_aggregates(self) -> tuple[int, int, int]:
        with self.connection() as conn:
            row = conn.execute(
                """
                SELECT
                    COUNT(*) AS total_docs,
                    SUM(CASE WHEN status = 'indexed' THEN 1 ELSE 0 END) AS indexed_docs,
                    COALESCE(SUM(CASE WHEN status = 'indexed' THEN chunk_count ELSE 0 END), 0) AS total_chunks
                FROM documents
                """
            ).fetchone()
            return (
                int(row["total_docs"] or 0),
                int(row["indexed_docs"] or 0),
                int(row["total_chunks"] or 0),
            )

    def add_activity(self, action: str, detail: str) -> None:
        with self.connection() as conn:
            conn.execute(
                "INSERT INTO activity_logs (action, detail, created_at) VALUES (?, ?, ?)",
                (action, detail, utc_now_iso()),
            )

    def list_recent_activities(self, limit: int = 8) -> list[dict]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT id, action, detail, created_at FROM activity_logs ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]


_db_instance: SQLiteDatabase | None = None


def get_db() -> SQLiteDatabase:
    global _db_instance
    if _db_instance is None:
        settings = get_settings()
        _db_instance = SQLiteDatabase(settings.sqlite_path)
    return _db_instance
