"use client";

import { Loader2 } from "lucide-react";
import { BrandLogoMark } from "@/components/ui/brand-logo";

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
        <BrandLogoMark className="h-14 w-auto" />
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
