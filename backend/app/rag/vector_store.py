from dataclasses import dataclass
from pathlib import Path
import chromadb
from chromadb.config import Settings as ChromaSettings

from app.config import get_settings
from app.rag.chunker import TextChunk
from app.rag.hnsw_fallback import ensure_hnswlib_available


@dataclass
class RetrievedChunk:
    chunk_id: str
    document_id: str
    filename: str
    page_number: int
    upload_date: str
    text: str
    score: float
    distance: float


class ChromaVectorStore:
    COLLECTION_NAME = "documind_chunks"

    def __init__(self, persist_dir: Path):
        self.persist_dir = persist_dir
        self.persist_dir.mkdir(parents=True, exist_ok=True)
        ensure_hnswlib_available()
        self._client = chromadb.PersistentClient(
            path=str(self.persist_dir),
            settings=ChromaSettings(
                anonymized_telemetry=False,
                chroma_api_impl="chromadb.api.segment.SegmentAPI",
            ),
        )
        self._collection = self._client.get_or_create_collection(
            name=self.COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
            embedding_function=None,
        )

    def add_chunks(self, chunks: list[TextChunk], embeddings: list[list[float]]) -> None:
        if not chunks:
            return
        self._collection.upsert(
            ids=[c.chunk_id for c in chunks],
            embeddings=embeddings,
            documents=[c.text for c in chunks],
            metadatas=[
                {
                    "document_id": c.document_id,
                    "filename": c.filename,
                    "page_number": c.page_number,
                    "chunk_id": c.chunk_id,
                    "upload_date": c.upload_date,
                }
                for c in chunks
            ],
        )

    def query(
        self,
        query_embedding: list[float],
        top_k: int,
        document_id: str | None = None,
    ) -> list[RetrievedChunk]:
        total_vectors = self.count()
        if total_vectors == 0:
            return []

        n_results = min(top_k, total_vectors)
        kwargs: dict = {
            "query_embeddings": [query_embedding],
            "n_results": n_results,
            "include": ["documents", "metadatas", "distances"],
        }
        if document_id:
            kwargs["where"] = {"document_id": document_id}

        res = self._collection.query(**kwargs)
        ids = (res.get("ids") or [[]])[0]
        docs = (res.get("documents") or [[]])[0]
        metas = (res.get("metadatas") or [[]])[0]
        dists = (res.get("distances") or [[]])[0]

        results: list[RetrievedChunk] = []
        for cid, doc_text, meta, dist in zip(ids, docs, metas, dists):
            distance = round(float(dist), 4)
            similarity = max(0.0, round(1.0 - distance, 4))
            results.append(
                RetrievedChunk(
                    chunk_id=str(meta.get("chunk_id", cid)),
                    document_id=str(meta.get("document_id", "")),
                    filename=str(meta.get("filename", "Unknown")),
                    page_number=int(meta.get("page_number", 1)),
                    upload_date=str(meta.get("upload_date", "")),
                    text=doc_text or "",
                    score=similarity,
                    distance=distance,
                )
            )
        return results

    def delete_by_document_id(self, document_id: str) -> None:
        self._collection.delete(where={"document_id": document_id})

    def count(self) -> int:
        return self._collection.count()

    def health_check(self) -> str:
        try:
            _ = self._collection.count()
            return "connected"
        except Exception as exc:
            return f"error: {exc}"


_vector_store: ChromaVectorStore | None = None


def get_vector_store() -> ChromaVectorStore:
    global _vector_store
    if _vector_store is None:
        settings = get_settings()
        _vector_store = ChromaVectorStore(settings.chroma_path)
    return _vector_store
