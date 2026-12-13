"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, LogIn, LogOut, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatPhDateTime } from "@/lib/time";
import type { ActivityNotificationItem } from "@/app/api/notifications/route";

export function NotificationBell() {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<ActivityNotificationItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [seenCount, setSeenCount] = React.useState(0);

  const fetchNotifications = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { data: ActivityNotificationItem[] };
        setItems(json.data ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    const loadSilent = () => {
      fetch("/api/notifications", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { data?: ActivityNotificationItem[] } | null) => {
          if (active && json?.data) {
            setItems(json.data);
          }
        })
        .catch(() => {});
    };
    loadSilent();
    const interval = setInterval(loadSilent, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const unreadCount = Math.max(0, items.length - seenCount);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            setSeenCount(items.length);
            void fetchNotifications();
          }
        }}
        aria-label="Activity notifications"
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#1F2937] hover:bg-[#F5F8F6] hover:text-[#15803D]"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#15803D] px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Recent check-in and check-out activity"
            className="fixed inset-x-3 top-16 z-50 rounded-xl border border-[#D1D5DB] bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
              <span className="text-sm font-bold text-[#111827]">
                Check-In / Out Activity
              </span>
              <button
                type="button"
                onClick={() => void fetchNotifications()}
                disabled={loading}
                aria-label="Refresh notifications"
                className="rounded p-1 text-[#4B5563] hover:bg-[#F5F8F6] hover:text-[#15803D]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            <div className="max-h-96 divide-y divide-[#E5E7EB] overflow-y-auto">
              {items.length === 0 ? (
                <p className="p-6 text-center text-xs font-medium text-[#4B5563]">
                  No check-in or check-out activity yet.
                </p>
              ) : (
                items.map((item) => {
                  const isIn = item.action === "Checked In";
                  return (
                    <div key={item.id} className="flex gap-3 p-3.5 text-xs">
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                          isIn
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : "bg-[#F3F4F6] text-[#374151]"
                        }`}
                      >
                        {isIn ? (
                          <LogIn className="h-4 w-4" />
                        ) : (
                          <LogOut className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-bold text-[#111827]">
                            {item.personName}
                          </p>
                          <Badge
                            variant={isIn ? "success" : "neutral"}
                            className="shrink-0 text-[10px]"
                          >
                            {item.action}
                          </Badge>
                        </div>
                        <p className="font-semibold text-[#374151]">
                          {item.personType} · {item.property}
                        </p>
                        <p className="truncate text-[#4B5563]">{item.detail}</p>
                        <p className="font-medium text-[#6B7280]">
                          {formatPhDateTime(item.timestamp)} · {item.method}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="border-t border-[#E5E7EB] p-2.5 text-center">
              <Link
                href="/logbook"
                onClick={() => setOpen(false)}
                className="text-xs font-bold text-[#15803D] hover:underline"
              >
                Open Full Logbook
              </Link>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
