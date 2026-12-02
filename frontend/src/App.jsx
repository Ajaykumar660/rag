import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import { useBackendStatus } from "./hooks/useBackendStatus";
import { useAndroidBack } from "./hooks/useAndroidBack";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const DocumentsPage = lazy(() => import("./pages/DocumentsPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

function PageLoader() {
  return (
    <div className="py-16 flex items-center justify-center text-sm text-slate-400">
      Loading view...
    </div>
  );
}

function AppRoutes() {
  const backendStatus = useBackendStatus();
  useAndroidBack();

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<MainLayout backendStatus={backendStatus} />}>
          <Route path="/" element={<DashboardPage />} />
          <Route
            path="/documents"
            element={<DocumentsPage onDataChanged={backendStatus.refresh} />}
          />
          <Route
            path="/chat"
            element={<ChatPage onDataChanged={backendStatus.refresh} />}
          />
          <Route
            path="/settings"
            element={<SettingsPage backendStatus={backendStatus} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
