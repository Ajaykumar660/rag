from google import genai
from google.genai import types

from app.config import get_settings


class GeminiConfigError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing or invalid."""


class GeminiEmbeddingService:
    @property
    def settings(self):
        return get_settings()

    def _get_client(self) -> genai.Client:
        if not self.settings.is_gemini_configured:
            raise GeminiConfigError(
                "Gemini API key is not configured. Set GEMINI_API_KEY in backend/.env."
            )
        return genai.Client(api_key=self.settings.gemini_api_key.strip())

    def embed_documents(self, texts: list[str], batch_size: int = 50) -> list[list[float]]:
        if not texts:
            return []
        client = self._get_client()
        vectors: list[list[float]] = []
        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]
            response = client.models.embed_content(
                model=self.settings.gemini_embedding_model,
                contents=batch,
                config=types.EmbedContentConfig(task_type="RETRIEVAL_DOCUMENT"),
            )
            if not response.embeddings:
                raise RuntimeError("Gemini Embedding API returned no embeddings.")
            for emb in response.embeddings:
                vectors.append(list(emb.values))
        return vectors

    def embed_query(self, query: str) -> list[float]:
        client = self._get_client()
        response = client.models.embed_content(
            model=self.settings.gemini_embedding_model,
            contents=query,
            config=types.EmbedContentConfig(task_type="RETRIEVAL_QUERY"),
        )
        if not response.embeddings:
            raise RuntimeError("Gemini Embedding API returned no query embedding.")
        return list(response.embeddings[0].values)
