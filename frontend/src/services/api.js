const STORAGE_KEY = "documind_api_base_url";

export function isNativeCapacitor() {
  return Boolean(window?.Capacitor?.isNativePlatform?.());
}

export function getApiBaseUrl() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && saved.trim()) {
    return saved.trim().replace(/\/+$/, "");
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, "");
  }
  if (isNativeCapacitor()) {
    // Default Android emulator host alias; configurable in Settings for physical devices
    return "http://10.0.2.2:8000/api";
  }
  return "/api";
}

export function setApiBaseUrl(url) {
  const cleaned = (url || "").trim().replace(/\/+$/, "");
  if (!cleaned) {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, cleaned);
  }
}

async function request(path, options = {}) {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!res.ok) {
    const message = data?.detail || data?.message || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

export const api = {
  getHealth: () => request("/health"),
  getDashboardStats: () => request("/dashboard/stats"),
  listDocuments: (search = "") => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    return request(`/documents${qs}`);
  },
  deleteDocument: (documentId) =>
    request(`/documents/${encodeURIComponent(documentId)}`, { method: "DELETE" }),
  uploadDocuments: (files, onProgress) =>
    new Promise((resolve, reject) => {
      const formData = new FormData();
      for (const file of files) {
        formData.append("files", file);
      }
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${getApiBaseUrl()}/documents/upload`);
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && typeof onProgress === "function") {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const parsed = xhr.responseText ? JSON.parse(xhr.responseText) : {};
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.detail || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error("Network error while uploading documents."));
      xhr.send(formData);
    }),
  askQuestion: (question, documentId = null) =>
    request("/chat", {
      method: "POST",
      body: JSON.stringify({
        question,
        ...(documentId ? { document_id: documentId } : {}),
      }),
    }),
  getChatHistory: () => request("/chat/history"),
  clearChatHistory: () => request("/chat/history", { method: "DELETE" }),
};

export function formatBytes(bytes = 0) {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatRelativeDate(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
