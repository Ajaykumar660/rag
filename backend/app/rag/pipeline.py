import logging
from pathlib import Path
from google import genai
from google.genai import types

from app.config import get_settings
from app.rag.chunker import chunk_pages
from app.rag.embeddings import GeminiConfigError, GeminiEmbeddingService
from app.rag.extractor import extract_document_pages
from app.rag.vector_store import RetrievedChunk, get_vector_store


logger = logging.getLogger("documind.rag.pipeline")

NOT_FOUND_RESPONSE = "I could not find this information in your uploaded documents."

SYSTEM_INSTRUCTION = f"""You are DocuMind AI, a strictly grounded document assistant.
Rules:
1. Answer the user's question ONLY using the provided Context Excerpts below.
2. Never invent, extrapolate, or use outside knowledge that is not explicitly supported by the Context Excerpts.
3. Extract and present facts, names, titles, headings, lists, and details directly visible in the Context Excerpts — including for brief queries like "name", "summary", "skills", or "education".
4. Cite your sources inline using the exact format [filename, Page X] matching ONLY the Page value printed in the Context Block header (never use the block number as a page number).
5. ONLY if the Context Excerpts genuinely contain no relevant information to answer the question, respond with the exact sentence:
"{NOT_FOUND_RESPONSE}"
6. Format helpful answers clearly with Markdown."""


class NoDocumentContextError(RuntimeError):
    """Raised when no indexed document vectors exist in ChromaDB."""


class RAGPipeline:
    def __init__(self):
        self.embedder = GeminiEmbeddingService()
        self.vector_store = get_vector_store()

    @property
    def settings(self):
        return get_settings()

    def ingest_document(
        self,
        *,
        file_path: Path,
        file_ext: str,
        document_id: str,
        filename: str,
        upload_date: str,
    ) -> tuple[int, int]:
        pages = extract_document_pages(file_path, file_ext)
        extracted_chars = sum(len(p.text) for p in pages)
        logger.info(
            "INGEST | filename=%s | pages=%d | extracted_chars=%d",
            filename,
            len(pages),
            extracted_chars,
        )

        chunks = chunk_pages(
            pages,
            document_id=document_id,
            filename=filename,
            upload_date=upload_date,
            chunk_size=self.settings.chunk_size,
            chunk_overlap=self.settings.chunk_overlap,
        )
        if not chunks:
            raise ValueError("Document produced zero text chunks.")
        logger.info(
            "INGEST | filename=%s | generated_chunks=%d", filename, len(chunks)
        )

        embeddings = self.embedder.embed_documents([c.text for c in chunks])
        dim = len(embeddings[0]) if embeddings else 0
        logger.info(
            "INGEST | filename=%s | embedding_status=generated | vectors=%d | dim=%d",
            filename,
            len(embeddings),
            dim,
        )

        self.vector_store.add_chunks(chunks, embeddings)
        collection_count = self.vector_store.count()
        logger.info(
            "INGEST | filename=%s | chroma_collection_count=%d",
            filename,
            collection_count,
        )
        return len(pages), len(chunks)

    def answer_question(
        self,
        question: str,
        *,
        top_k: int | None = None,
        document_id: str | None = None,
    ) -> tuple[str, list[RetrievedChunk], bool]:
        collection_count = self.vector_store.count()
        logger.info(
            "QUERY | question=%r | chroma_collection_count=%d | document_id=%s",
            question,
            collection_count,
            document_id or "ALL",
        )
        if collection_count == 0:
            raise NoDocumentContextError(
                "No indexed document context exists. Please upload and index at least one document first."
            )

        k = top_k or self.settings.retrieval_top_k
        query_vector = self.embedder.embed_query(question)
        retrieved = self.vector_store.query(
            query_embedding=query_vector,
            top_k=k,
            document_id=document_id,
        )

        distances = [c.distance for c in retrieved]
        previews = [
            f"{c.filename}#p{c.page_number}(dist={c.distance},score={c.score}): {c.text[:90].replace(chr(10), ' ')!r}"
            for c in retrieved
        ]
        logger.info(
            "QUERY | retrieved_count=%d | similarity_distances=%s | previews=%s",
            len(retrieved),
            distances,
            previews,
        )

        if not retrieved:
            raise NoDocumentContextError(
                "No indexed chunks found for the selected document scope."
            )

        relevant = [
            chunk
            for chunk in retrieved
            if chunk.score >= self.settings.similarity_threshold
        ]
        if not relevant:
            return NOT_FOUND_RESPONSE, [], False

        context_blocks = []
        for idx, chunk in enumerate(relevant, start=1):
            context_blocks.append(
                f"--- Context Block {idx} (Filename: {chunk.filename} | Page: {chunk.page_number} | Relevance: {chunk.score:.2f}) ---\n"
                f"{chunk.text}"
            )
        context_text = "\n\n".join(context_blocks)

        if not self.settings.is_gemini_configured:
            raise GeminiConfigError(
                "Gemini API key is not configured. Set GEMINI_API_KEY in backend/.env."
            )

        client = genai.Client(api_key=self.settings.gemini_api_key.strip())
        prompt = (
            f"Context Excerpts:\n{context_text}\n\n"
            f"User Question: {question}\n\n"
            "Provide a grounded answer based strictly on the Context Excerpts above."
        )

        response = client.models.generate_content(
            model=self.settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_INSTRUCTION,
                temperature=0.2,
            ),
        )
        answer = (response.text or "").strip() or NOT_FOUND_RESPONSE

        found = NOT_FOUND_RESPONSE.lower() not in answer.lower()
        return answer, (relevant if found else []), found


_pipeline: RAGPipeline | None = None


def get_rag_pipeline() -> RAGPipeline:
    global _pipeline
    if _pipeline is None:
        _pipeline = RAGPipeline()
    return _pipeline
