"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

export interface ToastBannerProps {
  toast: {
    type: "success" | "error";
    text: string;
  } | null;
  onDismiss: () => void;
  autoDismissMs?: number;
}

export function ToastBanner({
  toast,
  onDismiss,
  autoDismissMs = 5000,
}: ToastBannerProps) {
  React.useEffect(() => {
    if (!toast || autoDismissMs <= 0) return;
    const timer = setTimeout(onDismiss, autoDismissMs);
    return () => clearTimeout(timer);
  }, [toast, autoDismissMs, onDismiss]);

  if (!toast) return null;

  const isError = toast.type === "error";

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div
        role={isError ? "alert" : "status"}
        className={
          isError
            ? "pointer-events-auto flex max-w-lg items-center gap-3 rounded-xl border border-[#FECACA] bg-white px-4 py-3 text-sm text-[#DC2626] shadow-lg"
            : "pointer-events-auto flex max-w-lg items-center gap-3 rounded-xl border border-[#BBF7D0] bg-white px-4 py-3 text-sm text-[#15803D] shadow-lg"
        }
      >
        {isError ? (
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span className="font-medium">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="ml-1 rounded-md p-1 text-[#64748B] hover:bg-[#F5F8F6] hover:text-[#1F2937]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
