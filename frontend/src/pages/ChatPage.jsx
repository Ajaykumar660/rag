import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Send,
  Trash2,
  Copy,
  Check,
  Sparkles,
  FileText,
  BookOpen,
  Loader2,
  Bot,
  User,
  AlertCircle,
} from "lucide-react";
import MarkdownRenderer from "../components/MarkdownRenderer";
import { api } from "../services/api";

const SUGGESTED_QUESTIONS = [
  "Summarize the main points covered in my uploaded documents.",
  "What key metrics, dates, or action items are mentioned?",
  "Explain the core architecture or process described in the files.",
];

function TypingMarkdown({ content, animate }) {
  const [displayed, setDisplayed] = useState(animate ? "" : content);

  useEffect(() => {
    if (!animate) {
      setDisplayed(content);
      return;
    }
    let idx = 0;
    const step = Math.max(2, Math.ceil(content.length / 45));
    const timer = setInterval(() => {
      idx += step;
      if (idx >= content.length) {
        setDisplayed(content);
        clearInterval(timer);
      } else {
        setDisplayed(content.slice(0, idx));
      }
    }, 18);
    return () => clearInterval(timer);
  }, [content, animate]);

  return <MarkdownRenderer content={displayed} />;
}

export default function ChatPage({ onDataChanged }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(searchParams.get("doc") || "");
  const [messages, setMessages] = useState([]);
  const [latestAnimatedId, setLatestAnimatedId] = useState(null);
  const [input, setInput] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [asking, setAsking] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [error, setError] = useState(null);

  const bottomRef = useRef(null);

  const loadInitial = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const [histRes, docsRes] = await Promise.all([
        api.getChatHistory(),
        api.listDocuments(),
      ]);
      setMessages(histRes.messages || []);
      setDocuments((docsRes.documents || []).filter((d) => d.status === "indexed"));
      setError(null);
    } catch (err) {
      setError(err.message || "Failed to load chat history.");
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  const handleSend = async (promptText) => {
    const question = (promptText ?? input).trim();
    if (!question || asking) return;

    setInput("");
    setError(null);

    const tempUserId = `temp-user-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        role: "user",
        content: question,
        sources: [],
        created_at: new Date().toISOString(),
      },
    ]);
    setAsking(true);

    try {
      const res = await api.askQuestion(question, selectedDocId || null);
      setLatestAnimatedId(res.id);
      setMessages((prev) => [
        ...prev,
        {
          id: res.id,
          role: "assistant",
          content: res.answer,
          sources: res.sources || [],
          created_at: res.created_at,
        },
      ]);
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Failed to generate AI response.");
    } finally {
      setAsking(false);
    }
  };

  const handleClearChat = async () => {
    try {
      await api.clearChatHistory();
      setMessages([]);
      setLatestAnimatedId(null);
      setError(null);
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Could not clear chat history.");
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)] lg:h-[calc(100vh-6.2rem)] gap-3">
      {/* Chat Header Controls */}
      <div className="glass-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl gradient-btn flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-white">
              DocuMind RAG Assistant
            </h2>
            <p className="text-[11px] text-slate-400">
              Answers strictly from your indexed documents with page citations
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={selectedDocId}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedDocId(val);
              setSearchParams(val ? { doc: val } : {}, { replace: true });
            }}
            className="flex-1 sm:w-56 rounded-xl bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400/60"
          >
            <option value="">All Indexed Documents ({documents.length})</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.filename}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleClearChat}
            disabled={messages.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 glass-card rounded-2xl p-4 sm:p-5 overflow-y-auto space-y-4">
        {loadingHistory ? (
          <div className="h-full flex items-center justify-center text-slate-400 text-sm gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
            Loading conversation...
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto py-8">
            <div className="h-14 w-14 rounded-2xl gradient-btn flex items-center justify-center shadow-lg shadow-cyan-500/20 mb-4">
              <BookOpen className="h-7 w-7 text-white" />
            </div>
            <h3 className="text-lg font-bold text-white">Ask anything about your documents</h3>
            <p className="text-sm text-slate-400 mt-1.5">
              {documents.length > 0
                ? `${documents.length} indexed document(s) ready. Questions are embedded and matched against ChromaDB.`
                : "Upload a PDF, DOCX, or TXT file first on the Documents page to unlock grounded Q&A."}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-2.5 w-full">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="text-left rounded-xl bg-slate-900/80 hover:bg-slate-800/90 border border-white/10 hover:border-cyan-400/40 px-4 py-3 text-xs sm:text-sm text-slate-200 transition-all"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="h-8 w-8 rounded-xl gradient-btn flex items-center justify-center shrink-0 mt-1">
                    <Bot className="h-4 w-4 text-white" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 ${
                    isUser
                      ? "bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-700/20"
                      : "bg-slate-950/75 border border-white/10 text-slate-100"
                  }`}
                >
                  {isUser ? (
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      <TypingMarkdown
                        content={msg.content}
                        animate={msg.id === latestAnimatedId}
                      />

                      {/* Action & Citations */}
                      <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {msg.sources?.map((src) => (
                            <span
                              key={src.chunk_id}
                              title={src.excerpt}
                              className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/10 border border-cyan-500/25 px-2 py-0.5 text-[11px] text-cyan-200"
                            >
                              <FileText className="h-3 w-3 shrink-0" />
                              <span className="max-w-[140px] truncate">{src.filename}</span>
                              <span className="text-cyan-400 font-semibold">
                                p.{src.page_number}
                              </span>
                            </span>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 px-2 py-1 text-[11px] text-slate-300 transition-colors ml-auto"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {isUser && (
                  <div className="h-8 w-8 rounded-xl bg-slate-800 border border-white/10 flex items-center justify-center shrink-0 mt-1">
                    <User className="h-4 w-4 text-slate-200" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {asking && (
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-xl gradient-btn flex items-center justify-center shrink-0">
              <Loader2 className="h-4 w-4 text-white animate-spin" />
            </div>
            <div className="rounded-2xl bg-slate-950/75 border border-white/10 px-4 py-3 text-xs sm:text-sm text-slate-300 flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
              Retrieving relevant chunks and generating grounded response...
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="glass-card rounded-2xl p-2.5 flex items-end gap-2"
      >
        <textarea
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Ask a question grounded in your uploaded documents..."
          className="flex-1 resize-none bg-transparent px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none max-h-32"
        />
        <button
          type="submit"
          disabled={!input.trim() || asking}
          aria-label="Send message"
          className="rounded-xl gradient-btn p-2.5 text-white shadow-lg shadow-violet-600/25 disabled:opacity-40 transition-opacity shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
