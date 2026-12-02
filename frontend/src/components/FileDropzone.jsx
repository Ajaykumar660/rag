import { useRef, useState } from "react";
import { UploadCloud, FileText, Loader2, CheckCircle2, AlertTriangle, CopyCheck } from "lucide-react";

const ACCEPTED = ".pdf,.docx,.txt";

export default function FileDropzone({ onUploadFiles, uploading, progress, uploadResults }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length > 0 && typeof onUploadFiles === "function") {
      onUploadFiles(files);
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!uploading) handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !uploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`glass-card rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center cursor-pointer transition-all ${
          dragging
            ? "border-cyan-400 bg-cyan-500/10 scale-[1.01]"
            : "border-slate-700/80 hover:border-violet-400/60 hover:bg-slate-900/80"
        } ${uploading ? "opacity-80 cursor-wait" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED}
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <div className="mx-auto mb-3 h-14 w-14 rounded-2xl gradient-btn p-[1px] shadow-lg shadow-violet-500/20">
          <div className="h-full w-full rounded-[15px] bg-[#080d1e] flex items-center justify-center">
            {uploading ? (
              <Loader2 className="h-7 w-7 text-cyan-300 animate-spin" />
            ) : (
              <UploadCloud className="h-7 w-7 text-cyan-300" />
            )}
          </div>
        </div>

        <h3 className="text-base sm:text-lg font-semibold text-white">
          {uploading ? "Uploading & Indexing Documents..." : "Drop files here or tap to browse"}
        </h3>
        <p className="mt-1 text-xs sm:text-sm text-slate-400">
          Supports multiple <span className="text-slate-200 font-medium">PDF, DOCX, TXT</span> files.
          Duplicate content is detected automatically.
        </p>

        {uploading && (
          <div className="mt-5 max-w-md mx-auto">
            <div className="flex justify-between text-xs text-slate-300 mb-1.5">
              <span>{progress < 100 ? "Transferring files..." : "Extracting & generating Gemini embeddings..."}</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full gradient-btn transition-all duration-200"
                style={{ width: `${Math.max(8, progress)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {uploadResults && uploadResults.length > 0 && (
        <div className="glass-card rounded-2xl p-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Latest Upload Results
          </p>
          <div className="space-y-2">
            {uploadResults.map((item, idx) => {
              const isOk = item.status === "indexed";
              const isDup = item.status === "duplicate";
              return (
                <div
                  key={`${item.filename}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-xl bg-slate-950/60 border border-white/5 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {isOk ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : isDup ? (
                      <CopyCheck className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{item.filename}</span>
                      </p>
                      <p className="text-slate-400 mt-0.5">{item.message}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 font-medium capitalize ${
                      isOk
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : isDup
                        ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                        : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
