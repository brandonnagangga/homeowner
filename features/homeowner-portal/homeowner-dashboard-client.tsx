"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Clock,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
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
  const [checkedInIds, setCheckedInIds] = React.useState<string[]>(
    context.checkedInResidentIds,
  );
  const [dialogAction, setDialogAction] = React.useState<
    "check_in" | "check_out" | null
  >(null);
  const [selectedResidentId, setSelectedResidentId] = React.useState<string>("");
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
  const activeResidents = context.residents.filter((r) => r.status === "active");
  const checkedInSet = new Set(checkedInIds);
  const eligibleForCheckIn = activeResidents.filter(
    (r) => !checkedInSet.has(r.id),
  );
  const eligibleForCheckOut = activeResidents.filter((r) =>
    checkedInSet.has(r.id),
  );

  function openActionDialog(action: "check_in" | "check_out") {
    const candidates =
      action === "check_in" ? eligibleForCheckIn : eligibleForCheckOut;
    if (candidates.length === 0) {
      setFeedback({
        type: "error",
        text:
          action === "check_in"
            ? "All household members are already checked in."
            : "No household member is currently checked in.",
      });
      return;
    }
    setSelectedResidentId(candidates[0].id);
    setDialogAction(action);
  }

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

  async function handleConfirmDialog(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialogAction || !selectedResidentId) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const coords = await requestDeviceCoordinates();
      if (!coords) {
        setFeedback({
          type: "error",
          text: "Turn on location access to check in or check out. Ask a guard for assistance if your device cannot share its location.",
        });
        setDialogAction(null);
        return;
      }

      const response = await fetch("/api/homeowner/check-in-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: dialogAction,
          residentId: selectedResidentId,
          coordinates: coords,
        }),
      });
      const payload = (await response.json()) as {
        data?: {
          message: string;
          residentId: string;
          residentName: string;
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

      if (payload.data.action === "check_in") {
        setCheckedInIds((prev) =>
          prev.includes(payload.data!.residentId)
            ? prev
            : [...prev, payload.data!.residentId],
        );
      } else {
        setCheckedInIds((prev) =>
          prev.filter((id) => id !== payload.data!.residentId),
        );
      }

      setLastDistanceBanner({
        isFarAway: payload.data.isFarAway,
        summary: payload.data.distanceSummary,
      });
      setFeedback({
        type: "success",
        text: payload.data.message,
      });
      setDialogAction(null);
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

  // Show BOTH Check-In and Check-Out events clearly in Recent Activity
  const recentItems: Array<{
    id: string;
    title: string;
    subtitle: string;
    status: "checked_in" | "checked_out";
    timestamp: string;
  }> = [];

  for (const l of context.residentLogs.slice(0, 6)) {
    const refLocName = l.snapshot_reference_location ?? refName;
    const inDistText =
      l.check_in_distance_km !== null
        ? l.check_in_distance_km > radiusKm
          ? `${formatDistanceKm(l.check_in_distance_km)} far away from ${refLocName}`
          : formatDistanceKm(l.check_in_distance_km)
        : "Location unavailable";

    recentItems.push({
      id: `${l.id}-in`,
      title: l.snapshot_resident_name,
      subtitle: `Checked in · ${inDistText}`,
      status: "checked_in",
      timestamp: l.check_in_at,
    });

    if (l.check_out_at) {
      const outDistText =
        l.check_out_distance_km !== null
          ? l.check_out_distance_km > radiusKm
            ? `${formatDistanceKm(l.check_out_distance_km)} far away from ${refLocName}`
            : formatDistanceKm(l.check_out_distance_km)
          : "Location unavailable";

      recentItems.push({
        id: `${l.id}-out`,
        title: l.snapshot_resident_name,
        subtitle: `Checked out · ${outDistText}`,
        status: "checked_out",
        timestamp: l.check_out_at,
      });
    }
  }

  for (const g of context.guestLogs.slice(0, 4)) {
    recentItems.push({
      id: `${g.id}-in`,
      title: `${g.snapshot_guest_name} (Guest)`,
      subtitle: `Guest checked in · Host: ${g.snapshot_host_resident_name}`,
      status: "checked_in",
      timestamp: g.check_in_at,
    });
    if (g.check_out_at) {
      recentItems.push({
        id: `${g.id}-out`,
        title: `${g.snapshot_guest_name} (Guest)`,
        subtitle: `Guest checked out · Host: ${g.snapshot_host_resident_name}`,
        status: "checked_out",
        timestamp: g.check_out_at,
      });
    }
  }

  recentItems.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const displayedRecent = recentItems.slice(0, 8);

  const dialogCandidates =
    dialogAction === "check_in" ? eligibleForCheckIn : eligibleForCheckOut;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeaderHelp
        eyebrow={`Building ${context.buildingNo} · Unit ${context.unitNo}`}
        title={focusCheckInOnly ? "Check In / Check Out" : `Welcome, ${firstName}!`}
        helpText="Select a household member to check in or check out. Your device location and distance from the reference location are recorded in Philippine Time (PHT)."
      />

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Main Status & Self-Service Check-In/Out Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-[#E5E7EB] pb-4">
          <CardTitle className="text-sm font-medium text-[#64748B]">
            Household status
          </CardTitle>
          <Badge variant={checkedInIds.length > 0 ? "success" : "neutral"}>
            <span
              className={`h-2 w-2 rounded-full ${
                checkedInIds.length > 0
                  ? "animate-pulse bg-[#15803D]"
                  : "bg-[#6B7280]"
              }`}
              aria-hidden="true"
            />
            <span>
              {checkedInIds.length > 0
                ? `${checkedInIds.length} Checked In`
                : "All Checked Out"}
            </span>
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

          <div className="grid gap-3 sm:grid-cols-2">
            <Button
              type="button"
              size="lg"
              className="h-14 w-full text-base font-bold"
              disabled={submitting || eligibleForCheckIn.length === 0}
              onClick={() => openActionDialog("check_in")}
            >
              <LogIn className="h-5 w-5" />
              <span>Check In</span>
            </Button>

            <Button
              type="button"
              size="lg"
              variant="secondary"
              className="h-14 w-full text-base font-bold"
              disabled={submitting || eligibleForCheckOut.length === 0}
              onClick={() => openActionDialog("check_out")}
            >
              <LogOut className="h-5 w-5" />
              <span>Check Out</span>
            </Button>
          </div>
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
                    My Household ({context.residents.length})
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Manage residents, vehicles, and pets
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/homeowner/logbook" className="group block">
              <Card className="transition-colors group-hover:border-[#15803D]/50">
                <CardContent className="p-5">
                  <UserCheck className="h-5 w-5 text-[#15803D]" />
                  <p className="mt-3 font-bold text-[#111827]">
                    My Logbook (
                    {context.residentLogs.length + context.guestLogs.length})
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
              {displayedRecent.length === 0 ? (
                <div className="flex flex-col items-center py-6 text-center text-sm text-[#64748B]">
                  <Clock className="mb-2 h-5 w-5 text-[#94A3B8]" />
                  <span>No recent activity</span>
                </div>
              ) : (
                <ul className="divide-y divide-[#E5E7EB]">
                  {displayedRecent.map((item) => (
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
                          ? "Checked In"
                          : "Checked Out"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {/* Select Household Member Dialog */}
      {dialogAction ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="household-action-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D1D5DB] bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#DCFCE7] text-[#15803D]">
                  {dialogAction === "check_in" ? (
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h2
                    id="household-action-title"
                    className="text-base font-bold text-[#111827]"
                  >
                    {dialogAction === "check_in"
                      ? "Who is checking in?"
                      : "Who is checking out?"}
                  </h2>
                  <p className="text-xs font-medium text-[#4B5563]">
                    Building {context.buildingNo} · Unit {context.unitNo}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setDialogAction(null)}
                disabled={submitting}
                aria-label="Close dialog"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F5F8F6] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDialog} className="space-y-4 p-5">
              <div className="space-y-1.5">
                <Label htmlFor="household-member-select" required>
                  Household Member
                </Label>
                <select
                  id="household-member-select"
                  value={selectedResidentId}
                  onChange={(e) => setSelectedResidentId(e.target.value)}
                  required
                  className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827]"
                >
                  {dialogCandidates.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.fullName} — {member.relationship_to_owner}
                    </option>
                  ))}
                </select>
              </div>

              <p className="rounded-lg bg-[#F5F8F6] px-3 py-2 text-xs font-medium text-[#4B5563]">
                Your device location will be checked when you confirm.
              </p>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setDialogAction(null)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : dialogAction === "check_in" ? (
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {submitting
                      ? dialogAction === "check_in"
                        ? "Checking In..."
                        : "Checking Out..."
                      : dialogAction === "check_in"
                        ? "Confirm Check In"
                        : "Confirm Check Out"}
                  </span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
