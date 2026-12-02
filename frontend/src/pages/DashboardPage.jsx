import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Layers,
  MessageSquare,
  Database,
  Upload,
  Sparkles,
  HardDrive,
  Activity,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import StatCard from "../components/StatCard";
import { api, formatBytes, formatRelativeDate } from "../services/api";

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getDashboardStats();
      setStats(data);
      setError(null);
    } catch (err) {
      setError(err.message || "Unable to fetch dashboard statistics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  if (loading && !stats) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-2xl bg-slate-900/60 border border-white/10" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-32 rounded-2xl bg-slate-900/60 border border-white/10" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="glass-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 px-3 py-1 text-xs font-medium text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            Grounded RAG Workspace
          </span>
          <h2 className="mt-2.5 text-xl sm:text-2xl font-bold text-white tracking-tight">
            Welcome to <span className="gradient-text">DocuMind AI</span>
          </h2>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            Upload PDF, DOCX, and TXT files to build a persistent ChromaDB knowledge base and ask
            verified questions with page-level citations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/documents"
            className="inline-flex items-center gap-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 px-4 py-2.5 text-sm font-medium text-white transition-colors"
          >
            <Upload className="h-4 w-4 text-cyan-300" />
            Quick Upload
          </Link>
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 rounded-xl gradient-btn px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 hover:opacity-95 transition-opacity"
          >
            <Sparkles className="h-4 w-4" />
            Ask AI
          </Link>
          <button
            type="button"
            onClick={loadStats}
            aria-label="Refresh statistics"
            className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Real Backend Statistics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Uploaded Documents"
          value={stats?.total_documents ?? 0}
          subtitle={`${stats?.indexed_documents ?? 0} indexed & searchable`}
          icon={FileText}
          accent="from-violet-500 to-blue-500"
          badge="SQLite"
        />
        <StatCard
          title="Indexed Chunks"
          value={stats?.total_chunks ?? 0}
          subtitle="Overlapping text segments"
          icon={Layers}
          accent="from-blue-500 to-cyan-400"
          badge="Embeddings"
        />
        <StatCard
          title="Questions Asked"
          value={stats?.total_questions ?? 0}
          subtitle="Grounded RAG queries"
          icon={MessageSquare}
          accent="from-cyan-400 to-emerald-400"
          badge="Gemini"
        />
        <StatCard
          title="Vector Database"
          value={stats?.vector_db_status === "connected" ? "Online" : "Degraded"}
          subtitle={`${stats?.vector_count ?? 0} stored vectors`}
          icon={Database}
          accent="from-fuchsia-500 to-violet-500"
          badge="ChromaDB"
        />
      </section>

      {/* Tablet 2-Column / Desktop Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Recent Uploaded Documents */}
        <div className="glass-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-cyan-300" />
              <h3 className="text-sm font-semibold text-white">Recent Uploaded Documents</h3>
            </div>
            <Link
              to="/documents"
              className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
            >
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {!stats?.recent_documents?.length ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 rounded-xl bg-slate-950/50 border border-dashed border-white/10">
              <FileText className="h-8 w-8 text-slate-500 mb-2" />
              <p className="text-sm font-medium text-slate-300">No documents uploaded yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Upload PDF, DOCX, or TXT files to start indexing.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {stats.recent_documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-white/5 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{doc.filename}</p>
                    <p className="text-xs text-slate-400">
                      {doc.file_ext} • {formatBytes(doc.file_size)} • {doc.chunk_count} chunks •{" "}
                      {formatRelativeDate(doc.upload_date)}
                    </p>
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
              ))}
            </div>
          )}
        </div>

        {/* Storage Information & Recent Activity */}
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-violet-300" />
                <h3 className="text-sm font-semibold text-white">Storage Information</h3>
              </div>
              <span className="text-xs text-slate-400">
                Max upload: {stats?.storage?.max_file_size_mb ?? 25} MB/file
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-slate-950/60 border border-white/5 p-3">
                <p className="text-[11px] text-slate-400">Raw Files</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {formatBytes(stats?.storage?.uploads_bytes)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/60 border border-white/5 p-3">
                <p className="text-[11px] text-slate-400">ChromaDB</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {formatBytes(stats?.storage?.chroma_bytes)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/60 border border-white/5 p-3">
                <p className="text-[11px] text-slate-400">Total Used</p>
                <p className="mt-1 text-sm font-semibold text-cyan-300">
                  {formatBytes(stats?.storage?.total_bytes)}
                </p>
              </div>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="h-4 w-4 text-cyan-300" />
              <h3 className="text-sm font-semibold text-white">Recent Activity</h3>
            </div>

            {!stats?.recent_activity?.length ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No recent actions recorded yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {stats.recent_activity.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-xl bg-slate-950/50 border border-white/5 px-3 py-2 text-xs"
                  >
                    <span className="text-slate-200">{item.detail}</span>
                    <span className="text-[10px] text-slate-500 shrink-0">
                      {formatRelativeDate(item.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
