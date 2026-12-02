from dataclasses import dataclass
from app.rag.extractor import ExtractedPage


@dataclass
class TextChunk:
    chunk_id: str
    document_id: str
    filename: str
    page_number: int
    chunk_index: int
    upload_date: str
    text: str


def _split_text_with_overlap(text: str, chunk_size: int, chunk_overlap: int) -> list[str]:
    if len(text) <= chunk_size:
        return [text]

    overlap = min(chunk_overlap, max(0, chunk_size // 2))
    chunks: list[str] = []
    start = 0
    text_len = len(text)

    while start < text_len:
        end = min(start + chunk_size, text_len)
        if end < text_len:
            # Prefer breaking cleanly on paragraph, sentence, or whitespace boundary
            search_start = start + int(chunk_size * 0.55)
            split_pos = -1
            for sep in ("\n\n", "\n", ". ", "? ", "! ", " "):
                pos = text.rfind(sep, search_start, end)
                if pos != -1:
                    split_pos = pos + len(sep)
                    break
            if split_pos > start:
                end = split_pos

        segment = text[start:end].strip()
        if segment:
            chunks.append(segment)

        if end >= text_len:
            break
        next_start = max(start + 1, end - overlap)
        start = next_start

    return chunks


def chunk_pages(
    pages: list[ExtractedPage],
    *,
    document_id: str,
    filename: str,
    upload_date: str,
    chunk_size: int,
    chunk_overlap: int,
) -> list[TextChunk]:
    all_chunks: list[TextChunk] = []
    global_idx = 0

    for page in pages:
        segments = _split_text_with_overlap(page.text, chunk_size, chunk_overlap)
        for seg in segments:
            chunk_id = f"{document_id}_p{page.page_number}_c{global_idx}"
            all_chunks.append(
                TextChunk(
                    chunk_id=chunk_id,
                    document_id=document_id,
                    filename=filename,
                    page_number=page.page_number,
                    chunk_index=global_idx,
                    upload_date=upload_date,
                    text=seg,
                )
            )
            global_idx += 1

    return all_chunks
