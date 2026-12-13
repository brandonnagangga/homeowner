"use client";

import * as React from "react";
import { HelpCircle, X } from "lucide-react";

export function PageHeaderHelp({
  title,
  helpText,
  eyebrow,
  actions,
}: {
  title: string;
  helpText: string;
  eyebrow?: string;
  actions?: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative">
        {eyebrow ? (
          <p className="text-xs font-bold text-[#15803D]">{eyebrow}</p>
        ) : null}
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-[#111827]">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={`About ${title}`}
            aria-expanded={open}
            title={helpText}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#D1D5DB] bg-white text-[#4B5563] transition-colors hover:border-[#15803D] hover:bg-[#DCFCE7] hover:text-[#15803D]"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {open ? (
          <div
            role="note"
            className="mt-2 max-w-md rounded-xl border border-[#D1D5DB] bg-white p-3 text-xs font-medium text-[#374151] shadow-md"
          >
            <div className="flex items-start justify-between gap-2">
              <span>{helpText}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close help"
                className="rounded p-0.5 text-[#6B7280] hover:bg-[#F5F8F6] hover:text-[#111827]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
