"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ExternalLink,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToastBanner } from "@/components/ui/toast-banner";
import type {
  HomeownerListItem,
  UnitListItem,
} from "@/services/property.service";
import type { ResidentListItem } from "@/services/resident.service";
import type { BuildingRow } from "@/types/database";

export interface ResidentsManagerProps {
  initialResidents: ResidentListItem[];
  buildings: BuildingRow[];
  units: UnitListItem[];
  homeowners: HomeownerListItem[];
  canManage: boolean;
}

type FormTab = "beneficiary" | "emergency" | "property";

export function ResidentsManager({
  initialResidents,
  buildings,
  units,
  homeowners,
  canManage,
}: ResidentsManagerProps) {
  const router = useRouter();
  const [residents, setResidents] = React.useState(initialResidents);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [showForm, setShowForm] = React.useState(false);
  const [formTab, setFormTab] = React.useState<FormTab>("beneficiary");
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Preserved 3-tab form state
  const [relationshipToOwner, setRelationshipToOwner] = React.useState("Owner");
  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [suffix, setSuffix] = React.useState("");
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [gender, setGender] = React.useState("");
  const [civilStatus, setCivilStatus] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [companyName, setCompanyName] = React.useState("");
  const [position, setPosition] = React.useState("");
  const [workAddress, setWorkAddress] = React.useState("");

  // Tab 2 — Emergency Contact
  const [emergencyLastName, setEmergencyLastName] = React.useState("");
  const [emergencyFirstName, setEmergencyFirstName] = React.useState("");
  const [emergencyMiddleName, setEmergencyMiddleName] = React.useState("");
  const [emergencySuffix, setEmergencySuffix] = React.useState("");
  const [emergencyContactNumber, setEmergencyContactNumber] = React.useState("");
  const [emergencyRelationship, setEmergencyRelationship] = React.useState("");

  // Tab 3 — Property Information
  const [selectedBuildingId, setSelectedBuildingId] = React.useState(
    buildings[0]?.id ?? "",
  );
  const [selectedUnitId, setSelectedUnitId] = React.useState("");
  const [selectedHomeownerId, setSelectedHomeownerId] = React.useState("");
  const [dateAccomplished, setDateAccomplished] = React.useState("");

  const unitsInBuilding = React.useMemo(
    () =>
      units.filter(
        (u) =>
          u.status === "active" &&
          (!selectedBuildingId || u.building_id === selectedBuildingId),
      ),
    [units, selectedBuildingId],
  );

  // Auto-retrieve registered homeowner when unit changes
  function handleUnitChange(nextUnitId: string) {
    setSelectedUnitId(nextUnitId);
    const unit = units.find((u) => u.id === nextUnitId);
    if (unit?.currentHomeowner) {
      setSelectedHomeownerId(unit.currentHomeowner.id);
    } else {
      setSelectedHomeownerId("");
    }
  }

  async function refreshResidents() {
    const res = await fetch("/api/residents");
    if (res.ok) {
      const json = (await res.json()) as { data: ResidentListItem[] };
      setResidents(json.data);
    }
    router.refresh();
  }

  function resetForm() {
    setFormTab("beneficiary");
    setRelationshipToOwner("Owner");
    setLastName("");
    setFirstName("");
    setMiddleName("");
    setSuffix("");
    setDateOfBirth("");
    setGender("");
    setCivilStatus("");
    setMobileNumber("");
    setEmail("");
    setCompanyName("");
    setPosition("");
    setWorkAddress("");
    setEmergencyLastName("");
    setEmergencyFirstName("");
    setEmergencyMiddleName("");
    setEmergencySuffix("");
    setEmergencyContactNumber("");
    setEmergencyRelationship("");
    setSelectedUnitId("");
    setSelectedHomeownerId("");
    setDateAccomplished("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/residents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          relationshipToOwner,
          lastName,
          firstName,
          middleName,
          suffix,
          dateOfBirth,
          gender,
          civilStatus,
          mobileNumber,
          email,
          companyName,
          position,
          workAddress,
          emergencyLastName,
          emergencyFirstName,
          emergencyMiddleName,
          emergencySuffix,
          emergencyContactNumber,
          emergencyRelationship,
          unitId: selectedUnitId,
          homeownerId: selectedHomeownerId,
          dateAccomplished,
        }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to register resident.",
        });
        return;
      }

      setShowForm(false);
      resetForm();
      setFeedback({
        type: "success",
        text: "Resident registered and permanent QR pass generated.",
      });
      await refreshResidents();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(r: ResidentListItem) {
    const nextStatus = r.status === "archived" ? "active" : "archived";
    const res = await fetch(`/api/residents/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setFeedback({
        type: "success",
        text:
          nextStatus === "archived"
            ? `${r.fullName} archived.`
            : `${r.fullName} restored.`,
      });
      await refreshResidents();
    }
  }

  const filtered = residents.filter((r) => {
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return `${r.resident_code} ${r.fullName} ${r.buildingNo} ${r.unitNo} ${r.homeownerName}`
        .toLowerCase()
        .includes(q);
    }
    return true;
  });

  const selectedUnit = units.find((u) => u.id === selectedUnitId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
            Residents
          </h2>
          <p className="text-sm text-[#64748B]">
            Register residents using the Resident Information Form and manage
            permanent QR passes.
          </p>
        </div>

        {canManage ? (
          <Button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setFeedback(null);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Resident</span>
          </Button>
        ) : null}
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* 3-Tab Registration Form */}
      {showForm ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Resident Information Form</CardTitle>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
              aria-label="Close registration form"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Form Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-2">
              {(
                [
                  { id: "beneficiary", label: "1. Beneficiary Information" },
                  { id: "emergency", label: "2. Emergency Contact" },
                  { id: "property", label: "3. Property Information" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFormTab(tab.id)}
                  className={
                    formTab === tab.id
                      ? "rounded-lg bg-[#DCFCE7] px-3 py-1.5 text-sm font-medium text-[#15803D]"
                      : "rounded-lg px-3 py-1.5 text-sm text-[#64748B] hover:bg-[#F5F8F6]"
                  }
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formTab === "beneficiary" ? (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="res-rel" required>
                      Relationship to the Owner
                    </Label>
                    <Input
                      id="res-rel"
                      value={relationshipToOwner}
                      onChange={(e) => setRelationshipToOwner(e.target.value)}
                      placeholder="Owner, Spouse, Child, Tenant"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-last" required>
                      Last Name
                    </Label>
                    <Input
                      id="res-last"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-first" required>
                      First Name
                    </Label>
                    <Input
                      id="res-first"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-middle">Middle Name</Label>
                    <Input
                      id="res-middle"
                      value={middleName}
                      onChange={(e) => setMiddleName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-suffix">Suffix</Label>
                    <Input
                      id="res-suffix"
                      value={suffix}
                      onChange={(e) => setSuffix(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-dob">Date of Birth</Label>
                    <Input
                      id="res-dob"
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-gender">Gender</Label>
                    <select
                      id="res-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-civil">Civil Status</Label>
                    <select
                      id="res-civil"
                      value={civilStatus}
                      onChange={(e) => setCivilStatus(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                    >
                      <option value="">Select civil status</option>
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                      <option value="Widowed">Widowed</option>
                      <option value="Separated">Separated</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-mobile">Mobile Number</Label>
                    <Input
                      id="res-mobile"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-email">Email Address</Label>
                    <Input
                      id="res-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-company">Company Name</Label>
                    <Input
                      id="res-company"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-position">Position</Label>
                    <Input
                      id="res-position"
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-3">
                    <Label htmlFor="res-work-addr">Work Address</Label>
                    <Input
                      id="res-work-addr"
                      value={workAddress}
                      onChange={(e) => setWorkAddress(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              {formTab === "emergency" ? (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="em-last" required>
                      Last Name
                    </Label>
                    <Input
                      id="em-last"
                      value={emergencyLastName}
                      onChange={(e) => setEmergencyLastName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="em-first" required>
                      First Name
                    </Label>
                    <Input
                      id="em-first"
                      value={emergencyFirstName}
                      onChange={(e) => setEmergencyFirstName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="em-middle">Middle Name</Label>
                    <Input
                      id="em-middle"
                      value={emergencyMiddleName}
                      onChange={(e) => setEmergencyMiddleName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="em-suffix">Suffix</Label>
                    <Input
                      id="em-suffix"
                      value={emergencySuffix}
                      onChange={(e) => setEmergencySuffix(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="em-phone" required>
                      Contact Number
                    </Label>
                    <Input
                      id="em-phone"
                      value={emergencyContactNumber}
                      onChange={(e) =>
                        setEmergencyContactNumber(e.target.value)
                      }
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="em-rel" required>
                      Relationship
                    </Label>
                    <Input
                      id="em-rel"
                      value={emergencyRelationship}
                      onChange={(e) => setEmergencyRelationship(e.target.value)}
                      placeholder="Spouse, Parent, Sibling"
                      required
                    />
                  </div>
                </div>
              ) : null}

              {formTab === "property" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="prop-bldg" required>
                      Building No.
                    </Label>
                    <select
                      id="prop-bldg"
                      value={selectedBuildingId}
                      onChange={(e) => {
                        setSelectedBuildingId(e.target.value);
                        setSelectedUnitId("");
                        setSelectedHomeownerId("");
                      }}
                      className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                    >
                      <option value="">Select building</option>
                      {buildings
                        .filter((b) => b.status === "active")
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            Building {b.building_no}
                            {b.building_name ? ` — ${b.building_name}` : ""}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prop-unit" required>
                      Unit No.
                    </Label>
                    <select
                      id="prop-unit"
                      value={selectedUnitId}
                      onChange={(e) => handleUnitChange(e.target.value)}
                      required
                      className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                    >
                      <option value="">Select unit</option>
                      {unitsInBuilding.map((u) => (
                        <option key={u.id} value={u.id}>
                          Unit {u.unit_no}
                          {u.currentHomeowner
                            ? ` (${u.currentHomeowner.fullName})`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prop-owner" required>
                      Registered Homeowner&apos;s Full Name
                    </Label>
                    <select
                      id="prop-owner"
                      value={selectedHomeownerId}
                      onChange={(e) => setSelectedHomeownerId(e.target.value)}
                      required
                      className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                    >
                      <option value="">
                        {selectedUnit?.currentHomeowner
                          ? selectedUnit.currentHomeowner.fullName
                          : "Select registered homeowner"}
                      </option>
                      {homeowners
                        .filter((h) => h.status === "active")
                        .map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.fullName} ({h.homeowner_code})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prop-date">Date Accomplished</Label>
                    <Input
                      id="prop-date"
                      type="date"
                      value={dateAccomplished}
                      onChange={(e) => setDateAccomplished(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-4">
                <div className="flex items-center gap-2">
                  {formTab !== "beneficiary" ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        setFormTab(
                          formTab === "property" ? "emergency" : "beneficiary",
                        )
                      }
                    >
                      Previous Tab
                    </Button>
                  ) : null}
                  {formTab !== "property" ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        setFormTab(
                          formTab === "beneficiary" ? "emergency" : "property",
                        )
                      }
                    >
                      Next Tab
                    </Button>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setShowForm(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Register Resident"}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Search & Filter */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resident name, ID, building, unit, or homeowner..."
              className="pl-9"
              aria-label="Search residents"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter residents by status"
            className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>
        </CardContent>
      </Card>

      {/* Residents Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No residents registered yet"
          description="Register residents with their Building No., Unit No., and Registered Homeowner to issue permanent QR passes."
          action={
            canManage ? (
              <Button type="button" onClick={() => setShowForm(true)}>
                <Plus className="h-4 w-4" />
                <span>Add Resident</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resident ID</TableHead>
                <TableHead>Full Name</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Homeowner</TableHead>
                <TableHead>QR Pass</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs text-[#64748B]">
                    {r.resident_code}
                  </TableCell>
                  <TableCell className="font-medium">
                    <div>{r.fullName}</div>
                    <div className="text-xs text-[#64748B]">
                      {r.relationship_to_owner}
                    </div>
                  </TableCell>
                  <TableCell>
                    Building {r.buildingNo} · Unit {r.unitNo}
                  </TableCell>
                  <TableCell className="text-[#64748B]">
                    {r.homeownerName}
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.qrStatus === "active" ? "success" : "warning"}>
                      <QrCode className="h-3 w-3" />
                      <span>{r.qrStatus === "active" ? "Active" : "None"}</span>
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={r.status === "active" ? "success" : "neutral"}
                      className="capitalize"
                    >
                      {r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-1.5">
                      <Button asChild size="sm" variant="secondary">
                        <Link href={`/residents/${r.id}`}>
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Profile & QR</span>
                        </Link>
                      </Button>
                      {canManage ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleToggleStatus(r)}
                        >
                          {r.status === "archived" ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </>
                          ) : (
                            <>
                              <Archive className="h-3.5 w-3.5" />
                              <span>Archive</span>
                            </>
                          )}
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
