"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bus,
  Car,
  Clock,
  Footprints,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  MoreHorizontal,
  PawPrint,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeaderHelp } from "@/components/ui/page-header-help";
import { ToastBanner } from "@/components/ui/toast-banner";
import {
  calculateHaversineDistanceKm,
  formatDistanceKm,
} from "@/lib/geo";
import { formatPhDateTime } from "@/lib/time";
import { LOCATION_MESSAGES, PRESENCE_RADIUS_METERS } from "@/lib/geofence";
import { presenceDeviceId, readPresenceLocation } from "@/lib/presence-location-client";
import type { HomeownerPortalContext } from "@/services/homeowner-portal.service";
import type { TransportMode } from "@/types/database";
import { accompanyingGuestsSchema, MAX_ACCOMPANYING_GUESTS } from "@/validations/guest";

const emptyGuest = { firstName: "", lastName: "", mobileNumber: "" };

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
  const [selectedResidentIds, setSelectedResidentIds] = React.useState<
    string[]
  >([]);
  const [selectedPetIds, setSelectedPetIds] = React.useState<string[]>([]);
  const [hasGuests, setHasGuests] = React.useState(false);
  const [guestDrafts, setGuestDrafts] = React.useState<
    Array<{ firstName: string; lastName: string; mobileNumber: string }>
  >([emptyGuest]);
  const [transportMode, setTransportMode] =
    React.useState<TransportMode>("walking");
  const [transportOther, setTransportOther] = React.useState("");
  const [selectedVehicleId, setSelectedVehicleId] = React.useState<string>("");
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
    const primaryEligible = candidates.find(
      (r) => r.id === context.primaryResidentId,
    );
    setSelectedResidentIds([primaryEligible ? primaryEligible.id : candidates[0].id]);
    setSelectedPetIds([]);
    setHasGuests(false);
    setGuestDrafts([emptyGuest]);
    if (context.vehicles.length > 0) {
      setTransportMode("registered_vehicle");
      setSelectedVehicleId(context.vehicles[0].id);
    } else {
      setTransportMode("walking");
      setSelectedVehicleId("");
    }
    setTransportOther("");
    setDialogAction(action);
    void requestDeviceCoordinates();
  }

  function toggleResidentSelection(id: string) {
    setSelectedResidentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function togglePetSelection(id: string) {
    setSelectedPetIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function updateGuest(index: number, field: keyof typeof emptyGuest, value: string) {
    setGuestDrafts((drafts) => drafts.map((guest, i) =>
      i === index ? { ...guest, [field]: value } : guest,
    ));
  }

  async function requestDeviceCoordinates() {
    setLiveDistanceKm(null);
    setLocationNotice("Detecting your location…");
    const reading = await readPresenceLocation();
    setLocationBlocked(!reading);
    if (!reading) {
      setLocationNotice(LOCATION_MESSAGES.unavailable);
      return null;
    }
    if (context.referenceLocation) {
      setLiveDistanceKm(calculateHaversineDistanceKm(reading, context.referenceLocation));
    }
    setLocationNotice(`Location detected (accuracy ±${Math.round(reading.accuracyMeters)} m).`);
    return reading;
  }

  async function handleConfirmDialog(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialogAction) return;

    if (selectedResidentIds.length === 0) {
      setFeedback({
        type: "error",
        text: "Select at least one household member.",
      });
      return;
    }
    if (transportMode === "registered_vehicle" && !selectedVehicleId) {
      setFeedback({
        type: "error",
        text: "Select a registered vehicle.",
      });
      return;
    }
    if (transportMode === "other" && !transportOther.trim()) {
      setFeedback({
        type: "error",
        text: "Specify the mode of transport.",
      });
      return;
    }

    const guests = dialogAction === "check_in" && hasGuests
      ? accompanyingGuestsSchema.safeParse(guestDrafts)
      : undefined;
    if (guests && !guests.success) {
      setFeedback({ type: "error", text: guests.error.issues[0].message });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const coords = await requestDeviceCoordinates();
      if (!coords) {
        setFeedback({
          type: "error",
          text: LOCATION_MESSAGES.unavailable,
        });
        setDialogAction(null);
        return;
      }

      const response = await fetch("/api/homeowner/check-in-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: dialogAction,
          residentIds: selectedResidentIds,
          petIds: selectedPetIds,
          guests: guests?.data,
          transportMode,
          transportOther:
            transportMode === "other" ? transportOther.trim() : undefined,
          vehicleId:
            transportMode === "registered_vehicle" ? selectedVehicleId : null,
          coordinates: coords,
          deviceId: presenceDeviceId(),
        }),
      });
      const payload = (await response.json()) as {
        data?: {
          message: string;
          residentId: string;
          residentIds?: string[];
          residentName: string;
          distanceKm: number;
          formattedDistance: string;
          isFarAway: boolean;
          distanceSummary: string;
          action: "check_in" | "check_out";
        };
        error?: string;
        distanceMeters?: number | null;
      };

      if (!response.ok || !payload.data) {
        if (typeof payload.distanceMeters === "number") setLiveDistanceKm(payload.distanceMeters / 1000);
        setLocationNotice(payload.error ?? "Unable to check your location.");
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to record transaction.",
        });
        return;
      }

      const affectedIds = payload.data.residentIds ?? [payload.data.residentId];
      setLiveDistanceKm(payload.data.distanceKm);
      setLocationNotice(LOCATION_MESSAGES.within);
      if (payload.data.action === "check_in") {
        setCheckedInIds((prev) => Array.from(new Set([...prev, ...affectedIds])));
      } else {
        const removed = new Set(affectedIds);
        setCheckedInIds((prev) => prev.filter((id) => !removed.has(id)));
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
  const radiusKm = PRESENCE_RADIUS_METERS / 1000;
  const distanceDisplay =
    liveDistanceKm !== null
      ? `${(liveDistanceKm * 1000).toFixed(1)} m`
      : "Waiting for location";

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
      subtitle: `Checked in · ${l.recording_method === "guard_assisted" ? "Guard device: " : ""}${inDistText}`,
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
        subtitle: `Checked out · ${l.check_out_recording_method === "guard_assisted" ? "Guard device: " : ""}${outDistText}`,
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
              <MapPin
                className={`h-5 w-5 ${
                  liveDistanceKm !== null && liveDistanceKm > radiusKm
                    ? "text-[#DC2626]"
                    : "text-[#15803D]"
                }`}
                aria-hidden="true"
              />
              <span
                className={`text-2xl font-semibold ${
                  liveDistanceKm !== null
                    ? liveDistanceKm > radiusKm
                      ? "text-[#DC2626]"
                      : "text-[#15803D]"
                    : "text-[#1F2937]"
                }`}
              >
                {distanceDisplay}
              </span>
            </div>
            <p className="text-xs text-[#64748B]">
              {context.referenceLocation?.name ?? "No reference location set"} · Allowed radius: {PRESENCE_RADIUS_METERS} m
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
                  ? "flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEE2E2]/80 p-3.5 text-xs font-bold text-[#991B1B]"
                  : "flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#DCFCE7]/80 p-3.5 text-xs font-bold text-[#15803D]"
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

      {/* Group Check-In / Check-Out Dialog */}
      {dialogAction ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="household-action-title"
        >
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h2
                  id="household-action-title"
                  className="text-lg font-bold text-[#111827]"
                >
                  {dialogAction === "check_in" ? "Check In" : "Check Out"}
                </h2>
                <p className="text-xs font-medium text-[#64748B]">
                  {dialogAction === "check_in"
                    ? "Complete your entry information."
                    : "Complete your exit information."}
                </p>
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

            <form
              onSubmit={handleConfirmDialog}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                {/* Summary header */}
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F8F6] px-4 py-3">
                  <p className="text-sm font-bold text-[#1F2937]">
                    {context.homeownerName}
                  </p>
                  <p className="text-xs font-medium text-[#475569]">
                    Building {context.buildingNo} · Unit {context.unitNo}
                  </p>
                  <p
                    className={`mt-1 flex items-center gap-1.5 text-xs font-semibold ${
                      liveDistanceKm !== null
                        ? liveDistanceKm > radiusKm
                          ? "text-[#DC2626]"
                          : "text-[#15803D]"
                        : "text-[#DC2626]"
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {distanceDisplay}
                    </span>
                  </p>
                </div>

                {/* Accompanying residents */}
                <div className="space-y-2 border-b border-[#E5E7EB] pb-4">
                  <div>
                    <p className="text-sm font-bold text-[#1F2937]">
                      Who is with you? <span className="text-[#DC2626]">*</span>
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {dialogAction === "check_in"
                        ? "Select each resident checking in. Each person receives a separate logbook record."
                        : "Select each resident checking out. Unselected residents remain checked in."}
                    </p>
                  </div>
                  <div className="space-y-2 pt-1">
                    {activeResidents.map((member) => {
                      const isCheckedIn = checkedInSet.has(member.id);
                      const isEligible =
                        dialogAction === "check_in" ? !isCheckedIn : isCheckedIn;
                      const isSelected = selectedResidentIds.includes(member.id);
                      return (
                        <label
                          key={member.id}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                            !isEligible
                              ? "cursor-not-allowed border-[#E5E7EB] bg-[#F8FAFC] opacity-60"
                              : isSelected
                                ? "border-[#15803D] bg-[#DCFCE7]/35"
                                : "border-[#E5E7EB] bg-white hover:bg-[#F5F8F6]"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={!isEligible || submitting}
                              onChange={() => toggleResidentSelection(member.id)}
                              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#15803D]"
                            />
                            <span className="font-medium text-[#1F2937]">
                              {member.fullName}
                              <span className="text-[#64748B]">
                                {" "}
                                — {member.relationship_to_owner}
                              </span>
                            </span>
                          </span>
                          <Badge variant={isCheckedIn ? "success" : "neutral"}>
                            {isCheckedIn ? "Checked In" : "Checked Out"}
                          </Badge>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Accompanying pets */}
                <div className="space-y-2 border-b border-[#E5E7EB] pb-4">
                  <div className="flex items-center gap-1.5">
                    <PawPrint
                      className="h-4 w-4 text-[#15803D]"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-bold text-[#1F2937]">
                      Are you bringing any pets?
                    </p>
                    <span className="text-xs text-[#64748B]">(Optional)</span>
                  </div>
                  {context.pets.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No registered pets in your household profile.
                    </p>
                  ) : (
                    <div className="space-y-2 pt-1">
                      {context.pets.map((pet) => {
                        const isSelected = selectedPetIds.includes(pet.id);
                        return (
                          <label
                            key={pet.id}
                            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                              isSelected
                                ? "border-[#15803D] bg-[#DCFCE7]/35"
                                : "border-[#E5E7EB] bg-white hover:bg-[#F5F8F6]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={submitting}
                              onChange={() => togglePetSelection(pet.id)}
                              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#15803D]"
                            />
                            <span className="font-medium text-[#1F2937]">
                              {pet.pet_name}
                              <span className="text-[#64748B]">
                                {" "}
                                — {pet.pet_type}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Accompanying guests (check-in only) */}
                {dialogAction === "check_in" ? (
                  <div className="space-y-2 border-b border-[#E5E7EB] pb-4">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={hasGuests}
                        disabled={submitting}
                        onChange={(e) => setHasGuests(e.target.checked)}
                        className="h-4 w-4 rounded border-[#CBD5E1] accent-[#15803D]"
                      />
                      <span className="text-sm font-bold text-[#1F2937]">
                        Do you have a guest with you?
                      </span>
                    </label>
                    {hasGuests ? (
                      <div className="space-y-3 pt-1">
                        <p className="text-xs text-[#64748B]">
                          Your guests will check in with you. The guard records their check-out.
                        </p>
                        {guestDrafts.map((g, idx) => (
                          <div
                            key={idx}
                            className="grid gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 sm:grid-cols-3"
                          >
                            <Input
                              aria-label={`Guest ${idx + 1} first name`}
                              placeholder="First name *"
                              required
                              maxLength={80}
                              disabled={submitting}
                              value={g.firstName}
                              onChange={(e) => updateGuest(idx, "firstName", e.target.value)}
                            />
                            <Input
                              aria-label={`Guest ${idx + 1} last name`}
                              placeholder="Last name *"
                              required
                              maxLength={80}
                              disabled={submitting}
                              value={g.lastName}
                              onChange={(e) => updateGuest(idx, "lastName", e.target.value)}
                            />
                            <Input
                              aria-label={`Guest ${idx + 1} contact number (optional)`}
                              inputMode="numeric"
                              placeholder="Contact no."
                              maxLength={15}
                              disabled={submitting}
                              value={g.mobileNumber}
                              onChange={(e) => updateGuest(idx, "mobileNumber", e.target.value.replace(/\D/g, ""))}
                            />
                            {guestDrafts.length > 1 ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={submitting}
                                className="justify-self-start sm:col-span-3"
                                onClick={() => setGuestDrafts((drafts) => drafts.filter((_, i) => i !== idx))}
                              >
                                Remove guest {idx + 1}
                              </Button>
                            ) : null}
                          </div>
                        ))}
                        {guestDrafts.length < MAX_ACCOMPANYING_GUESTS ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={submitting}
                            onClick={() => setGuestDrafts((drafts) => [...drafts, emptyGuest])}
                          >
                            + Add another guest
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Mode of transport */}
                <div className="space-y-3">
                  <p className="text-sm font-bold text-[#1F2937]">
                    Mode of transport <span className="text-[#DC2626]">*</span>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          value: "registered_vehicle",
                          label: "Registered Vehicle",
                          Icon: Car,
                        },
                        {
                          value: "public_transport",
                          label: "Public Transport",
                          Icon: Bus,
                        },
                        {
                          value: "walking",
                          label: "Walking",
                          Icon: Footprints,
                        },
                        {
                          value: "other",
                          label: "Other",
                          Icon: MoreHorizontal,
                        },
                      ] as const
                    ).map(({ value, label, Icon }) => {
                      const disabled =
                        value === "registered_vehicle" &&
                        context.vehicles.length === 0;
                      const active = transportMode === value;
                      return (
                        <label
                          key={value}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                            disabled
                              ? "cursor-not-allowed border-[#E5E7EB] bg-[#F8FAFC] opacity-55"
                              : active
                                ? "border-[#15803D] bg-[#DCFCE7]/40 text-[#166534]"
                                : "border-[#E5E7EB] bg-white text-[#1F2937] hover:bg-[#F5F8F6]"
                          }`}
                        >
                          <input
                            type="radio"
                            name="homeowner-transport-mode"
                            value={value}
                            checked={active}
                            disabled={disabled || submitting}
                            onChange={() => {
                              setTransportMode(value);
                              if (
                                value === "registered_vehicle" &&
                                !selectedVehicleId &&
                                context.vehicles[0]
                              ) {
                                setSelectedVehicleId(context.vehicles[0].id);
                              }
                            }}
                            className="h-4 w-4 accent-[#15803D]"
                          />
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </div>

                  {transportMode === "registered_vehicle" ? (
                    <div className="space-y-1.5 pt-1">
                      <Label htmlFor="homeowner-vehicle-select" required>
                        Select vehicle
                      </Label>
                      <select
                        id="homeowner-vehicle-select"
                        value={selectedVehicleId}
                        onChange={(e) => setSelectedVehicleId(e.target.value)}
                        required
                        className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827]"
                      >
                        <option value="">Select a vehicle...</option>
                        {context.vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {(v.make_model || v.vehicle_type)} — {v.plate_number}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  {transportMode === "other" ? (
                    <div className="space-y-1.5 pt-1">
                      <Label htmlFor="homeowner-transport-other" required>
                        Specify transport
                      </Label>
                      <Input
                        id="homeowner-transport-other"
                        value={transportOther}
                        onChange={(e) => setTransportOther(e.target.value)}
                        placeholder="Bicycle, tricycle, delivery van..."
                        required
                      />
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Sticky footer */}
              <div className="space-y-3 border-t border-[#E5E7EB] bg-[#F8FAFC] px-5 py-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#64748B]">
                    {dialogAction === "check_in"
                      ? "Total persons checking in"
                      : "Total persons checking out"}
                  </span>
                  <span className="font-bold text-[#111827]">
                    {selectedResidentIds.length + (dialogAction === "check_in" && hasGuests ? guestDrafts.length : 0)}
                  </span>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="h-12 w-full text-sm font-bold"
                  disabled={submitting || selectedResidentIds.length === 0}
                >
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
                        ? "Recording Check-In..."
                        : "Recording Check-Out..."
                      : dialogAction === "check_in"
                        ? "Confirm Check-In"
                        : "Confirm Check-Out"}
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
