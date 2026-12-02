import { useState } from "react";
import {
  KeyRound,
  Cpu,
  Database,
  Server,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Wifi,
} from "lucide-react";
import { getApiBaseUrl, setApiBaseUrl } from "../services/api";

export default function SettingsPage({ backendStatus }) {
  const { health, loading, error, isOnline, refresh } = backendStatus;
  const [endpointInput, setEndpointInput] = useState(getApiBaseUrl());
  const [savedMsg, setSavedMsg] = useState("");

  const handleSaveEndpoint = (e) => {
    e.preventDefault();
    setApiBaseUrl(endpointInput);
    setSavedMsg("Backend endpoint updated. Testing connection...");
    refresh();
    setTimeout(() => setSavedMsg(""), 3000);
  };

  const handleResetEndpoint = () => {
    setApiBaseUrl("");
    const fallback = getApiBaseUrl();
    setEndpointInput(fallback);
    setSavedMsg("Reset to default endpoint.");
    refresh();
    setTimeout(() => setSavedMsg(""), 3000);
  };

  const rows = [
    {
      label: "Gemini API Configuration",
      value: health?.gemini_configured ? "Configured (Backend .env)" : "Not Configured",
      ok: Boolean(health?.gemini_configured),
      icon: KeyRound,
    },
    {
      label: "Generation Model",
      value: health?.gemini_model || "Unavailable",
      ok: Boolean(health),
      icon: Cpu,
    },
    {
      label: "Embedding Model",
      value: health?.embedding_model || "Unavailable",
      ok: Boolean(health),
      icon: Cpu,
    },
    {
      label: "Chunk Size / Overlap",
      value: health
        ? `${health.chunk_size} chars / ${health.chunk_overlap} overlap`
        : "Unavailable",
      ok: Boolean(health),
      icon: Database,
    },
    {
      label: "Retrieval Top-K",
      value: health ? `${health.retrieval_top_k} chunks` : "Unavailable",
      ok: Boolean(health),
      icon: Database,
    },
    {
      label: "Backend Connection",
      value: health?.backend_connected ? "Connected" : error || "Disconnected",
      ok: Boolean(health?.backend_connected),
      icon: Server,
    },
    {
      label: "Vector Database (ChromaDB)",
      value: health
        ? `${health.vector_db_status} (${health.vector_count} vectors)`
        : "Unavailable",
      ok: health?.vector_db_status === "connected",
      icon: Database,
    },
    {
      label: "Metadata Database (SQLite)",
      value: health?.sqlite_status || "Unavailable",
      ok: health?.sqlite_status === "connected",
      icon: Database,
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white">System & RAG Settings</h2>
          <p className="text-sm text-slate-400">
            Live backend status, Gemini configuration, chunking parameters, and mobile server endpoint.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="inline-flex items-center gap-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3.5 py-2 text-xs font-medium text-white"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Live Status Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {rows.map((item) => (
          <div
            key={item.label}
            className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                <item.icon className="h-4 w-4 text-cyan-300" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-400">{item.label}</p>
                <p className="text-sm font-semibold text-white truncate">{item.value}</p>
              </div>
            </div>
            {item.ok ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
            )}
          </div>
        ))}
      </section>

      {/* Backend URL for Mobile / Capacitor / Remote */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Wifi className="h-5 w-5 text-cyan-300" />
          <div>
            <h3 className="text-sm font-semibold text-white">Backend API Endpoint</h3>
            <p className="text-xs text-slate-400">
              Web uses <code>/api</code> via Vite proxy. On Android/iOS devices, point to your LAN
              FastAPI URL (e.g., <code>http://192.168.1.50:8000/api</code>).
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveEndpoint} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={endpointInput}
            onChange={(e) => setEndpointInput(e.target.value)}
            placeholder="/api or http://192.168.1.50:8000/api"
            className="flex-1 rounded-xl bg-slate-900 border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400/60"
          />
          <button
            type="submit"
            className="rounded-xl gradient-btn px-4 py-2 text-sm font-semibold text-white"
          >
            Save & Test
          </button>
          <button
            type="button"
            onClick={handleResetEndpoint}
            className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-4 py-2 text-sm text-slate-300"
          >
            Reset
          </button>
        </form>
        {savedMsg && <p className="text-xs text-cyan-300">{savedMsg}</p>}
      </section>

      {/* Security & Offline Notice */}
      <section className="glass-card rounded-2xl p-5 flex items-start gap-3.5">
        <ShieldCheck className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
        <div className="space-y-1.5 text-xs sm:text-sm text-slate-300">
          <p className="font-semibold text-white">Security & Connectivity Notice</p>
          <p className="text-slate-400 leading-relaxed">
            Your Gemini API key is stored strictly on the backend in <code>backend/.env</code> and
            is never exposed in frontend React bundles or committed to Git. While the PWA caches
            the app shell for installability, document indexing and Gemini AI chat require a
            reachable FastAPI backend and active internet connection ({isOnline ? "Browser Online" : "Browser Offline"}).
          </p>
        </div>
      </section>
    </div>
  );
}
