import uuid
from pathlib import Path
from fastapi import UploadFile

from app.config import get_settings
from app.database.sqlite import get_db, utc_now_iso
from app.models.schemas import DocumentOut, DocumentUploadItem, DocumentUploadResponse
from app.rag.pipeline import get_rag_pipeline
from app.rag.vector_store import get_vector_store
from app.utils.file_utils import read_validated_upload


class DocumentService:
    def __init__(self):
        self.settings = get_settings()
        self.db = get_db()
        self.vector_store = get_vector_store()
        self.pipeline = get_rag_pipeline()
        self.settings.upload_path.mkdir(parents=True, exist_ok=True)

    async def upload_documents(self, files: list[UploadFile]) -> DocumentUploadResponse:
        results: list[DocumentUploadItem] = []
        uploaded_count = 0
        duplicate_count = 0
        failed_count = 0

        for upload in files:
            raw_name = upload.filename or "document"
            try:
                safe_name, ext, data, file_hash = await read_validated_upload(
                    upload, self.settings.max_file_size_bytes
                )
            except ValueError as exc:
                failed_count += 1
                results.append(
                    DocumentUploadItem(
                        filename=raw_name,
                        status="failed",
                        message=str(exc),
                    )
                )
                continue

            existing = self.db.get_document_by_hash(file_hash)
            if existing:
                if existing["status"] == "indexed":
                    duplicate_count += 1
                    results.append(
                        DocumentUploadItem(
                            filename=safe_name,
                            status="duplicate",
                            message=f"Already indexed as '{existing['filename']}'. Skipped reprocessing.",
                            document=DocumentOut(**existing),
                        )
                    )
                    continue
                # Clean up prior failed attempt so user can retry
                self._remove_physical_file(existing.get("storage_path"))
                self.vector_store.delete_by_document_id(existing["id"])
                self.db.delete_document(existing["id"])

            doc_id = str(uuid.uuid4())
            upload_date = utc_now_iso()
            stored_filename = f"{doc_id}_{safe_name}"
            file_path = self.settings.upload_path / stored_filename
            file_path.write_bytes(data)

            self.db.create_document(
                doc_id=doc_id,
                filename=safe_name,
                file_ext=ext.lstrip(".").upper(),
                file_size=len(data),
                file_hash=file_hash,
                storage_path=str(file_path),
                status="processing",
                upload_date=upload_date,
            )

            try:
                page_count, chunk_count = self.pipeline.ingest_document(
                    file_path=file_path,
                    file_ext=ext,
                    document_id=doc_id,
                    filename=safe_name,
                    upload_date=upload_date,
                )
                updated = self.db.update_document_status(
                    doc_id,
                    status="indexed",
                    page_count=page_count,
                    chunk_count=chunk_count,
                    error_message=None,
                )
                self.db.add_activity(
                    "upload",
                    f"Indexed '{safe_name}' ({page_count} pages, {chunk_count} chunks)",
                )
                uploaded_count += 1
                results.append(
                    DocumentUploadItem(
                        filename=safe_name,
                        status="indexed",
                        message=f"Indexed {chunk_count} chunks across {page_count} page(s).",
                        document=DocumentOut(**updated),
                    )
                )
            except Exception as exc:
                self.vector_store.delete_by_document_id(doc_id)
                updated = self.db.update_document_status(
                    doc_id,
                    status="failed",
                    error_message=str(exc),
                )
                self.db.add_activity("error", f"Failed to index '{safe_name}': {exc}")
                failed_count += 1
                results.append(
                    DocumentUploadItem(
                        filename=safe_name,
                        status="failed",
                        message=str(exc),
                        document=DocumentOut(**updated) if updated else None,
                    )
                )

        return DocumentUploadResponse(
            results=results,
            uploaded_count=uploaded_count,
            duplicate_count=duplicate_count,
            failed_count=failed_count,
        )

    def list_documents(self, search: str | None = None) -> list[DocumentOut]:
        rows = self.db.list_documents(search=search)
        return [DocumentOut(**r) for r in rows]

    def delete_document(self, document_id: str) -> DocumentOut | None:
        doc = self.db.get_document_by_id(document_id)
        if not doc:
            return None
        self.vector_store.delete_by_document_id(document_id)
        self._remove_physical_file(doc.get("storage_path"))
        self.db.delete_document(document_id)
        self.db.add_activity("delete", f"Deleted '{doc['filename']}' and its vectors")
        return DocumentOut(**doc)

    @staticmethod
    def _remove_physical_file(path_str: str | None) -> None:
        if not path_str:
            return
        try:
            p = Path(path_str)
            if p.exists() and p.is_file():
                p.unlink()
        except OSError:
            pass
