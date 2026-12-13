"use client";

import { Building2, Loader2 } from "lucide-react";

export function PagePreloader({
  label = "Loading...",
  fullScreen = true,
}: {
  label?: string;
  fullScreen?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        fullScreen
          ? "fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white/92 backdrop-blur-xs"
          : "fixed inset-0 z-40 flex flex-col items-center justify-center bg-white/75 backdrop-blur-[1px]"
      }
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#D1D5DB] bg-white px-7 py-6 shadow-lg">
        <div className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-[#15803D] text-white">
          <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
          <Loader2
            className="h-4 w-4 animate-spin text-[#15803D]"
            aria-hidden="true"
          />
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}
