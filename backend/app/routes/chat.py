from fastapi import APIRouter, HTTPException

from app.models.schemas import ChatHistoryResponse, ChatRequest, ChatResponse
from app.rag.embeddings import GeminiConfigError
from app.rag.pipeline import NoDocumentContextError
from app.services.chat_service import ChatService


router = APIRouter(prefix="/api/chat", tags=["Chat"])


@router.post("", response_model=ChatResponse)
def ask_question(payload: ChatRequest):
    if not payload.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    service = ChatService()
    try:
        return service.ask(
            payload.question,
            top_k=payload.top_k,
            document_id=payload.document_id,
        )
    except NoDocumentContextError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except GeminiConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to generate answer: {exc}"
        ) from exc


@router.get("/history", response_model=ChatHistoryResponse)
def get_chat_history():
    service = ChatService()
    return service.get_history()


@router.delete("/history")
def clear_chat_history():
    service = ChatService()
    deleted_count = service.clear_history()
    return {"cleared": True, "deleted_count": deleted_count}
