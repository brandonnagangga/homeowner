"use client";

import * as React from "react";
import { Car, Loader2, PawPrint, User, Users, X } from "lucide-react";
import type { LogbookRecordDetailsResponse } from "@/app/api/logbook/[id]/route";
import { Badge } from "@/components/ui/badge";
import { formatDistanceKm } from "@/lib/geo";
import { residentAccountType } from "@/lib/occupancy";
import { formatPhDateTime } from "@/lib/time";

type DetailsTab = "details" | "profile" | "residents" | "pets" | "vehicles";

function formatTransportLabel(
  mode: string | null | undefined,
  otherText: string | null | undefined,
): string {
  if (!mode) return "Not recorded";
  if (mode === "registered_vehicle") return "Registered Vehicle";
  if (mode === "public_transport") return "Public Transport";
  if (mode === "walking") return "Walking";
  if (mode === "other") return otherText ? `Other (${otherText})` : "Other";
  return mode;
}

export function RecordDetailsModal({
  logId,
  onClose,
}: {
  logId: string | null;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = React.useState<DetailsTab>("details");
  const [data, setData] = React.useState<LogbookRecordDetailsResponse | null>(
    null,
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!logId) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      setLoading(true);
      setError(null);
      setActiveTab("details");
      fetch(`/api/logbook/${encodeURIComponent(logId)}`)
        .then((res) =>
          res.json().then((payload) => ({ ok: res.ok, payload })),
        )
        .then(({ ok, payload }) => {
          if (cancelled) return;
          const p = payload as {
            data?: LogbookRecordDetailsResponse;
            error?: string;
          };
          if (!ok || !p.data) {
            setError(p.error ?? "Unable to load record details.");
            return;
          }
          setData(p.data);
        })
        .catch(() => {
          if (!cancelled) setError("Network error. Try again.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleKey);
    };
  }, [logId, onClose]);

  if (!logId) return null;

  const log = data?.log;
  const checkInPets = (data?.accompanyingPets ?? []).filter(
    (p) => p.event_type === "check_in",
  );
  const checkOutPets = (data?.accompanyingPets ?? []).filter(
    (p) => p.event_type === "check_out",
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-details-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
              <User className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="record-details-title"
                  className="text-base font-bold text-[#111827]"
                >
                  {log?.snapshot_resident_name ?? "Check-In Record Details"}
                </h2>
                {log ? (
                  <Badge
                    variant={
                      log.entry_status === "checked_in" ? "success" : "neutral"
                    }
                  >
                    {log.entry_status === "checked_in"
                      ? "Checked In"
                      : "Checked Out"}
                  </Badge>
                ) : null}
              </div>
              {log ? (
                <p className="text-xs font-medium text-[#4B5563]">
                  {log.snapshot_resident_code}
                  {data?.residentProfile?.relationshipToOwner
                    ? ` · ${residentAccountType(data.residentProfile.relationshipToOwner)}`
                    : ""}{" "}
                  · Building {log.snapshot_building_no} · Unit{" "}
                  {log.snapshot_unit_no}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close record details"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F5F8F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 5 Organized Tabs */}
        <div className="border-b border-[#E5E7EB] bg-[#F5F8F6]/60 px-6 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "details", label: "Check-In Details" },
                { id: "profile", label: "Profile" },
                {
                  id: "residents",
                  label: `Residents (${data?.householdResidents.length ?? 0})`,
                },
                {
                  id: "pets",
                  label: `Pets (${data?.householdPets.length ?? 0})`,
                },
                {
                  id: "vehicles",
                  label: `Vehicles (${data?.householdVehicles.length ?? 0})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={
                  activeTab === tab.id
                    ? "rounded-lg bg-[#DCFCE7] px-3 py-1.5 text-xs font-bold text-[#15803D]"
                    : "rounded-lg px-3 py-1.5 text-xs font-bold text-[#4B5563] hover:bg-white hover:text-[#111827]"
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-[#4B5563]">
              <Loader2 className="h-4 w-4 animate-spin text-[#15803D]" />
              <span>Loading record details...</span>
            </div>
          ) : error ? (
            <p className="rounded-lg border border-[#FECACA] bg-[#FEE2E2]/60 p-4 text-sm font-medium text-[#DC2626]">
              {error}
            </p>
          ) : data && log ? (
            <>
              {/* TAB 1: CHECK-IN & CHECK-OUT DETAILS */}
              {activeTab === "details" ? (
                <div className="space-y-5">
                  <div className="grid gap-3 text-sm sm:grid-cols-2">
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Check-In Time (PHT)
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {formatPhDateTime(log.check_in_at)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#4B5563]">
                        {log.check_in_location_availability === "available" &&
                        log.check_in_distance_km !== null
                          ? `${formatDistanceKm(log.check_in_distance_km)} from ${log.snapshot_reference_location ?? log.snapshot_check_in_location}`
                          : "Location unavailable"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Check-Out Time (PHT)
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {log.check_out_at
                          ? formatPhDateTime(log.check_out_at)
                          : "—"}
                      </p>
                      {log.check_out_at ? (
                        <p className="mt-0.5 text-xs text-[#4B5563]">
                          {log.check_out_location_availability ===
                            "available" && log.check_out_distance_km !== null
                            ? `${formatDistanceKm(log.check_out_distance_km)} from ${log.snapshot_reference_location ?? log.snapshot_check_out_location ?? "reference"}`
                            : "Location unavailable"}
                        </p>
                      ) : null}
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Recording Method
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {log.recording_method === "guard_assisted"
                          ? `Guard-Assisted (${log.recorded_by_name ?? "Guard"})`
                          : "Self-Service"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Time Inside
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {log.duration_minutes !== null
                          ? `${log.duration_minutes} min`
                          : "Still inside"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Check-In Transport
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {formatTransportLabel(
                          log.check_in_transport_mode,
                          log.check_in_transport_other,
                        )}
                      </p>
                      {log.snapshot_check_in_plate_number ? (
                        <p className="mt-0.5 text-xs font-medium text-[#15803D]">
                          {log.snapshot_check_in_vehicle_name ??
                            log.snapshot_check_in_vehicle_type}{" "}
                          · Plate {log.snapshot_check_in_plate_number}
                        </p>
                      ) : null}
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Check-Out Transport
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {log.check_out_at
                          ? formatTransportLabel(
                              log.check_out_transport_mode,
                              log.check_out_transport_other,
                            )
                          : "—"}
                      </p>
                      {log.snapshot_check_out_plate_number ? (
                        <p className="mt-0.5 text-xs font-medium text-[#15803D]">
                          {log.snapshot_check_out_vehicle_name ??
                            log.snapshot_check_out_vehicle_type}{" "}
                          · Plate {log.snapshot_check_out_plate_number}
                        </p>
                      ) : null}
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Accompanying Residents
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {data.accompanyingResidents.length === 0
                          ? "Checked in alone"
                          : `${data.accompanyingResidents.length} accompanying`}
                      </p>
                      {data.accompanyingResidents.length > 0 ? (
                        <p className="mt-0.5 text-xs text-[#4B5563]">
                          {data.accompanyingResidents
                            .map((r) => r.residentName)
                            .join(", ")}
                        </p>
                      ) : null}
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Accompanying Pets
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {checkInPets.length === 0 && checkOutPets.length === 0
                          ? "None"
                          : `${checkInPets.length} on entry${checkOutPets.length > 0 ? ` · ${checkOutPets.length} on exit` : ""}`}
                      </p>
                      {checkInPets.length > 0 ? (
                        <p className="mt-0.5 text-xs text-[#4B5563]">
                          Entry:{" "}
                          {checkInPets
                            .map(
                              (p) =>
                                `${p.snapshot_pet_name} (${p.snapshot_pet_type})`,
                            )
                            .join(", ")}
                        </p>
                      ) : null}
                      {checkOutPets.length > 0 ? (
                        <p className="mt-0.5 text-xs text-[#4B5563]">
                          Exit:{" "}
                          {checkOutPets
                            .map(
                              (p) =>
                                `${p.snapshot_pet_name} (${p.snapshot_pet_type})`,
                            )
                            .join(", ")}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              {/* TAB 2: PROFILE */}
              {activeTab === "profile" ? (
                data.residentProfile ? (
                  <div className="grid gap-3 text-sm sm:grid-cols-2">
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Full Name
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {data.residentProfile.fullName}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Relationship to Owner
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {data.residentProfile.relationshipToOwner}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Property
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        Building {data.residentProfile.buildingNo} · Unit{" "}
                        {data.residentProfile.unitNo}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Mobile Number
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {data.residentProfile.mobileNumber ?? "Restricted / N/A"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Email Address
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {data.residentProfile.email ?? "Restricted / N/A"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F8F6] p-3">
                      <p className="text-xs font-semibold text-[#64748B]">
                        Employment
                      </p>
                      <p className="mt-0.5 font-bold text-[#111827]">
                        {[
                          data.residentProfile.companyName,
                          data.residentProfile.position,
                        ]
                          .filter(Boolean)
                          .join(" — ") || "Not provided"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[#64748B]">
                    Profile record is unavailable.
                  </p>
                )
              ) : null}

              {/* TAB 3: RESIDENTS */}
              {activeTab === "residents" ? (
                data.householdResidents.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    No residents found for this household.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
                    {data.householdResidents.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-2 px-4 py-3 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <Users className="h-4 w-4 text-[#15803D]" />
                          <div>
                            <p className="font-bold text-[#111827]">
                              {r.fullName}
                            </p>
                            <p className="text-xs text-[#4B5563]">
                              {r.relationshipToOwner} · {r.residentCode}
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant={r.status === "active" ? "success" : "neutral"}
                          className="capitalize"
                        >
                          {r.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )
              ) : null}

              {/* TAB 4: PETS */}
              {activeTab === "pets" ? (
                data.householdPets.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    No registered pets for this household.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
                    {data.householdPets.map((p) => {
                      const inThisLog = (data.accompanyingPets ?? []).some(
                        (lp) => lp.pet_id === p.id,
                      );
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 px-4 py-3 text-sm"
                        >
                          <div className="flex items-center gap-2.5">
                            <PawPrint className="h-4 w-4 text-[#15803D]" />
                            <div>
                              <p className="font-bold text-[#111827]">
                                {p.pet_name}
                              </p>
                              <p className="text-xs text-[#4B5563]">
                                {p.pet_type}
                                {p.breed ? ` · ${p.breed}` : ""}
                                {p.color ? ` · ${p.color}` : ""}
                              </p>
                            </div>
                          </div>
                          {inThisLog ? (
                            <Badge variant="success">Accompanying</Badge>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )
              ) : null}

              {/* TAB 5: VEHICLES */}
              {activeTab === "vehicles" ? (
                data.householdVehicles.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    No registered vehicles for this household.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
                    {data.householdVehicles.map((v) => {
                      const usedInLog =
                        log.check_in_vehicle_id === v.id ||
                        log.check_out_vehicle_id === v.id;
                      return (
                        <div
                          key={v.id}
                          className="flex items-center justify-between gap-2 px-4 py-3 text-sm"
                        >
                          <div className="flex items-center gap-2.5">
                            <Car className="h-4 w-4 text-[#15803D]" />
                            <div>
                              <p className="font-bold text-[#111827]">
                                {v.make_model || v.vehicle_type} —{" "}
                                <span className="font-mono text-[#15803D]">
                                  {v.plate_number}
                                </span>
                              </p>
                              <p className="text-xs text-[#4B5563]">
                                {v.vehicle_type}
                                {v.color ? ` · ${v.color}` : ""}
                              </p>
                            </div>
                          </div>
                          {usedInLog ? (
                            <Badge variant="success">Used in Visit</Badge>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
