from fastapi import APIRouter, File, HTTPException, Query, UploadFile

from app.models.schemas import (
    DocumentListResponse,
    DocumentOut,
    DocumentUploadResponse,
)
from app.services.document_service import DocumentService


router = APIRouter(prefix="/api/documents", tags=["Documents"])


@router.post("/upload", response_model=DocumentUploadResponse)
async def upload_documents(files: list[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="No files provided.")
    service = DocumentService()
    return await service.upload_documents(files)


@router.get("", response_model=DocumentListResponse)
def list_documents(search: str | None = Query(default=None, max_length=200)):
    service = DocumentService()
    docs = service.list_documents(search=search)
    return DocumentListResponse(documents=docs, total=len(docs))


@router.delete("/{document_id}", response_model=DocumentOut)
def delete_document(document_id: str):
    service = DocumentService()
    deleted = service.delete_document(document_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found.")
    return deleted
