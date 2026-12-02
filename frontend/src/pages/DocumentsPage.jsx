import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  FileText,
  Search,
  Trash2,
  MessageSquareText,
  AlertCircle,
  Loader2,
  FolderOpen,
} from "lucide-react";
import FileDropzone from "../components/FileDropzone";
import ConfirmModal from "../components/ConfirmModal";
import { api, formatBytes, formatRelativeDate } from "../services/api";

export default function DocumentsPage({ onDataChanged }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadResults, setUploadResults] = useState([]);
  const [error, setError] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const q = searchParams.get("q") || "";
    setSearch(q);
  }, [searchParams]);

  const fetchDocuments = useCallback(async (query = "") => {
    setLoading(true);
    try {
      const data = await api.listDocuments(query);
      setDocuments(data.documents || []);
      setError(null);
    } catch (err) {
      setError(err.message || "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDocuments(search);
    }, 180);
    return () => clearTimeout(timer);
  }, [search, fetchDocuments]);

  const handleUploadFiles = async (files) => {
    setUploading(true);
    setUploadProgress(0);
    setError(null);
    try {
      const res = await api.uploadDocuments(files, setUploadProgress);
      setUploadResults(res.results || []);
      await fetchDocuments(search);
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Upload failed.");
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDocument(deleteTarget.id);
      setDeleteTarget(null);
      await fetchDocuments(search);
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Failed to delete document.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white">Document Knowledge Base</h2>
          <p className="text-sm text-slate-400">
            Upload PDF, DOCX, and TXT files to extract, chunk, and index vectors in ChromaDB.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              const val = e.target.value;
              setSearch(val);
              setSearchParams(val.trim() ? { q: val } : {}, { replace: true });
            }}
            placeholder="Filter by filename..."
            className="w-full rounded-xl bg-slate-900/90 border border-white/10 pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
          />
        </div>
      </div>

      <FileDropzone
        onUploadFiles={handleUploadFiles}
        uploading={uploading}
        progress={uploadProgress}
        uploadResults={uploadResults}
      />

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-sm text-rose-200">
          <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Documents List */}
      <section className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-white">
            Indexed Files ({documents.length})
          </h3>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center gap-2 text-slate-400 text-sm">
            <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
            <span>Loading documents...</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-xl bg-slate-950/50 border border-dashed border-white/10">
            <FolderOpen className="h-10 w-10 text-slate-500 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-200">
              {search ? "No matching documents found" : "Your knowledge base is empty"}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {search
                ? "Try clearing your search filter."
                : "Drop PDF, DOCX, or TXT files above to begin indexing."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="rounded-xl bg-slate-950/65 border border-white/10 p-4 flex flex-col justify-between gap-3 hover:border-white/20 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center shrink-0">
                      <FileText className="h-5 w-5 text-violet-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate" title={doc.filename}>
                        {doc.filename}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {doc.file_ext} • {formatBytes(doc.file_size)} • {doc.page_count} page(s)
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                      doc.status === "indexed"
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : doc.status === "failed"
                        ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                        : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {doc.status}
                  </span>
                </div>

                {doc.error_message && (
                  <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1.5">
                    {doc.error_message}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5 text-xs">
                  <span className="text-slate-500">
                    {doc.chunk_count} chunks • {formatRelativeDate(doc.upload_date)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {doc.status === "indexed" && (
                      <button
                        type="button"
                        onClick={() => navigate(`/chat?doc=${encodeURIComponent(doc.id)}`)}
                        className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 px-2.5 py-1 text-cyan-200 font-medium transition-colors"
                      >
                        <MessageSquareText className="h-3.5 w-3.5" />
                        Ask
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(doc)}
                      aria-label={`Delete ${doc.filename}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 px-2.5 py-1 text-rose-300 font-medium transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Document?"
        description={`Remove "${deleteTarget?.filename}" along with all of its indexed embeddings from ChromaDB and metadata from SQLite?`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
