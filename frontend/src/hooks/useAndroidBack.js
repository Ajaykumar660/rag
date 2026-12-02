import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { App as CapacitorApp } from "@capacitor/app";
import { isNativeCapacitor } from "../services/api";

export function useAndroidBack() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!isNativeCapacitor()) return undefined;

    let listenerHandle = null;
    CapacitorApp.addListener("backButton", ({ canGoBack }) => {
      if (location.pathname !== "/" && canGoBack) {
        navigate(-1);
      } else if (location.pathname !== "/") {
        navigate("/");
      } else {
        CapacitorApp.exitApp();
      }
    }).then((handle) => {
      listenerHandle = handle;
    });

    return () => {
      listenerHandle?.remove?.();
    };
  }, [location.pathname, navigate]);
}
