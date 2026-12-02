from app.config import get_settings
from app.database.sqlite import get_db
from app.models.schemas import (
    ActivityItem,
    DashboardStatsResponse,
    DocumentOut,
    HealthResponse,
    StorageInfo,
)
from app.rag.vector_store import get_vector_store
from app.utils.file_utils import get_directory_size_bytes


class StatsService:
    def __init__(self):
        self.settings = get_settings()
        self.db = get_db()
        self.vector_store = get_vector_store()

    def get_dashboard_stats(self) -> DashboardStatsResponse:
        total_docs, indexed_docs, total_chunks = self.db.get_document_aggregates()
        total_questions = self.db.count_user_questions()
        vector_status = self.vector_store.health_check()
        vector_count = self.vector_store.count() if vector_status == "connected" else 0
        recent_docs = [DocumentOut(**d) for d in self.db.list_documents(limit=5)]
        recent_activity = [
            ActivityItem(**a) for a in self.db.list_recent_activities(limit=8)
        ]

        uploads_bytes = get_directory_size_bytes(self.settings.upload_path)
        chroma_bytes = get_directory_size_bytes(self.settings.chroma_path)
        sqlite_bytes = get_directory_size_bytes(self.settings.sqlite_path)

        return DashboardStatsResponse(
            total_documents=total_docs,
            indexed_documents=indexed_docs,
            total_chunks=total_chunks,
            total_questions=total_questions,
            vector_db_status=vector_status,
            vector_count=vector_count,
            recent_documents=recent_docs,
            recent_activity=recent_activity,
            storage=StorageInfo(
                uploads_bytes=uploads_bytes,
                chroma_bytes=chroma_bytes,
                sqlite_bytes=sqlite_bytes,
                total_bytes=uploads_bytes + chroma_bytes + sqlite_bytes,
                max_file_size_mb=self.settings.max_file_size_mb,
            ),
        )

    def get_health(self) -> HealthResponse:
        sqlite_status = self.db.health_check()
        vector_status = self.vector_store.health_check()
        vector_count = self.vector_store.count() if vector_status == "connected" else 0
        overall = (
            "healthy"
            if sqlite_status == "connected" and vector_status == "connected"
            else "degraded"
        )
        return HealthResponse(
            status=overall,
            backend_connected=True,
            gemini_configured=self.settings.is_gemini_configured,
            gemini_model=self.settings.gemini_model,
            embedding_model=self.settings.gemini_embedding_model,
            chunk_size=self.settings.chunk_size,
            chunk_overlap=self.settings.chunk_overlap,
            retrieval_top_k=self.settings.retrieval_top_k,
            vector_db_status=vector_status,
            vector_count=vector_count,
            sqlite_status=sqlite_status,
        )
