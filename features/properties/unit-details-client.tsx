"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Edit3,
  Home,
  UserCheck,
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
import { formatPhDateTime } from "@/lib/time";
import type { UnitDetailView } from "@/services/property.service";
import type { BuildingRow } from "@/types/database";

type EditableResident = UnitDetailView["residents"][number];

export function UnitDetailsClient({
  details,
  buildings,
}: {
  details: UnitDetailView;
  buildings: BuildingRow[];
}) {
  const router = useRouter();
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // 1. Edit Property (Unit) Modal
  const [editingProperty, setEditingProperty] = React.useState(false);
  const [propBuildingId, setPropBuildingId] = React.useState(
    details.unit.building_id,
  );
  const [propUnitNo, setPropUnitNo] = React.useState(details.unit.unit_no);
  const [savingProperty, setSavingProperty] = React.useState(false);

  // 2. Edit Registered Homeowner Modal
  const [editingOwner, setEditingOwner] = React.useState(false);
  const [ownerFirstName, setOwnerFirstName] = React.useState(
    details.currentOwner?.firstName ?? "",
  );
  const [ownerMiddleName, setOwnerMiddleName] = React.useState(
    details.currentOwner?.middleName ?? "",
  );
  const [ownerLastName, setOwnerLastName] = React.useState(
    details.currentOwner?.lastName ?? "",
  );
  const [ownerSuffix, setOwnerSuffix] = React.useState(
    details.currentOwner?.suffix ?? "",
  );
  const [ownerMobile, setOwnerMobile] = React.useState(
    details.currentOwner?.mobileNumber ?? "",
  );
  const [ownerEmail, setOwnerEmail] = React.useState(
    details.currentOwner?.email ?? "",
  );
  const [savingOwner, setSavingOwner] = React.useState(false);

  // 3. Edit Resident Modal
  const [editingResident, setEditingResident] =
    React.useState<EditableResident | null>(null);
  const [resFirstName, setResFirstName] = React.useState("");
  const [resMiddleName, setResMiddleName] = React.useState("");
  const [resLastName, setResLastName] = React.useState("");
  const [resSuffix, setResSuffix] = React.useState("");
  const [resRelationship, setResRelationship] = React.useState("");
  const [resMobile, setResMobile] = React.useState("");
  const [resEmail, setResEmail] = React.useState("");
  const [resCompany, setResCompany] = React.useState("");
  const [resPosition, setResPosition] = React.useState("");
  const [resWorkAddress, setResWorkAddress] = React.useState("");
  const [savingResident, setSavingResident] = React.useState(false);

  function openOwnerModal() {
    if (!details.currentOwner) return;
    setOwnerFirstName(details.currentOwner.firstName);
    setOwnerMiddleName(details.currentOwner.middleName ?? "");
    setOwnerLastName(details.currentOwner.lastName);
    setOwnerSuffix(details.currentOwner.suffix ?? "");
    setOwnerMobile(details.currentOwner.mobileNumber ?? "");
    setOwnerEmail(details.currentOwner.email ?? "");
    setEditingOwner(true);
    setFeedback(null);
  }

  function openResidentModal(resident: EditableResident) {
    setEditingResident(resident);
    setResFirstName(resident.firstName);
    setResMiddleName(resident.middleName ?? "");
    setResLastName(resident.lastName);
    setResSuffix(resident.suffix ?? "");
    setResRelationship(resident.relationshipToOwner);
    setResMobile(resident.mobileNumber ?? "");
    setResEmail(resident.email ?? "");
    setResCompany(resident.companyName ?? "");
    setResPosition(resident.position ?? "");
    setResWorkAddress(resident.workAddress ?? "");
    setFeedback(null);
  }

  async function handleSaveProperty(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProperty(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/units/${details.unit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buildingId: propBuildingId,
          unitNo: propUnitNo.trim(),
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update unit information.",
        });
        return;
      }
      setEditingProperty(false);
      setFeedback({ type: "success", text: "Unit information updated." });
      router.refresh();
    } finally {
      setSavingProperty(false);
    }
  }

  async function handleSaveOwner(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!details.currentOwner) return;
    setSavingOwner(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/homeowners/${details.currentOwner.homeownerId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            firstName: ownerFirstName.trim(),
            middleName: ownerMiddleName.trim() || undefined,
            lastName: ownerLastName.trim(),
            suffix: ownerSuffix.trim() || undefined,
            mobileNumber: ownerMobile.trim() || undefined,
            email: ownerEmail.trim() || undefined,
          }),
        },
      );
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update homeowner information.",
        });
        return;
      }
      setEditingOwner(false);
      setFeedback({
        type: "success",
        text: "Registered homeowner information updated.",
      });
      router.refresh();
    } finally {
      setSavingOwner(false);
    }
  }

  async function handleSaveResident(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingResident) return;
    setSavingResident(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/residents/${editingResident.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: resFirstName.trim(),
          middleName: resMiddleName.trim() || undefined,
          lastName: resLastName.trim(),
          suffix: resSuffix.trim() || undefined,
          relationshipToOwner: resRelationship.trim(),
          mobileNumber: resMobile.trim() || undefined,
          email: resEmail.trim() || undefined,
          companyName: resCompany.trim() || undefined,
          position: resPosition.trim() || undefined,
          workAddress: resWorkAddress.trim() || undefined,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update resident information.",
        });
        return;
      }
      setEditingResident(null);
      setFeedback({ type: "success", text: "Resident information updated." });
      router.refresh();
    } finally {
      setSavingResident(false);
    }
  }

  return (
    <div className="space-y-6">
      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
              Building {details.building.building_no} — Unit{" "}
              {details.unit.unit_no}
            </h2>
            <Badge
              variant={details.unit.status === "active" ? "success" : "neutral"}
              className="capitalize"
            >
              {details.unit.status}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#64748B]">
            Unit ID: {details.unit.unit_code}
            {details.building.building_name
              ? ` · ${details.building.building_name}`
              : ""}
          </p>
        </div>

        <Button asChild variant="secondary">
          <Link href="/properties">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Building &amp; Units</span>
          </Link>
        </Button>
      </div>

      {/* Summary Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Property Info */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#15803D]">
              <Building2 className="h-5 w-5" />
              <CardTitle>Property Information</CardTitle>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setPropBuildingId(details.unit.building_id);
                setPropUnitNo(details.unit.unit_no);
                setEditingProperty(true);
              }}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit Unit</span>
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-[#64748B]">Building No.</p>
              <p className="font-medium">
                Building {details.building.building_no}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Unit No.</p>
              <p className="font-medium">Unit {details.unit.unit_no}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Unit ID</p>
              <p className="font-mono text-xs">{details.unit.unit_code}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Status</p>
              <p className="capitalize">{details.unit.status}</p>
            </div>
          </CardContent>
        </Card>

        {/* Registered Homeowner */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-[#15803D]">
                <Home className="h-5 w-5" />
                <CardTitle>Registered Homeowner</CardTitle>
              </div>
              <CardDescription>
                Homeowners do not automatically occupy the unit.
              </CardDescription>
            </div>
            {details.currentOwner ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={openOwnerModal}
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit Homeowner</span>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="text-sm">
            {details.currentOwner ? (
              <div className="space-y-1">
                <p className="text-base font-medium text-[#1F2937]">
                  {details.currentOwner.fullName}
                </p>
                <p className="font-mono text-xs text-[#64748B]">
                  {details.currentOwner.homeownerCode}
                </p>
                {details.currentOwner.mobileNumber ? (
                  <p className="text-xs text-[#4B5563]">
                    Mobile: {details.currentOwner.mobileNumber}
                  </p>
                ) : null}
                {details.currentOwner.email ? (
                  <p className="text-xs text-[#4B5563]">
                    Email: {details.currentOwner.email}
                  </p>
                ) : null}
                <p className="text-xs text-[#64748B]">
                  Ownership Start: {details.currentOwner.ownershipStartDate}
                </p>
              </div>
            ) : (
              <p className="text-[#64748B]">
                No homeowner assigned to this unit yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Ownership History */}
      {details.ownershipHistory.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Ownership History</CardTitle>
            <CardDescription>
              Preserved record of current and previous registered owners.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Homeowner</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {details.ownershipHistory.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="font-medium">{h.fullName}</TableCell>
                    <TableCell>{h.ownershipStartDate}</TableCell>
                    <TableCell>{h.ownershipEndDate ?? "Present"}</TableCell>
                    <TableCell>
                      <Badge variant={h.isCurrent ? "success" : "neutral"}>
                        {h.isCurrent ? "Current" : "Previous"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {/* Registered Residents */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#15803D]">
            <Users className="h-5 w-5" />
            <CardTitle>
              Registered Residents ({details.residents.length})
            </CardTitle>
          </div>
          <CardDescription>
            Multiple residents can occupy one unit. Select Edit to correct any
            resident&apos;s personal information.
          </CardDescription>
        </CardHeader>
        <CardContent className={details.residents.length > 0 ? "p-0" : ""}>
          {details.residents.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              No residents are assigned to this unit yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resident ID</TableHead>
                  <TableHead>Full Name</TableHead>
                  <TableHead>Relationship</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {details.residents.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs text-[#64748B]">
                      {r.residentCode}
                    </TableCell>
                    <TableCell className="font-medium">{r.fullName}</TableCell>
                    <TableCell>{r.relationshipToOwner}</TableCell>
                    <TableCell className="text-xs text-[#4B5563]">
                      <div>{r.mobileNumber || "—"}</div>
                      {r.email ? <div>{r.email}</div> : null}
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
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openResidentModal(r)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Guest History & Entry/Exit History */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <UserCheck className="h-5 w-5" />
              <CardTitle>Guest History</CardTitle>
            </div>
          </CardHeader>
          <CardContent className={details.guestHistory.length > 0 ? "p-0" : ""}>
            {details.guestHistory.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No guest visits recorded for this unit yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Guest</TableHead>
                    <TableHead>Host</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {details.guestHistory.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell className="font-medium">
                        {g.guestName}
                      </TableCell>
                      <TableCell>{g.hostName}</TableCell>
                      <TableCell className="text-xs">
                        {g.expectedVisitDate}
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral" className="capitalize">
                          {g.visitStatus.replace("_", " ")}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <BookOpen className="h-5 w-5" />
              <CardTitle>Entry and Exit History</CardTitle>
            </div>
          </CardHeader>
          <CardContent
            className={details.entryExitHistory.length > 0 ? "p-0" : ""}
          >
            {details.entryExitHistory.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No entry or exit records for this unit yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Person</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Check-In</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {details.entryExitHistory.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-medium">
                        {log.personName}
                      </TableCell>
                      <TableCell>{log.personType}</TableCell>
                      <TableCell className="text-xs">
                        {formatPhDateTime(log.checkInAt)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            log.entryStatus === "checked_in"
                              ? "success"
                              : "neutral"
                          }
                        >
                          {log.entryStatus === "checked_in"
                            ? "Checked In"
                            : "Checked Out"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal 1: Edit Unit */}
      {editingProperty ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-unit-detail-title"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <h2
                id="edit-unit-detail-title"
                className="text-base font-bold text-[#111827]"
              >
                Edit Unit Information
              </h2>
              <button
                type="button"
                onClick={() => !savingProperty && setEditingProperty(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
                aria-label="Close unit modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProperty} className="space-y-4 p-5">
              <div className="space-y-1.5">
                <Label htmlFor="detail-bldg" required>
                  Building
                </Label>
                <select
                  id="detail-bldg"
                  value={propBuildingId}
                  onChange={(e) => setPropBuildingId(e.target.value)}
                  required
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#1F2937]"
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      Building {b.building_no}
                      {b.building_name ? ` — ${b.building_name}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-unit-no" required>
                  Unit No.
                </Label>
                <Input
                  id="detail-unit-no"
                  value={propUnitNo}
                  onChange={(e) => setPropUnitNo(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={savingProperty}
                  onClick={() => setEditingProperty(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingProperty}>
                  {savingProperty ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal 2: Edit Registered Homeowner */}
      {editingOwner ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-owner-detail-title"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <h2
                id="edit-owner-detail-title"
                className="text-base font-bold text-[#111827]"
              >
                Edit Registered Homeowner
              </h2>
              <button
                type="button"
                onClick={() => !savingOwner && setEditingOwner(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
                aria-label="Close homeowner modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOwner} className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="owner-first" required>
                    First Name
                  </Label>
                  <Input
                    id="owner-first"
                    value={ownerFirstName}
                    onChange={(e) => setOwnerFirstName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="owner-middle">Middle Name</Label>
                  <Input
                    id="owner-middle"
                    value={ownerMiddleName}
                    onChange={(e) => setOwnerMiddleName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="owner-last" required>
                    Last Name
                  </Label>
                  <Input
                    id="owner-last"
                    value={ownerLastName}
                    onChange={(e) => setOwnerLastName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="owner-suffix">Suffix</Label>
                  <Input
                    id="owner-suffix"
                    placeholder="Jr., Sr., III"
                    value={ownerSuffix}
                    onChange={(e) => setOwnerSuffix(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="owner-mobile">Mobile Number</Label>
                  <Input
                    id="owner-mobile"
                    value={ownerMobile}
                    onChange={(e) =>
                      setOwnerMobile(e.target.value.replace(/\D/g, ""))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="owner-email">Email Address</Label>
                  <Input
                    id="owner-email"
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={savingOwner}
                  onClick={() => setEditingOwner(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingOwner}>
                  {savingOwner ? "Saving..." : "Save Homeowner"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal 3: Edit Resident Information */}
      {editingResident ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-resident-detail-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h2
                  id="edit-resident-detail-title"
                  className="text-base font-bold text-[#111827]"
                >
                  Edit Resident Information
                </h2>
                <p className="font-mono text-xs text-[#64748B]">
                  {editingResident.residentCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !savingResident && setEditingResident(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
                aria-label="Close resident modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={handleSaveResident}
              className="flex-1 space-y-4 overflow-y-auto p-5"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="res-first" required>
                    First Name
                  </Label>
                  <Input
                    id="res-first"
                    value={resFirstName}
                    onChange={(e) => setResFirstName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-middle">Middle Name</Label>
                  <Input
                    id="res-middle"
                    value={resMiddleName}
                    onChange={(e) => setResMiddleName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-last" required>
                    Last Name
                  </Label>
                  <Input
                    id="res-last"
                    value={resLastName}
                    onChange={(e) => setResLastName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-suffix">Suffix</Label>
                  <Input
                    id="res-suffix"
                    value={resSuffix}
                    onChange={(e) => setResSuffix(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-rel" required>
                    Relationship to Owner
                  </Label>
                  <Input
                    id="res-rel"
                    value={resRelationship}
                    onChange={(e) => setResRelationship(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-mobile">Mobile Number</Label>
                  <Input
                    id="res-mobile"
                    value={resMobile}
                    onChange={(e) =>
                      setResMobile(e.target.value.replace(/\D/g, ""))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-email">Email Address</Label>
                  <Input
                    id="res-email"
                    type="email"
                    value={resEmail}
                    onChange={(e) => setResEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-company">Company Name</Label>
                  <Input
                    id="res-company"
                    value={resCompany}
                    onChange={(e) => setResCompany(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-position">Position</Label>
                  <Input
                    id="res-position"
                    value={resPosition}
                    onChange={(e) => setResPosition(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="res-work-addr">Work Address</Label>
                  <Input
                    id="res-work-addr"
                    value={resWorkAddress}
                    onChange={(e) => setResWorkAddress(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={savingResident}
                  onClick={() => setEditingResident(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingResident}>
                  {savingResident ? "Saving..." : "Save Resident"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
