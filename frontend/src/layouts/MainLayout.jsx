import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  FileText,
  MessageSquareText,
  Settings,
  Sparkles,
  Search,
  Bell,
  WifiOff,
  Menu,
  X,
  User,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { api, formatRelativeDate } from "../services/api";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/documents", label: "Documents", icon: FileText },
  { to: "/chat", label: "AI Chat", icon: MessageSquareText },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function MainLayout({ backendStatus }) {
  const { health, isOnline, error: backendError } = backendStatus;
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activities, setActivities] = useState([]);
  const notifRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const loadNotifications = async () => {
    try {
      const stats = await api.getDashboardStats();
      setActivities(stats.recent_activity || []);
    } catch {
      // Ignore silently when backend is offline
    }
  };

  const handleToggleNotif = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) loadNotifications();
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/documents?q=${encodeURIComponent(q)}` : "/documents");
  };

  const isGeminiReady = Boolean(health?.gemini_configured);
  const isBackendUp = Boolean(health?.backend_connected);

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
      isActive
        ? "gradient-btn text-white shadow-lg shadow-violet-600/20"
        : "text-slate-400 hover:text-white hover:bg-white/5"
    }`;

  return (
    <div className="min-h-screen flex bg-[#050816] text-slate-100">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 glass-surface border-r border-white/10 z-30">
        <div className="p-5 flex items-center gap-3 border-b border-white/10">
          <div className="h-10 w-10 rounded-xl gradient-btn flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">DocuMind AI</h1>
            <p className="text-[11px] text-cyan-300/90 font-medium">Universal RAG</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1.5">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === "/"} className={navLinkClass}>
              <item.icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Sidebar Status & Profile */}
        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Backend</span>
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  isBackendUp ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isBackendUp ? "bg-emerald-400" : "bg-rose-400"
                  }`}
                />
                {isBackendUp ? "Connected" : "Offline"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Gemini API</span>
              <span
                className={`font-medium ${
                  isGeminiReady ? "text-cyan-300" : "text-amber-300"
                }`}
              >
                {isGeminiReady ? "Configured" : "Key Needed"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 px-1">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-violet-500/30 to-cyan-500/30 border border-white/15 flex items-center justify-center">
              <User className="h-4 w-4 text-cyan-200" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">Workspace User</p>
              <p className="text-[11px] text-slate-400 truncate">Local RAG Studio</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Tablet/Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[80vw] glass-surface border-r border-white/10 p-5 flex flex-col z-10">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl gradient-btn flex items-center justify-center">
                  <Sparkles className="h-4 w-4 text-white" />
                </div>
                <span className="font-bold text-white">DocuMind AI</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="mt-4 space-y-1.5 flex-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={() => setDrawerOpen(false)}
                  className={navLinkClass}
                >
                  <item.icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Navigation */}
        <header className="sticky top-0 z-20 glass-surface border-b border-white/10 px-4 sm:px-6 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 lg:hidden">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
                className="p-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg gradient-btn flex items-center justify-center">
                  <Sparkles className="h-4 w-4 text-white" />
                </div>
                <span className="font-bold text-sm sm:text-base text-white">DocuMind AI</span>
              </div>
            </div>

            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="flex-1 max-w-md hidden sm:block">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search uploaded documents..."
                  className="w-full rounded-xl bg-slate-900/90 border border-white/10 pl-10 pr-4 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
                />
              </div>
            </form>

            {/* Right Controls */}
            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={() => navigate("/documents")}
                className="sm:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-slate-300"
                aria-label="Search documents"
              >
                <Search className="h-4 w-4" />
              </button>

              {/* Notification Area */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={handleToggleNotif}
                  aria-label="Notifications"
                  className="relative p-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {(!isGeminiReady || !isBackendUp) && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-amber-400" />
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] glass-card rounded-2xl p-4 border border-white/15 z-40 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        System & Activity
                      </span>
                      <span className="text-[11px] text-cyan-300">Live</span>
                    </div>

                    {!isBackendUp && (
                      <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 p-2.5 text-xs text-rose-200">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                        <span>Backend unreachable. Start FastAPI or check Settings URL.</span>
                      </div>
                    )}

                    {isBackendUp && !isGeminiReady && (
                      <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 text-xs text-amber-200">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                        <span>
                          Set <code className="text-amber-100">GEMINI_API_KEY</code> in{" "}
                          <code>backend/.env</code> to enable embeddings and AI chat.
                        </span>
                      </div>
                    )}

                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {activities.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2 text-center">
                          No recent activity yet.
                        </p>
                      ) : (
                        activities.slice(0, 5).map((act) => (
                          <div
                            key={act.id}
                            className="flex items-start gap-2 rounded-xl bg-slate-950/60 p-2.5 text-xs border border-white/5"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <p className="text-slate-200 line-clamp-2">{act.detail}</p>
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                {formatRelativeDate(act.created_at)}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Compact Profile Pill */}
              <button
                type="button"
                onClick={() => navigate("/settings")}
                className="flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 px-2.5 py-1.5 text-xs hover:bg-white/10 transition-colors"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isBackendUp ? "bg-emerald-400" : "bg-rose-400"
                  }`}
                />
                <span className="hidden sm:inline text-slate-200 font-medium">
                  {isBackendUp ? "API Ready" : "Offline"}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Network / Backend Banner */}
        {(!isOnline || (!isBackendUp && backendError)) && (
          <div className="bg-amber-500/10 border-b border-amber-500/25 px-4 py-2 text-xs text-amber-200 flex items-center justify-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              {!isOnline
                ? "You are offline. Document upload and AI chat require a reachable backend and Gemini API connection."
                : `Backend server unreachable (${backendError}). Start FastAPI or update endpoint in Settings.`}
            </span>
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-surface border-t border-white/10 px-2 py-1.5 flex items-center justify-around">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors ${
                isActive ? "text-cyan-300" : "text-slate-400 hover:text-slate-200"
              }`
            }
          >
            <item.icon className="h-5 w-5" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
