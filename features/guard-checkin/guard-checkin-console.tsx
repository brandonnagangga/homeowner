"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Bus,
  Car,
  Footprints,
  Loader2,
  LogIn,
  LogOut,
  MoreHorizontal,
  PawPrint,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeaderHelp } from "@/components/ui/page-header-help";
import { ToastBanner } from "@/components/ui/toast-banner";
import { formatPhDateTime } from "@/lib/time";
import { LOCATION_MESSAGES, PRESENCE_RADIUS_METERS } from "@/lib/geofence";
import { presenceDeviceId, readPresenceLocation } from "@/lib/presence-location-client";
import { HOST_PRESENCE_LABELS, type HostPresence } from "@/lib/occupancy";
import type {
  GuardCheckInOutResult,
  GuardConsoleData,
  GuardGuestEntryItem,
  GuardResidentEntryItem,
} from "@/services/checkin.service";
import type { TransportMode } from "@/types/database";

const VISIT_PURPOSES = [
  "Family Visit",
  "Personal Visit",
  "Delivery",
  "Service or Maintenance",
  "Other",
] as const;

export function GuardCheckInConsole({
  initialData,
}: {
  initialData: GuardConsoleData;
}) {
  const router = useRouter();
  const [data, setData] = React.useState(initialData);
  const [activeTab, setActiveTab] = React.useState<
    "guest_checkin" | "active_guests" | "residents"
  >("guest_checkin");
  const [residentQuery, setResidentQuery] = React.useState("");
  const [guestQuery, setGuestQuery] = React.useState("");
  const [processingId, setProcessingId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [locationNotice, setLocationNotice] = React.useState("Location is checked when you submit.");

  // Guard-assisted resident group modal state
  const [residentModal, setResidentModal] = React.useState<{
    resident: GuardResidentEntryItem;
    action: "check_in" | "check_out";
  } | null>(null);
  const [modalResidentIds, setModalResidentIds] = React.useState<string[]>([]);
  const [modalPetIds, setModalPetIds] = React.useState<string[]>([]);
  const [modalTransportMode, setModalTransportMode] =
    React.useState<TransportMode>("walking");
  const [modalTransportOther, setModalTransportOther] = React.useState("");
  const [modalVehicleId, setModalVehicleId] = React.useState("");
  const [submittingResidentModal, setSubmittingResidentModal] =
    React.useState(false);

  // New guest check-in form
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [suffix, setSuffix] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [knownGuestCode, setKnownGuestCode] = React.useState("");
  const [hostSearch, setHostSearch] = React.useState("");
  const [hostResidentId, setHostResidentId] = React.useState("");
  const [hostDropdownOpen, setHostDropdownOpen] = React.useState(false);
  const [purposeOfVisit, setPurposeOfVisit] =
    React.useState<(typeof VISIT_PURPOSES)[number]>("Personal Visit");
  const [otherPurpose, setOtherPurpose] = React.useState("");
  const [purposeNotes, setPurposeNotes] = React.useState("");
  const [submittingGuest, setSubmittingGuest] = React.useState(false);
  const [hostCheck, setHostCheck] = React.useState<{ id: string; presence?: HostPresence; error?: string }>();

  const selectedHost = data.residents.find((r) => r.id === hostResidentId);
  const hostPresence = hostCheck?.id === hostResidentId ? hostCheck.presence : undefined;
  const hostError = hostCheck?.id === hostResidentId ? hostCheck.error : undefined;

  React.useEffect(() => {
    if (!hostResidentId) return;
    const controller = new AbortController();
    async function readHost() {
      try {
        const result = await fetch("/api/check-in-out?hostResidentId=" + encodeURIComponent(hostResidentId), {
          cache: "no-store", signal: controller.signal,
        });
        const payload = await result.json() as { data?: HostPresence; error?: string };
        if (!controller.signal.aborted) {
          setHostCheck({ id: hostResidentId, presence: result.ok ? payload.data : undefined, error: payload.error });
        }
      } catch {
        if (!controller.signal.aborted) setHostCheck({ id: hostResidentId, error: "Cannot check the host's presence. Select the host again." });
      }
    }
    void readHost();
    const timer = window.setInterval(readHost, 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [hostResidentId]);

  const filteredResidents = data.residents.filter((r) => {
    const q = residentQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      r.fullName.toLowerCase().includes(q) ||
      r.residentCode.toLowerCase().includes(q) ||
      r.buildingNo.toLowerCase().includes(q) ||
      r.unitNo.toLowerCase().includes(q) ||
      `building ${r.buildingNo} unit ${r.unitNo}`.toLowerCase().includes(q)
    );
  });

  const filteredHostOptions = data.residents.filter((r) => {
    const q = hostSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.fullName.toLowerCase().includes(q) ||
      r.buildingNo.toLowerCase().includes(q) ||
      r.unitNo.toLowerCase().includes(q)
    );
  });

  const filteredGuestVisits = data.guestVisits.filter((v) => {
    const q = guestQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      v.guestName.toLowerCase().includes(q) ||
      v.hostResidentName.toLowerCase().includes(q) ||
      v.buildingNo.toLowerCase().includes(q) ||
      v.unitNo.toLowerCase().includes(q) ||
      v.visitCode.toLowerCase().includes(q)
    );
  });

  const checkedInResidentsCount = data.residents.filter(
    (r) => r.entryStatus === "checked_in",
  ).length;
  const checkedInGuestsCount = data.guestVisits.filter(
    (v) => v.entryStatus === "checked_in",
  ).length;

  async function recordGuardAction(body: object): Promise<Response> {
    setLocationNotice("Detecting the guard device location…");
    const coordinates = await readPresenceLocation();
    if (!coordinates) {
      setLocationNotice(LOCATION_MESSAGES.unavailable);
      return Response.json({ error: LOCATION_MESSAGES.unavailable }, { status: 422 });
    }
    try {
      const response = await fetch("/api/check-in-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, coordinates, deviceId: presenceDeviceId() }),
      });
      const payload = await response.clone().json() as {
        data?: GuardCheckInOutResult;
        error?: string;
        distanceMeters?: number | null;
      };
      const distance = payload.data?.distanceMeters ?? payload.distanceMeters;
      const message = response.ok ? LOCATION_MESSAGES.within : payload.error ?? "Unable to check the location.";
      setLocationNotice(typeof distance === "number" ? distance.toFixed(1) + " m. " + message : message);
      return response;
    } catch {
      const message = "Unable to record the transaction. Try again.";
      setLocationNotice(message);
      return Response.json({ error: message }, { status: 503 });
    }
  }

  async function refresh() {
    const res = await fetch("/api/check-in-out");
    if (res.ok) {
      const json = (await res.json()) as { data: GuardConsoleData };
      setData(json.data);
    }
    router.refresh();
  }

  function openResidentModal(
    resident: GuardResidentEntryItem,
    action: "check_in" | "check_out",
  ) {
    const vehicles = resident.homeownerId
      ? (data.householdVehicles[resident.homeownerId] ?? [])
      : [];
    setModalResidentIds([resident.id]);
    setModalPetIds([]);
    if (vehicles.length > 0) {
      setModalTransportMode("registered_vehicle");
      setModalVehicleId(vehicles[0].id);
    } else {
      setModalTransportMode("walking");
      setModalVehicleId("");
    }
    setModalTransportOther("");
    setResidentModal({ resident, action });
  }

  async function handleConfirmResidentModal(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!residentModal) return;

    if (modalResidentIds.length === 0) {
      setFeedback({ type: "error", text: "Select at least one resident." });
      return;
    }
    if (modalTransportMode === "registered_vehicle" && !modalVehicleId) {
      setFeedback({ type: "error", text: "Select a registered vehicle." });
      return;
    }
    if (modalTransportMode === "other" && !modalTransportOther.trim()) {
      setFeedback({ type: "error", text: "Specify the mode of transport." });
      return;
    }

    setSubmittingResidentModal(true);
    setFeedback(null);
    try {
      const res = await recordGuardAction({
        subject: "resident",
        action: residentModal.action,
        residentId: modalResidentIds[0],
        residentIds: modalResidentIds,
        petIds: modalPetIds,
        transportMode: modalTransportMode,
        transportOther:
          modalTransportMode === "other"
            ? modalTransportOther.trim()
            : undefined,
        vehicleId:
          modalTransportMode === "registered_vehicle" ? modalVehicleId : null,
      });
      const payload = (await res.json()) as {
        data?: GuardCheckInOutResult;
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to record resident transaction.",
        });
        return;
      }
      setFeedback({ type: "success", text: payload.data.message });
      setResidentModal(null);
      await refresh();
    } finally {
      setSubmittingResidentModal(false);
    }
  }

  async function handleGuestVisitAction(
    visit: GuardGuestEntryItem,
    action: "check_in" | "check_out",
  ) {
    const guestVisitId = visit.visitId;
    setProcessingId(guestVisitId);
    setFeedback(null);
    try {
      let reviewedHostStatus: HostPresence["status"] | undefined;
      if (action === "check_in") {
        const response = await fetch("/api/check-in-out?hostResidentId=" + encodeURIComponent(visit.hostResidentId), {
          cache: "no-store",
        });
        const result = await response.json() as { data?: HostPresence; error?: string };
        if (!response.ok || !result.data) {
          setFeedback({ type: "error", text: result.error ?? "Cannot check the host's presence. Try again." });
          return;
        }
        const presence = result.data;
        const { default: Swal } = await import("sweetalert2");
        const confirmation = await Swal.fire({
          title: HOST_PRESENCE_LABELS[presence.status],
          text: [
            `${visit.hostResidentName} · Building ${visit.buildingNo} · Unit ${visit.unitNo}`,
            presence.checkInAt ? `Checked in ${formatPhDateTime(presence.checkInAt)}.` : "",
            presence.checkOutAt ? `Checked out ${formatPhDateTime(presence.checkOutAt)}.` : "",
            presence.status !== "inside" ? "Follow the building's visitor admission policy." : "",
          ].filter(Boolean).join(" "),
          icon: presence.status === "inside" ? "info" : "warning",
          showCancelButton: true,
          confirmButtonText: "Check In Guest",
          confirmButtonColor: "#15803D",
          focusCancel: presence.status !== "inside",
        });
        if (!confirmation.isConfirmed) return;
        reviewedHostStatus = presence.status;
      }
      const res = await recordGuardAction({
        subject: "guest_existing",
        action,
        guestVisitId,
        reviewedHostStatus,
      });
      const payload = (await res.json()) as {
        data?: GuardCheckInOutResult;
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to record guest transaction.",
        });
        return;
      }
      setFeedback({ type: "success", text: payload.data.message });
      await refresh();
    } catch {
      setFeedback({ type: "error", text: "Cannot complete the guest transaction. Try again." });
    } finally {
      setProcessingId(null);
    }
  }

  async function handleNewGuestCheckIn(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!hostResidentId) {
      setFeedback({
        type: "error",
        text: "Select the resident that the guest will visit.",
      });
      return;
    }
    if (!hostPresence) {
      setFeedback({ type: "error", text: "Wait until the system checks the host's presence." });
      return;
    }

    setSubmittingGuest(true);
    setFeedback(null);
    try {
      const res = await recordGuardAction({
        subject: "guest_new_checkin",
        action: "check_in",
        firstName,
        middleName,
        lastName,
        suffix,
        mobileNumber,
        hostResidentId,
        knownGuestCode,
        reviewedHostStatus: hostPresence.status,
        purposeOfVisit,
        purposeNotes:
          purposeOfVisit === "Other" && otherPurpose.trim()
            ? purposeNotes.trim()
              ? `${otherPurpose.trim()} — ${purposeNotes.trim()}`
              : otherPurpose.trim()
            : purposeNotes,
      });
      const payload = (await res.json()) as {
        data?: GuardCheckInOutResult;
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to check in guest.",
        });
        return;
      }

      setFirstName("");
      setMiddleName("");
      setLastName("");
      setSuffix("");
      setMobileNumber("");
      setKnownGuestCode("");
      setHostResidentId("");
      setHostSearch("");
      setHostDropdownOpen(false);
      setOtherPurpose("");
      setPurposeNotes("");
      setFeedback({ type: "success", text: payload.data.message });
      await refresh();
    } finally {
      setSubmittingGuest(false);
    }
  }

  return (
    <div className="space-y-6">
      <p role="status" className="text-sm text-muted-foreground">
        Allowed radius: {PRESENCE_RADIUS_METERS} m. {locationNotice}
      </p>
      <PageHeaderHelp
        title="Check In / Check Out"
        helpText="Check in incoming guests by selecting their host resident, or check in residents who do not have a phone. All timestamps are recorded in Philippine Time (PHT)."
        actions={
          <>
            <Badge variant="success">
              Residents Inside: {checkedInResidentsCount}
            </Badge>
            <Badge variant="info">
              Guests Inside: {checkedInGuestsCount}
            </Badge>
          </>
        }
      />

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Three Clear Mode Tabs (3 horizontal clickable cards on mobile, pill bar on desktop) */}
      <div
        role="tablist"
        aria-label="Guard check-in modes"
        className="grid w-full grid-cols-3 gap-2 sm:inline-flex sm:w-auto sm:gap-1.5 sm:rounded-xl sm:border sm:border-[#D1D5DB] sm:bg-white sm:p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "guest_checkin"}
          onClick={() => setActiveTab("guest_checkin")}
          className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center text-xs font-bold shadow-xs transition-all sm:min-h-[44px] sm:flex-row sm:gap-2 sm:rounded-lg sm:border-transparent sm:px-4 sm:py-2 sm:text-sm sm:shadow-none ${
            activeTab === "guest_checkin"
              ? "border-[#15803D] bg-[#15803D] text-white shadow-sm"
              : "border-[#CBD5E1] bg-white text-[#111827] hover:border-[#15803D]/50 hover:bg-[#F5F8F6]"
          }`}
        >
          <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="leading-tight sm:hidden">Check In</span>
          <span className="hidden sm:inline">Check In Guest</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "active_guests"}
          onClick={() => setActiveTab("active_guests")}
          className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center text-xs font-bold shadow-xs transition-all sm:min-h-[44px] sm:flex-row sm:gap-2 sm:rounded-lg sm:border-transparent sm:px-4 sm:py-2 sm:text-sm sm:shadow-none ${
            activeTab === "active_guests"
              ? "border-[#15803D] bg-[#15803D] text-white shadow-sm"
              : "border-[#CBD5E1] bg-white text-[#111827] hover:border-[#15803D]/50 hover:bg-[#F5F8F6]"
          }`}
        >
          <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="leading-tight sm:hidden">
            Guests ({checkedInGuestsCount})
          </span>
          <span className="hidden sm:inline">
            Checked-In Guests ({checkedInGuestsCount})
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "residents"}
          onClick={() => setActiveTab("residents")}
          className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center text-xs font-bold shadow-xs transition-all sm:min-h-[44px] sm:flex-row sm:gap-2 sm:rounded-lg sm:border-transparent sm:px-4 sm:py-2 sm:text-sm sm:shadow-none ${
            activeTab === "residents"
              ? "border-[#15803D] bg-[#15803D] text-white shadow-sm"
              : "border-[#CBD5E1] bg-white text-[#111827] hover:border-[#15803D]/50 hover:bg-[#F5F8F6]"
          }`}
        >
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="leading-tight sm:hidden">
            Residents ({data.residents.length})
          </span>
          <span className="hidden sm:inline">
            Residents ({data.residents.length})
          </span>
        </button>
      </div>

      {/* TAB 1: Guard-Assisted Residents */}
      {activeTab === "residents" ? (
        <Card>
          <CardHeader>
            <CardTitle>Resident Check In / Check Out</CardTitle>
            <CardDescription>
              Search by resident name, building number, or unit number to record
              entry or exit for residents without a phone.
            </CardDescription>
            <div className="relative pt-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4B5563]" />
              <Input
                value={residentQuery}
                onChange={(e) => setResidentQuery(e.target.value)}
                placeholder="Search by name, building number, or unit number..."
                className="pl-10"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {filteredResidents.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Users}
                  title="No matching residents found"
                  description="Check the name, building number, or unit number, or register the resident first."
                />
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {filteredResidents.map((resident) => {
                  const isInside = resident.entryStatus === "checked_in";
                  const isBusy = processingId === resident.id;
                  return (
                    <div
                      key={resident.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-base font-bold text-[#111827]">
                            {resident.fullName}
                          </p>
                          <Badge variant={isInside ? "success" : "neutral"}>
                            {isInside ? "Checked In" : "Not Checked In"}
                          </Badge>
                        </div>
                        <p className="text-xs font-semibold text-[#4B5563]">
                          {resident.residentCode} · Building{" "}
                          {resident.buildingNo} · Unit {resident.unitNo}
                        </p>
                        {isInside && resident.openCheckInAt ? (
                          <p className="text-xs font-medium text-[#15803D]">
                            Checked in at{" "}
                            {formatPhDateTime(resident.openCheckInAt)}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {isInside ? (
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() =>
                              openResidentModal(resident, "check_out")
                            }
                            className="w-full sm:w-auto"
                          >
                            <LogOut className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {isBusy ? "Recording..." : "Check Out"}
                            </span>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              openResidentModal(resident, "check_in")
                            }
                            className="w-full sm:w-auto"
                          >
                            <LogIn className="h-4 w-4" aria-hidden="true" />
                            <span>{isBusy ? "Recording..." : "Check In"}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* TAB 1: Register & Check In a New Guest */}
      {activeTab === "guest_checkin" ? (
        <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-[#15803D]">
                <UserPlus className="h-5 w-5" aria-hidden="true" />
                <CardTitle>Check In a Guest</CardTitle>
              </div>
              <CardDescription>
                Enter the guest information and select the host resident. The
                building and unit fill in automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleNewGuestCheckIn} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="known-guest-id">Existing Guest ID (Optional)</Label>
                  <Input id="known-guest-id" value={knownGuestCode} onChange={event => setKnownGuestCode(event.target.value)} />
                </div>
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="g-first" required>
                      First Name
                    </Label>
                    <Input
                      id="g-first"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="g-middle">Middle Name</Label>
                    <Input
                      id="g-middle"
                      value={middleName}
                      onChange={(e) => setMiddleName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="g-last" required>
                      Last Name
                    </Label>
                    <Input
                      id="g-last"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="g-suffix">Suffix</Label>
                    <Input
                      id="g-suffix"
                      placeholder="Jr., Sr."
                      value={suffix}
                      onChange={(e) => setSuffix(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="g-mobile">Contact Number</Label>
                    <Input
                      id="g-mobile"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={15}
                      placeholder="09XXXXXXXXX (numbers only)"
                      value={mobileNumber}
                      onChange={(e) =>
                        setMobileNumber(e.target.value.replace(/\D/g, ""))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="g-purpose" required>
                      Purpose of Visit
                    </Label>
                    <select
                      id="g-purpose"
                      value={purposeOfVisit}
                      onChange={(e) =>
                        setPurposeOfVisit(
                          e.target.value as (typeof VISIT_PURPOSES)[number],
                        )
                      }
                      className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827]"
                    >
                      {VISIT_PURPOSES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {purposeOfVisit === "Other" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="g-purpose-other" required>
                      Please Specify Purpose
                    </Label>
                    <Input
                      id="g-purpose-other"
                      placeholder="Specify the purpose of visit"
                      value={otherPurpose}
                      onChange={(e) => setOtherPurpose(e.target.value)}
                      required
                    />
                  </div>
                ) : null}

                {/* Host Resident Live Search + Auto Building & Unit */}
                <div className="space-y-2 rounded-xl border border-[#D1D5DB] bg-[#F5F8F6] p-4">
                  <Label htmlFor="g-host-search" required>
                    Host Resident (Visiting)
                  </Label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4B5563]"
                      aria-hidden="true"
                    />
                    <Input
                      id="g-host-search"
                      autoComplete="off"
                      value={hostSearch}
                      onFocus={() => setHostDropdownOpen(true)}
                      onBlur={() => {
                        window.setTimeout(() => setHostDropdownOpen(false), 180);
                      }}
                      onChange={(e) => {
                        setHostSearch(e.target.value);
                        setHostResidentId("");
                        setHostDropdownOpen(true);
                      }}
                      placeholder="Type resident name, building, or unit..."
                      className="bg-white pr-10 pl-10"
                    />
                    {hostSearch || hostResidentId ? (
                      <button
                        type="button"
                        aria-label="Clear selected host resident"
                        onClick={() => {
                          setHostSearch("");
                          setHostResidentId("");
                          setHostDropdownOpen(true);
                        }}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#4B5563] hover:bg-[#F5F8F6] hover:text-[#111827]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : null}

                    {hostDropdownOpen ? (
                      <div
                        role="listbox"
                        aria-label="Matching host residents"
                        className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white shadow-lg"
                      >
                        {filteredHostOptions.length === 0 ? (
                          <p className="px-4 py-3 text-xs font-medium text-[#64748B]">
                            No matching resident found.
                          </p>
                        ) : (
                          filteredHostOptions.map((r) => {
                            const isSelected = r.id === hostResidentId;
                            return (
                              <button
                                key={r.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setHostResidentId(r.id);
                                  setHostSearch(
                                    `${r.fullName} — Building ${r.buildingNo} · Unit ${r.unitNo}`,
                                  );
                                  setHostDropdownOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2 border-b border-[#F1F5F9] px-4 py-3 text-left text-sm transition-colors last:border-b-0 ${
                                  isSelected
                                    ? "bg-[#DCFCE7] font-bold text-[#15803D]"
                                    : "text-[#111827] hover:bg-[#F5F8F6]"
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-bold">
                                    {r.fullName}
                                  </p>
                                  <p className="text-xs font-medium text-[#4B5563]">
                                    Building {r.buildingNo} · Unit {r.unitNo}
                                  </p>
                                </div>
                                <span className="shrink-0 font-mono text-[11px] font-semibold text-[#64748B]">
                                  {r.residentCode}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    ) : null}
                  </div>

                  {selectedHost ? (
                    <div role="status" className="space-y-1 rounded-lg border p-3 text-sm">
                      <p className="font-semibold">{selectedHost.fullName}</p>
                      <p className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Building {selectedHost.buildingNo} · Unit {selectedHost.unitNo}
                      </p>
                      {hostPresence ? (
                        <>
                          <Badge variant={hostPresence.status === "inside" ? "success" : "warning"}>
                            {HOST_PRESENCE_LABELS[hostPresence.status]}
                          </Badge>
                          {hostPresence.checkInAt && <p>Check-in: {formatPhDateTime(hostPresence.checkInAt)}</p>}
                          {hostPresence.checkOutAt && <p>Check-out: {formatPhDateTime(hostPresence.checkOutAt)}</p>}
                          {hostPresence.status !== "inside" && <p className="text-amber-800">The host is not inside. Follow the visitor admission rules.</p>}
                        </>
                      ) : <p>{hostError ?? "Checking the host's presence…"}</p>}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="g-notes">Notes (Optional)</Label>
                  <Input
                    id="g-notes"
                    placeholder="Optional visit note"
                    value={purposeNotes}
                    onChange={(e) => setPurposeNotes(e.target.value)}
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submittingGuest || !hostPresence}
                  className="w-full sm:w-auto"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submittingGuest
                      ? "Recording Guest Check-In..."
                      : "Register and Check In Guest"}
                  </span>
                </Button>
              </form>
            </CardContent>
          </Card>
      ) : null}

      {/* TAB 2: Checked-In & Expected Guests */}
      {activeTab === "active_guests" ? (
          <Card>
            <CardHeader>
              <CardTitle>Active & Expected Guests</CardTitle>
              <CardDescription>
                Search existing guests by name, host resident, building, or unit
                to record check-in or check-out.
              </CardDescription>
              <div className="relative pt-2">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4B5563]" />
                <Input
                  value={guestQuery}
                  onChange={(e) => setGuestQuery(e.target.value)}
                  placeholder="Search guest name, host resident, building, or unit..."
                  className="pl-10"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {filteredGuestVisits.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={UserCheck}
                    title="No active or expected guests"
                    description="Guests checked in above or pre-registered by homeowners will appear here."
                  />
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB]">
                  {filteredGuestVisits.map((visit) => {
                    const isInside = visit.entryStatus === "checked_in";
                    const isBusy = processingId === visit.visitId;
                    return (
                      <div
                        key={visit.visitId}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-base font-bold text-[#111827]">
                              {visit.guestName}
                            </p>
                            <Badge variant={isInside ? "success" : "info"}>
                              {isInside ? "Checked In" : "Expected"}
                            </Badge>
                          </div>
                          <p className="text-xs font-semibold text-[#4B5563]">
                            Host: {visit.hostResidentName} · Building{" "}
                            {visit.buildingNo} · Unit {visit.unitNo}
                          </p>
                          <p className="text-xs font-medium text-[#4B5563]">
                            Purpose: {visit.purposeOfVisit}
                            {visit.openCheckInAt
                              ? ` · Checked in ${formatPhDateTime(visit.openCheckInAt)}`
                              : ""}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {isInside ? (
                            <Button
                              type="button"
                              variant="secondary"
                              disabled={isBusy}
                              onClick={() =>
                                handleGuestVisitAction(
                                  visit,
                                  "check_out",
                                )
                              }
                              className="w-full sm:w-auto"
                            >
                              <LogOut className="h-4 w-4" aria-hidden="true" />
                              <span>
                                {isBusy ? "Recording..." : "Check Out"}
                              </span>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleGuestVisitAction(
                                  visit,
                                  "check_in",
                                )
                              }
                              className="w-full sm:w-auto"
                            >
                              <LogIn className="h-4 w-4" aria-hidden="true" />
                              <span>
                                {isBusy ? "Recording..." : "Check In"}
                              </span>
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
      ) : null}

      {/* Guard-Assisted Group Resident Check-In / Check-Out Modal */}
      {residentModal
        ? (() => {
            const hId = residentModal.resident.homeownerId;
            const householdMembers = hId
              ? data.residents.filter((r) => r.homeownerId === hId)
              : [residentModal.resident];
            const householdPets = hId ? (data.householdPets[hId] ?? []) : [];
            const householdVehicles = hId
              ? (data.householdVehicles[hId] ?? [])
              : [];
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
                role="dialog"
                aria-modal="true"
                aria-labelledby="guard-resident-modal-title"
              >
                <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
                  <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
                    <div>
                      <h2
                        id="guard-resident-modal-title"
                        className="text-lg font-bold text-[#111827]"
                      >
                        {residentModal.action === "check_in"
                          ? "Guard-Assisted Check In"
                          : "Guard-Assisted Check Out"}
                      </h2>
                      <p className="text-xs font-medium text-[#64748B]">
                        Building {residentModal.resident.buildingNo} · Unit{" "}
                        {residentModal.resident.unitNo}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        !submittingResidentModal && setResidentModal(null)
                      }
                      disabled={submittingResidentModal}
                      aria-label="Close modal"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F5F8F6] hover:text-[#111827]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <form
                    onSubmit={handleConfirmResidentModal}
                    className="flex flex-1 flex-col overflow-hidden"
                  >
                    <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                      {/* Household residents */}
                      <div className="space-y-2 border-b border-[#E5E7EB] pb-4">
                        <p className="text-sm font-bold text-[#1F2937]">
                          Select residents <span className="text-[#DC2626]">*</span>
                        </p>
                        <p className="text-xs text-[#64748B]">
                          Each selected resident receives a separate logbook record.
                        </p>
                        <div className="space-y-2 pt-1">
                          {householdMembers.map((member) => {
                            const isInside = member.entryStatus === "checked_in";
                            const isEligible =
                              residentModal.action === "check_in"
                                ? !isInside
                                : isInside;
                            const isSelected = modalResidentIds.includes(member.id);
                            return (
                              <label
                                key={member.id}
                                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm ${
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
                                    disabled={!isEligible || submittingResidentModal}
                                    onChange={() =>
                                      setModalResidentIds((prev) =>
                                        prev.includes(member.id)
                                          ? prev.filter((id) => id !== member.id)
                                          : [...prev, member.id],
                                      )
                                    }
                                    className="h-4 w-4 rounded accent-[#15803D]"
                                  />
                                  <span className="font-medium text-[#1F2937]">
                                    {member.fullName}
                                    <span className="text-[#64748B]">
                                      {" "}
                                      — {member.relationshipToOwner}
                                    </span>
                                  </span>
                                </span>
                                <Badge variant={isInside ? "success" : "neutral"}>
                                  {isInside ? "Checked In" : "Checked Out"}
                                </Badge>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Pets */}
                      <div className="space-y-2 border-b border-[#E5E7EB] pb-4">
                        <div className="flex items-center gap-1.5">
                          <PawPrint className="h-4 w-4 text-[#15803D]" />
                          <p className="text-sm font-bold text-[#1F2937]">
                            Accompanying pets
                          </p>
                          <span className="text-xs text-[#64748B]">(Optional)</span>
                        </div>
                        {householdPets.length === 0 ? (
                          <p className="text-xs text-[#64748B]">
                            No registered pets for this household.
                          </p>
                        ) : (
                          <div className="space-y-2 pt-1">
                            {householdPets.map((pet) => {
                              const isSelected = modalPetIds.includes(pet.id);
                              return (
                                <label
                                  key={pet.id}
                                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm ${
                                    isSelected
                                      ? "border-[#15803D] bg-[#DCFCE7]/35"
                                      : "border-[#E5E7EB] bg-white hover:bg-[#F5F8F6]"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    disabled={submittingResidentModal}
                                    onChange={() =>
                                      setModalPetIds((prev) =>
                                        prev.includes(pet.id)
                                          ? prev.filter((id) => id !== pet.id)
                                          : [...prev, pet.id],
                                      )
                                    }
                                    className="h-4 w-4 rounded accent-[#15803D]"
                                  />
                                  <span className="font-medium text-[#1F2937]">
                                    {pet.petName}
                                    <span className="text-[#64748B]">
                                      {" "}
                                      — {pet.petType}
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>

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
                              householdVehicles.length === 0;
                            const active = modalTransportMode === value;
                            return (
                              <label
                                key={value}
                                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium ${
                                  disabled
                                    ? "cursor-not-allowed border-[#E5E7EB] bg-[#F8FAFC] opacity-55"
                                    : active
                                      ? "border-[#15803D] bg-[#DCFCE7]/40 text-[#166534]"
                                      : "border-[#E5E7EB] bg-white text-[#1F2937] hover:bg-[#F5F8F6]"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="guard-transport-mode"
                                  value={value}
                                  checked={active}
                                  disabled={disabled || submittingResidentModal}
                                  onChange={() => {
                                    setModalTransportMode(value);
                                    if (
                                      value === "registered_vehicle" &&
                                      !modalVehicleId &&
                                      householdVehicles[0]
                                    ) {
                                      setModalVehicleId(householdVehicles[0].id);
                                    }
                                  }}
                                  className="h-4 w-4 accent-[#15803D]"
                                />
                                <Icon className="h-4 w-4 shrink-0" />
                                <span>{label}</span>
                              </label>
                            );
                          })}
                        </div>

                        {modalTransportMode === "registered_vehicle" ? (
                          <div className="space-y-1.5 pt-1">
                            <Label htmlFor="guard-vehicle-select" required>
                              Select vehicle
                            </Label>
                            <select
                              id="guard-vehicle-select"
                              value={modalVehicleId}
                              onChange={(e) => setModalVehicleId(e.target.value)}
                              required
                              className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827]"
                            >
                              <option value="">Select a vehicle...</option>
                              {householdVehicles.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {(v.makeModel || v.vehicleType)} — {v.plateNo}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : null}

                        {modalTransportMode === "other" ? (
                          <div className="space-y-1.5 pt-1">
                            <Label htmlFor="guard-transport-other" required>
                              Specify transport
                            </Label>
                            <Input
                              id="guard-transport-other"
                              value={modalTransportOther}
                              onChange={(e) =>
                                setModalTransportOther(e.target.value)
                              }
                              placeholder="Bicycle, tricycle, delivery van..."
                              required
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-[#E5E7EB] bg-[#F8FAFC] px-5 py-4">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-[#64748B]">
                          Total persons
                        </span>
                        <span className="font-bold text-[#111827]">
                          {modalResidentIds.length}
                        </span>
                      </div>
                      <Button
                        type="submit"
                        size="lg"
                        className="h-12 w-full text-sm font-bold"
                        disabled={
                          submittingResidentModal ||
                          modalResidentIds.length === 0
                        }
                      >
                        {submittingResidentModal ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : residentModal.action === "check_in" ? (
                          <LogIn className="h-4 w-4" />
                        ) : (
                          <LogOut className="h-4 w-4" />
                        )}
                        <span>
                          {submittingResidentModal
                            ? "Recording..."
                            : residentModal.action === "check_in"
                              ? "Confirm Check-In"
                              : "Confirm Check-Out"}
                        </span>
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            );
          })()
        : null}
    </div>
  );
}
