"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from "lucide-react";
import { t } from "@/lib/i18n";

type ToastType = "success" | "error" | "info" | "warning";

interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  addToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (message: string, type: ToastType = "success") => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message, type }]);

      setTimeout(() => removeToast(id), type === "error" ? 8000 : 5000);
    },
    [removeToast]
  );

  const icon = (type: ToastType) =>
    type === "success" ? <CheckCircle className="h-5 w-5 text-brand" /> :
    type === "error" ? <AlertCircle className="h-5 w-5 text-bad" /> :
    type === "warning" ? <AlertTriangle className="h-5 w-5 text-warn" /> :
    <Info className="h-5 w-5 text-ink-2" />;

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[200] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.type === "error" ? "alert" : "status"}
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-panel border border-line bg-surface px-4 py-3 shadow-pop"
          >
            <span className="mt-px shrink-0">{icon(toast.type)}</span>
            <p className="flex-1 text-base text-ink">{toast.message}</p>
            <button
              type="button"
              aria-label={t("common.close")}
              onClick={() => removeToast(toast.id)}
              className="-mr-1 rounded-control p-1 text-ink-3 hover:bg-line-soft hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextValue => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};
