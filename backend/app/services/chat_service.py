import uuid

from app.database.sqlite import get_db, utc_now_iso
from app.models.schemas import (
    ChatHistoryResponse,
    ChatMessageOut,
    ChatResponse,
    SourceCitation,
)
from app.rag.pipeline import get_rag_pipeline


class ChatService:
    def __init__(self):
        self.db = get_db()
        self.pipeline = get_rag_pipeline()

    def ask(
        self, question: str, *, top_k: int | None = None, document_id: str | None = None
    ) -> ChatResponse:
        clean_q = question.strip()
        answer, chunks, found = self.pipeline.answer_question(
            clean_q, top_k=top_k, document_id=document_id
        )

        # Deduplicate citations by (document_id, page_number), preserving highest relevance score
        seen: dict[tuple[str, int], SourceCitation] = {}
        for chunk in chunks:
            key = (chunk.document_id, chunk.page_number)
            excerpt = chunk.text[:220].strip() + ("..." if len(chunk.text) > 220 else "")
            candidate = SourceCitation(
                document_id=chunk.document_id,
                filename=chunk.filename,
                page_number=chunk.page_number,
                chunk_id=chunk.chunk_id,
                score=chunk.score,
                excerpt=excerpt,
            )
            if key not in seen or candidate.score > seen[key].score:
                seen[key] = candidate

        citations = sorted(seen.values(), key=lambda c: c.score, reverse=True)
        citations_dicts = [c.model_dump() for c in citations]

        user_ts = utc_now_iso()
        self.db.add_chat_message(
            msg_id=str(uuid.uuid4()),
            role="user",
            content=clean_q,
            sources=[],
            created_at=user_ts,
        )

        assistant_id = str(uuid.uuid4())
        assistant_ts = utc_now_iso()
        self.db.add_chat_message(
            msg_id=assistant_id,
            role="assistant",
            content=answer,
            sources=citations_dicts,
            created_at=assistant_ts,
        )

        preview = clean_q[:60] + ("..." if len(clean_q) > 60 else "")
        self.db.add_activity("chat", f"Asked: '{preview}'")

        return ChatResponse(
            id=assistant_id,
            question=clean_q,
            answer=answer,
            sources=citations,
            found_in_documents=found,
            created_at=assistant_ts,
        )

    def get_history(self) -> ChatHistoryResponse:
        rows = self.db.get_chat_history()
        messages = [
            ChatMessageOut(
                id=r["id"],
                role=r["role"],
                content=r["content"],
                sources=[SourceCitation(**s) for s in r.get("sources", [])],
                created_at=r["created_at"],
            )
            for r in rows
        ]
        return ChatHistoryResponse(messages=messages, total=len(messages))

    def clear_history(self) -> int:
        deleted = self.db.clear_chat_history()
        self.db.add_activity("chat", "Cleared conversation history")
        return deleted
