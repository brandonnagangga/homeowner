"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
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
import { ToastBanner } from "@/components/ui/toast-banner";
import {
  calculateHaversineDistanceKm,
  formatDistanceKm,
} from "@/lib/geo";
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
  const [locationNotice, setLocationNotice] = React.useState<string>(
    "Location is requested only when you select Check In or Check Out. Distance is recorded for monitoring only.",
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
      setLocationNotice("Location unavailable on this browser. Continuing transaction.");
      return null;
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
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
          setLocationNotice(
            "Location permission denied or unavailable. Transaction will record location as unavailable.",
          );
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 6000 },
      );
    });
  }

  async function handleAction(action: "check_in" | "check_out") {
    setSubmitting(true);
    setFeedback(null);

    try {
      const coords = await requestDeviceCoordinates();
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
      setFeedback({
        type: "success",
        text: `${payload.data.message} Recorded distance: ${payload.data.formattedDistance}.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSubmitting(false);
    }
  }

  const distanceDisplay =
    liveDistanceKm !== null
      ? formatDistanceKm(liveDistanceKm)
      : context.lastDistanceLabel;

  const recentItems = [
    ...context.residentLogs.slice(0, 4).map((l) => ({
      id: l.id,
      title: l.snapshot_resident_name,
      subtitle:
        l.entry_status === "checked_in"
          ? `Checked in · ${formatDistanceKm(l.check_in_distance_km)}`
          : `Checked out · ${formatDistanceKm(l.check_out_distance_km)}`,
      status: l.entry_status,
      timestamp: l.check_out_at ?? l.check_in_at,
    })),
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
      <div>
        <p className="text-xs font-medium text-[#15803D]">
          Building {context.buildingNo} · Unit {context.unitNo}
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
          {focusCheckInOnly ? "Check In / Check Out" : `Welcome, ${firstName}!`}
        </h2>
        <p className="text-sm text-[#64748B]">
          Manage your entry, exit, household residents, and guests.
        </p>
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Main Status & Self-Service Check-In/Out Card (matches screenshot #2) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-[#E5E7EB] pb-4">
          <CardTitle className="text-sm font-medium text-[#64748B]">
            Current status
          </CardTitle>
          <Badge variant={entryStatus === "checked_in" ? "success" : "neutral"}>
            {entryStatus === "checked_in" ? "Checked in" : "Checked out"}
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

          <p className="rounded-lg bg-[#F5F8F6] px-3 py-2 text-xs text-[#64748B]">
            Your distance does not restrict check-in or check-out.{" "}
            {locationNotice}
          </p>

          {entryStatus === "checked_out" ? (
            <Button
              type="button"
              size="lg"
              className="w-full"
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
              className="w-full"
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

            <Link href="/homeowner/guests" className="group block">
              <Card className="transition-colors group-hover:border-[#15803D]/50">
                <CardContent className="p-5">
                  <UserCheck className="h-5 w-5 text-[#15803D]" />
                  <p className="mt-3 font-bold text-[#111827]">
                    My Guests ({context.guestVisits.length})
                  </p>
                  <p className="text-xs font-medium text-[#4B5563]">
                    Pre-register and view guests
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
                        <p className="text-sm font-medium text-[#1F2937]">
                          {item.title}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {item.subtitle}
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
