"use client";

import * as React from "react";
import { showSwalToast } from "@/lib/swal";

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
  autoDismissMs = 3500,
}: ToastBannerProps) {
  const onDismissRef = React.useRef(onDismiss);

  React.useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  React.useEffect(() => {
    if (!toast) return;
    showSwalToast(toast.type, toast.text, autoDismissMs);
    onDismissRef.current();
  }, [toast, autoDismissMs]);

  return null;
}
