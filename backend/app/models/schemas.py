from pydantic import BaseModel, Field


class DocumentOut(BaseModel):
    id: str
    filename: str
    file_ext: str
    file_size: int
    page_count: int
    chunk_count: int
    status: str
    error_message: str | None = None
    upload_date: str


class DocumentUploadItem(BaseModel):
    filename: str
    status: str  # indexed | duplicate | failed
    message: str
    document: DocumentOut | None = None


class DocumentUploadResponse(BaseModel):
    results: list[DocumentUploadItem]
    uploaded_count: int
    duplicate_count: int
    failed_count: int


class DocumentListResponse(BaseModel):
    documents: list[DocumentOut]
    total: int


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    top_k: int | None = Field(default=None, ge=1, le=20)
    document_id: str | None = None


class SourceCitation(BaseModel):
    document_id: str
    filename: str
    page_number: int
    chunk_id: str
    score: float
    excerpt: str


class ChatResponse(BaseModel):
    id: str
    question: str
    answer: str
    sources: list[SourceCitation]
    found_in_documents: bool
    created_at: str


class ChatMessageOut(BaseModel):
    id: str
    role: str
    content: str
    sources: list[SourceCitation] = Field(default_factory=list)
    created_at: str


class ChatHistoryResponse(BaseModel):
    messages: list[ChatMessageOut]
    total: int


class ActivityItem(BaseModel):
    id: int
    action: str
    detail: str
    created_at: str


class StorageInfo(BaseModel):
    uploads_bytes: int
    chroma_bytes: int
    sqlite_bytes: int
    total_bytes: int
    max_file_size_mb: int


class DashboardStatsResponse(BaseModel):
    total_documents: int
    indexed_documents: int
    total_chunks: int
    total_questions: int
    vector_db_status: str
    vector_count: int
    recent_documents: list[DocumentOut]
    recent_activity: list[ActivityItem]
    storage: StorageInfo


class HealthResponse(BaseModel):
    status: str
    backend_connected: bool
    gemini_configured: bool
    gemini_model: str
    embedding_model: str
    chunk_size: int
    chunk_overlap: int
    retrieval_top_k: int
    vector_db_status: str
    vector_count: int
    sqlite_status: str
