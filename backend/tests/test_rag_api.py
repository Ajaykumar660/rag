import io
import os
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from types import SimpleNamespace
from unittest.mock import patch
from xml.sax.saxutils import escape

import pymupdf
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app


def _make_pdf_bytes(pages: list[str]) -> bytes:
    doc = pymupdf.open()
    for text in pages:
        page = doc.new_page()
        page.insert_text((72, 72), text)
    return doc.tobytes()


def _make_docx_bytes(paragraphs: list[str]) -> bytes:
    try:
        from docx import Document as DocxDocument

        doc = DocxDocument()
        for p in paragraphs:
            doc.add_paragraph(p)
        buf = io.BytesIO()
        doc.save(buf)
        return buf.getvalue()
    except ImportError:
        body_xml = "".join(
            f"<w:p><w:r><w:t>{escape(p)}</w:t></w:r></w:p>" for p in paragraphs
        )
        doc_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            f"<w:body>{body_xml}</w:body></w:document>"
        )
        rels_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            "</Relationships>"
        )
        content_types = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/word/document.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            "</Types>"
        )
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("[Content_Types].xml", content_types)
            zf.writestr("_rels/.rels", rels_xml)
            zf.writestr("word/document.xml", doc_xml)
        return buf.getvalue()


def _fake_embed(text: str) -> list[float]:
    t = text.lower()
    return [
        float(t.count("quantum") + t.count("computing") + 1),
        float(t.count("chroma") + t.count("vector") + 1),
        float(t.count("gemini") + t.count("ai") + 1),
        float(len(t) % 17 + 1),
    ]


