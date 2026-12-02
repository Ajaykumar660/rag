import logging
import re
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass
from pathlib import Path

import pymupdf

from app.config import get_settings


logger = logging.getLogger("documind.rag.extractor")


@dataclass
class ExtractedPage:
    page_number: int
    text: str


def _normalize_text(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _is_garbled_text(text: str) -> bool:
    """Detect corrupted PDF font ToUnicode CMap text (high ratio of control/C1 bytes)."""
    if not text:
        return True
    bad = 0
    for ch in text:
        code = ord(ch)
        if (code < 32 and ch not in "\n\r\t") or (0x7F <= code <= 0x9F) or code == 0xFFFD:
            bad += 1
    ratio = bad / max(1, len(text))
    return ratio > 0.05


def _ocr_pdf_page_with_gemini(page) -> str:
    settings = get_settings()
    if not settings.is_gemini_configured:
        return ""
    from google import genai
    from google.genai import types

    pix = page.get_pixmap(dpi=150)
    png_bytes = pix.tobytes("png")
    client = genai.Client(api_key=settings.gemini_api_key.strip())
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=[
            types.Part.from_bytes(data=png_bytes, mime_type="image/png"),
            "Transcribe all readable text from this document page verbatim. Return plain text only.",
        ],
        config=types.GenerateContentConfig(temperature=0.0),
    )
    return _normalize_text(response.text or "")


def _extract_pdf(file_path: Path) -> list[ExtractedPage]:
    pages: list[ExtractedPage] = []
    needs_ocr = False
    with pymupdf.open(str(file_path)) as doc:
        for idx, page in enumerate(doc, start=1):
            raw_text = _normalize_text(page.get_text("text") or "")
            garbled = bool(raw_text) and _is_garbled_text(raw_text)
            if not raw_text or garbled:
                if garbled:
                    logger.warning(
                        "PDF '%s' page %d has corrupted font encoding; falling back to Gemini OCR.",
                        file_path.name,
                        idx,
                    )
                if garbled or page.get_images() or page.get_drawings():
                    needs_ocr = True
                    ocr_text = _ocr_pdf_page_with_gemini(page)
                    cleaned = ocr_text if ocr_text else ""
                else:
                    cleaned = ""
            else:
                cleaned = raw_text

            if cleaned:
                pages.append(ExtractedPage(page_number=idx, text=cleaned))

    if not pages and needs_ocr and not get_settings().is_gemini_configured:
        raise ValueError(
            "PDF has no selectable text or has corrupted font encoding. "
            "Set GEMINI_API_KEY in backend/.env to enable OCR & indexing."
        )
    return pages


def _has_page_break(paragraph) -> bool:
    if paragraph.paragraph_format.page_break_before:
        return True
    for run in paragraph.runs:
        for br in run._element.findall(
            ".//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}br"
        ):
            if (
                br.get(
                    "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}type"
                )
                == "page"
            ):
                return True
    return False


def _extract_docx_stdlib_fallback(file_path: Path) -> list[ExtractedPage]:
    """Pure-Python DOCX XML parser fallback when lxml native DLLs are unavailable."""
    w_ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    with zipfile.ZipFile(file_path) as zf:
        if "word/document.xml" not in zf.namelist():
            return []
        root = ET.fromstring(zf.read("word/document.xml"))

    pages: list[ExtractedPage] = []
    current_lines: list[str] = []
    page_num = 1

    for para in root.iter(f"{w_ns}p"):
        has_break = any(
            br.get(f"{w_ns}type") == "page" for br in para.iter(f"{w_ns}br")
        )
        if has_break and current_lines:
            joined = _normalize_text("\n".join(current_lines))
            if joined:
                pages.append(ExtractedPage(page_number=page_num, text=joined))
                page_num += 1
            current_lines = []

        texts = [t.text for t in para.iter(f"{w_ns}t") if t.text]
        line = "".join(texts).strip()
        if line:
            current_lines.append(line)

    if current_lines:
        joined = _normalize_text("\n".join(current_lines))
        if joined:
            pages.append(ExtractedPage(page_number=page_num, text=joined))
    return pages


def _extract_docx(file_path: Path) -> list[ExtractedPage]:
    try:
        from docx import Document as DocxDocument
    except ImportError:
        return _extract_docx_stdlib_fallback(file_path)

    doc = DocxDocument(str(file_path))
    pages: list[ExtractedPage] = []
    current_lines: list[str] = []
    page_num = 1

    for para in doc.paragraphs:
        if _has_page_break(para) and current_lines:
            joined = _normalize_text("\n".join(current_lines))
            if joined:
                pages.append(ExtractedPage(page_number=page_num, text=joined))
                page_num += 1
            current_lines = []
        txt = para.text.strip()
        if txt:
            current_lines.append(txt)

    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                current_lines.append(" | ".join(cells))

    if current_lines:
        joined = _normalize_text("\n".join(current_lines))
        if joined:
            pages.append(ExtractedPage(page_number=page_num, text=joined))

    return pages


def _extract_txt(file_path: Path) -> list[ExtractedPage]:
    try:
        raw = file_path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        raw = file_path.read_text(encoding="latin-1", errors="replace")
    cleaned = _normalize_text(raw)
    return [ExtractedPage(page_number=1, text=cleaned)] if cleaned else []


def extract_document_pages(file_path: Path, file_ext: str) -> list[ExtractedPage]:
    ext = file_ext.lower()
    if ext == ".pdf":
        pages = _extract_pdf(file_path)
    elif ext == ".docx":
        pages = _extract_docx(file_path)
    elif ext == ".txt":
        pages = _extract_txt(file_path)
    else:
        raise ValueError(f"Unsupported file format: {file_ext}")

    total_chars = sum(len(p.text) for p in pages)
    if not pages or total_chars == 0:
        raise ValueError("No readable text content found in the document.")
    return pages
