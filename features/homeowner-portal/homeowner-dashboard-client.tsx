"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Clock,
  LogIn,
  LogOut,
  MapPin,
  UserCheck,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeaderHelp } from "@/components/ui/page-header-help";
import { ToastBanner } from "@/components/ui/toast-banner";
import {
  calculateHaversineDistanceKm,
  formatDistanceKm,
} from "@/lib/geo";
import { formatPhDateTime } from "@/lib/time";
import type { HomeownerPortalContext } from "@/services/homeowner-portal.service";

export function HomeownerDashboardClient({
  context,
  focusCheckInOnly = false,
}: {
  context: HomeownerPortalContext;
  focusCheckInOnly?: boolean;
}) {
  const router = useRouter();
  const [entryStatus, setEntryStatus] = React.useState(
    context.currentEntryStatus,
  );
  const [liveDistanceKm, setLiveDistanceKm] = React.useState<number | null>(
    null,
  );
  const [locationBlocked, setLocationBlocked] = React.useState(false);
  const [lastDistanceBanner, setLastDistanceBanner] = React.useState<{
    isFarAway: boolean;
    summary: string;
  } | null>(null);
  const [locationNotice, setLocationNotice] = React.useState<string>(
    "Location access is required to check in or check out. Distance is calculated from the set location.",
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const firstName = context.homeownerName.split(" ")[0] || "Homeowner";

  async function requestDeviceCoordinates(): Promise<{
    latitude: number;
    longitude: number;
    accuracyMeters: number;
    timestampMs: number;
  } | null> {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationBlocked(true);
      setLocationNotice(
        "Location services are not available on this browser. Turn on location or ask a guard for assistance.",
      );
      return null;
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocationBlocked(false);
          const coords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
            timestampMs: pos.timestamp || Date.now(),
          };
          if (context.referenceLocation) {
            const dist = calculateHaversineDistanceKm(coords, {
              latitude: context.referenceLocation.latitude,
              longitude: context.referenceLocation.longitude,
            });
            setLiveDistanceKm(dist);
          }
          setLocationNotice(
            `Location detected (accuracy ±${Math.round(pos.coords.accuracy)} m).`,
          );
          resolve(coords);
        },
        () => {
          setLiveDistanceKm(null);
          setLocationBlocked(true);
          setLocationNotice(
            "Location is turned off or permission was denied. Turn on location access to check in or check out.",
          );
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000 },
      );
    });
  }

  async function handleAction(action: "check_in" | "check_out") {
    setSubmitting(true);
    setFeedback(null);

    try {
      const coords = await requestDeviceCoordinates();
      if (!coords) {
        setFeedback({
          type: "error",
          text: "Turn on location access to check in or check out. Ask a guard for assistance if your device cannot share its location.",
        });
        return;
      }

      const response = await fetch("/api/homeowner/check-in-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          coordinates: coords,
        }),
      });
      const payload = (await response.json()) as {
        data?: {
          message: string;
          formattedDistance: string;
          isFarAway: boolean;
          distanceSummary: string;
          action: "check_in" | "check_out";
        };
        error?: string;
      };

      if (!response.ok || !payload.data) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to record transaction.",
        });
        return;
      }

      setEntryStatus(
        payload.data.action === "check_in" ? "checked_in" : "checked_out",
      );
      setLastDistanceBanner({
        isFarAway: payload.data.isFarAway,
        summary: payload.data.distanceSummary,
      });
      setFeedback({
        type: "success",
        text: payload.data.message,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSubmitting(false);
    }
  }

  const refName = context.referenceLocation?.name ?? "registered location";
  const radiusKm = (context.referenceLocation?.allowedRadiusMeters ?? 50) / 1000;
  const distanceDisplay =
    liveDistanceKm !== null
      ? liveDistanceKm > radiusKm
        ? `${formatDistanceKm(liveDistanceKm)} far away from ${refName}`
        : `${formatDistanceKm(liveDistanceKm)} (At ${refName})`
      : context.lastDistanceLabel;

  const recentItems = [
    ...context.residentLogs.slice(0, 4).map((l) => {
      const refLocName = l.snapshot_reference_location ?? refName;
      const dist =
        l.entry_status === "checked_in"
          ? l.check_in_distance_km
          : l.check_out_distance_km;
      const distText =
        dist !== null
          ? dist > radiusKm
            ? `${formatDistanceKm(dist)} far away from ${refLocName}`
            : formatDistanceKm(dist)
          : "Location unavailable";
      return {
        id: l.id,
        title: l.snapshot_resident_name,
        subtitle:
          l.entry_status === "checked_in"
            ? `Checked in · ${distText}`
            : `Checked out · ${distText}`,
        status: l.entry_status,
        timestamp: l.check_out_at ?? l.check_in_at,
      };
    }),
    ...context.guestLogs.slice(0, 4).map((g) => ({
      id: g.id,
      title: `${g.snapshot_guest_name} (Guest)`,
      subtitle:
        g.entry_status === "checked_in"
          ? `Guest checked in · ${formatDistanceKm(g.check_in_distance_km)}`
          : `Guest checked out · ${formatDistanceKm(g.check_out_distance_km)}`,
      status: g.entry_status,
      timestamp: g.check_out_at ?? g.check_in_at,
    })),
  ]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 5);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeaderHelp
        eyebrow={`Building ${context.buildingNo} · Unit ${context.unitNo}`}
        title={focusCheckInOnly ? "Check In / Check Out" : `Welcome, ${firstName}!`}
        helpText="Turn on device location to check in or check out. Your distance from the set location is recorded in Philippine Time (PHT)."
      />

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Main Status & Self-Service Check-In/Out Card (matches screenshot #2) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-[#E5E7EB] pb-4">
          <CardTitle className="text-sm font-medium text-[#64748B]">
            Current status
          </CardTitle>
          <Badge variant={entryStatus === "checked_in" ? "success" : "neutral"}>
            <span
              className={`h-2 w-2 rounded-full ${
                entryStatus === "checked_in"
                  ? "animate-pulse bg-[#15803D]"
                  : "bg-[#6B7280]"
              }`}
              aria-hidden="true"
            />
            <span>{entryStatus === "checked_in" ? "Checked in" : "Checked out"}</span>
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4 p-6">
          <div className="space-y-1">
            <p className="text-xs text-[#64748B]">
              Distance from registered location
            </p>
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
              <span className="text-2xl font-semibold text-[#1F2937]">
                {distanceDisplay}
              </span>
            </div>
            <p className="text-xs text-[#64748B]">
              {context.referenceLocation?.name ?? "No reference location set"}
            </p>
          </div>

          {locationBlocked ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEE2E2]/70 p-3.5 text-xs font-semibold text-[#991B1B]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
              <div>
                <p className="font-bold">Location Required</p>
                <p className="mt-0.5 font-medium">
                  Turn on your device location and allow browser permission to
                  check in or check out. Ask a guard for assistance if you
                  cannot enable location.
                </p>
              </div>
            </div>
          ) : null}

          {lastDistanceBanner ? (
            <div
              className={
                lastDistanceBanner.isFarAway
                  ? "flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/80 p-3.5 text-xs font-bold text-[#92400E]"
                  : "flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#DCFCE7]/70 p-3.5 text-xs font-bold text-[#15803D]"
              }
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{lastDistanceBanner.summary}</span>
            </div>
          ) : null}

          <p className="rounded-lg bg-[#F5F8F6] px-3 py-2 text-xs font-medium text-[#4B5563]">
            {locationNotice}
          </p>

          {entryStatus === "checked_out" ? (
            <Button
              type="button"
              size="lg"
              className="h-14 w-full text-base font-bold"
              disabled={submitting}
              onClick={() => handleAction("check_in")}
            >
              <LogIn className="h-5 w-5" />
              <span>{submitting ? "Checking In..." : "Check In"}</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              className="h-14 w-full text-base font-bold"
              disabled={submitting}
              onClick={() => handleAction("check_out")}
            >
              <LogOut className="h-5 w-5" />
              <span>{submitting ? "Checking Out..." : "Check Out"}</span>
            </Button>
          )}
        </CardContent>
      </Card>

      {!focusCheckInOnly ? (
        <>
          {/* Quick Action Cards */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Link href="/homeowner/residents" className="group block">
              <Card className="transition-colors group-hover:border-[#15803D]/50">
                <CardContent className="p-5">
                  <Users className="h-5 w-5 text-[#15803D]" />
                  <p className="mt-3 font-semibold text-[#1F2937]">
                    My Residents ({context.residents.length})
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Manage household information
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/homeowner/logbook" className="group block">
              <Card className="transition-colors group-hover:border-[#15803D]/50">
                <CardContent className="p-5">
                  <UserCheck className="h-5 w-5 text-[#15803D]" />
                  <p className="mt-3 font-bold text-[#111827]">
                    My Logbook ({context.residentLogs.length + context.guestLogs.length})
                  </p>
                  <p className="text-xs font-medium text-[#4B5563]">
                    View personal and guest logs
                  </p>
                </CardContent>
              </Card>
            </Link>
          </div>

          {/* Recent Activity */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Recent activity</CardTitle>
              <Button asChild size="sm" variant="secondary">
                <Link href="/homeowner/logbook">View My Logbook</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {recentItems.length === 0 ? (
                <div className="flex flex-col items-center py-6 text-center text-sm text-[#64748B]">
                  <Clock className="mb-2 h-5 w-5 text-[#94A3B8]" />
                  <span>No recent activity</span>
                </div>
              ) : (
                <ul className="divide-y divide-[#E5E7EB]">
                  {recentItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#111827]">
                          {item.title}
                        </p>
                        <p className="text-xs font-medium text-[#4B5563]">
                          {item.subtitle}
                        </p>
                        <p className="text-[11px] font-medium text-[#6B7280]">
                          {formatPhDateTime(item.timestamp)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          item.status === "checked_in" ? "success" : "neutral"
                        }
                      >
                        {item.status === "checked_in"
                          ? "Checked in"
                          : "Checked out"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