class TestDocuMindRAGPipeline(unittest.TestCase):
    def test_full_rag_lifecycle(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp_dir:
            tmp_path = Path(tmp_dir)
            env_overrides = {
                "GEMINI_API_KEY": "test-key-for-integration",
                "UPLOAD_DIR": str(tmp_path / "uploads"),
                "CHROMA_DB_DIR": str(tmp_path / "chroma_db"),
                "SQLITE_DB_PATH": str(tmp_path / "test.db"),
                "SIMILARITY_THRESHOLD": "0.1",
            }
            with patch.dict(os.environ, env_overrides, clear=False):
                get_settings.cache_clear()

                import app.database.sqlite as sqlite_mod
                import app.rag.vector_store as vs_mod
                import app.rag.pipeline as pipe_mod

                sqlite_mod._db_instance = None
                vs_mod._vector_store = None
                pipe_mod._pipeline = None

                class FakeModels:
                    def embed_content(self, model, contents, config=None):
                        items = contents if isinstance(contents, list) else [contents]
                        return SimpleNamespace(
                            embeddings=[
                                SimpleNamespace(values=_fake_embed(c)) for c in items
                            ]
                        )

                    def generate_content(self, model, contents, config=None):
                        return SimpleNamespace(
                            text="Quantum computing uses qubits [quantum_guide.pdf, Page 2]."
                        )

                class FakeGenAIClient:
                    def __init__(self, api_key=None):
                        self.models = FakeModels()

                with patch("google.genai.Client", FakeGenAIClient):
                    app = create_app()
                    with TestClient(app) as client:
                        # 1. Health check
                        health = client.get("/api/health")
                        self.assertEqual(health.status_code, 200)
                        hdata = health.json()
                        self.assertTrue(hdata["backend_connected"])
                        self.assertTrue(hdata["gemini_configured"])
                        self.assertEqual(hdata["vector_db_status"], "connected")
                        self.assertEqual(hdata["sqlite_status"], "connected")

                        # 2. Chat on empty DB returns clear 400 error
                        empty_chat = client.post(
                            "/api/chat", json={"question": "What is quantum computing?"}
                        )
                        self.assertEqual(empty_chat.status_code, 400)
                        self.assertIn(
                            "No indexed document context",
                            empty_chat.json()["detail"],
                        )

                        # 3. Upload PDF, DOCX, TXT + unsupported file
                        pdf_bytes = _make_pdf_bytes(
                            [
                                "Page one introduces DocuMind AI document pipelines.",
                                "Page two explains quantum computing and qubits in detail.",
                            ]
                        )
                        docx_bytes = _make_docx_bytes(
                            ["ChromaDB stores vector embeddings persistently on disk."]
                        )
                        txt_bytes = b"FastAPI powers the DocuMind AI backend endpoints."

                        upload_res = client.post(
                            "/api/documents/upload",
                            files=[
                                (
                                    "files",
                                    ("quantum_guide.pdf", pdf_bytes, "application/pdf"),
                                ),
                                (
                                    "files",
                                    (
                                        "vector_notes.docx",
                                        docx_bytes,
                                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                                    ),
                                ),
                                (
                                    "files",
                                    ("backend_notes.txt", txt_bytes, "text/plain"),
                                ),
                                (
                                    "files",
                                    ("bad.exe", b"nope", "application/octet-stream"),
                                ),
                            ],
                        )
                        self.assertEqual(upload_res.status_code, 200)
                        up_data = upload_res.json()
                        self.assertEqual(up_data["uploaded_count"], 3, msg=str(up_data))
                        self.assertEqual(up_data["failed_count"], 1)

                        # 4. Duplicate detection
                        dup_res = client.post(
                            "/api/documents/upload",
                            files=[
                                (
                                    "files",
                                    (
                                        "quantum_guide_copy.pdf",
                                        pdf_bytes,
                                        "application/pdf",
                                    ),
                                )
                            ],
                        )
                        self.assertEqual(dup_res.status_code, 200)
                        self.assertEqual(dup_res.json()["duplicate_count"], 1)

                        # 5. List & Search documents
                        docs = client.get("/api/documents?search=quantum").json()
                        self.assertEqual(docs["total"], 1)
                        pdf_doc = docs["documents"][0]
                        self.assertEqual(pdf_doc["page_count"], 2)
                        self.assertGreaterEqual(pdf_doc["chunk_count"], 2)

                        # 6. Grounded chat with citations
                        chat_res = client.post(
                            "/api/chat",
                            json={"question": "How does quantum computing work?"},
                        )
                        self.assertEqual(chat_res.status_code, 200)
                        cdata = chat_res.json()
                        self.assertTrue(cdata["found_in_documents"])
                        self.assertIn("qubits", cdata["answer"])
                        self.assertGreaterEqual(len(cdata["sources"]), 1)
                        self.assertTrue(
                            any(s["page_number"] in (1, 2) for s in cdata["sources"])
                        )

                        # 7. Dashboard stats reflect actual backend counts (only the 1 successful chat recorded)
                        stats = client.get("/api/dashboard/stats").json()
                        self.assertEqual(stats["total_documents"], 3)
                        self.assertEqual(stats["indexed_documents"], 3)
                        self.assertGreaterEqual(stats["total_chunks"], 4)
                        self.assertEqual(stats["total_questions"], 1)
                        self.assertGreaterEqual(stats["vector_count"], 4)

                        # 8. Delete document removes vectors and metadata
                        del_res = client.delete(f"/api/documents/{pdf_doc['id']}")
                        self.assertEqual(del_res.status_code, 200)
                        stats_after = client.get("/api/dashboard/stats").json()
                        self.assertEqual(stats_after["total_documents"], 2)
                        self.assertLess(
                            stats_after["vector_count"], stats["vector_count"]
                        )

                        # 9. Chat history & clear
                        hist = client.get("/api/chat/history").json()
                        self.assertEqual(hist["total"], 2)
                        cleared = client.delete("/api/chat/history").json()
                        self.assertTrue(cleared["cleared"])
                        self.assertEqual(
                            client.get("/api/chat/history").json()["total"], 0
                        )
                        print("ALL_RAG_ASSERTIONS_PASSED", flush=True)


if __name__ == "__main__":
    unittest.main()
