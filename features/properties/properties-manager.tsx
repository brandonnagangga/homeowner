"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  Building2,
  DoorOpen,
  Edit3,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  UserPlus,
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
import type { BuildingRow } from "@/types/database";

export interface PropertiesManagerProps {
  initialBuildings: BuildingRow[];
  initialUnits: UnitListItem[];
  initialHomeowners: HomeownerListItem[];
}

type ActiveTab = "buildings" | "units";

export function PropertiesManager({
  initialBuildings,
  initialUnits,
  initialHomeowners,
}: PropertiesManagerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<ActiveTab>("buildings");
  const [buildings, setBuildings] = React.useState(initialBuildings);
  const [units, setUnits] = React.useState(initialUnits);
  const [homeowners] = React.useState(initialHomeowners);

  // Filters
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [buildingFilter, setBuildingFilter] = React.useState("all");

  // Feedback
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Building form state
  const [showBuildingForm, setShowBuildingForm] = React.useState(false);
  const [editingBuildingId, setEditingBuildingId] = React.useState<string | null>(
    null,
  );
  const [buildingNo, setBuildingNo] = React.useState("");
  const [buildingName, setBuildingName] = React.useState("");
  const [buildingDescription, setBuildingDescription] = React.useState("");
  const [savingBuilding, setSavingBuilding] = React.useState(false);

  // Unit form state
  const [showUnitForm, setShowUnitForm] = React.useState(false);
  const [editingUnitId, setEditingUnitId] = React.useState<string | null>(null);
  const [unitBuildingId, setUnitBuildingId] = React.useState("");
  const [unitNo, setUnitNo] = React.useState("");
  const [savingUnit, setSavingUnit] = React.useState(false);

  // Assign homeowner form state
  const [assigningUnit, setAssigningUnit] = React.useState<UnitListItem | null>(
    null,
  );
  const [selectedHomeownerId, setSelectedHomeownerId] = React.useState("");
  const [savingAssignment, setSavingAssignment] = React.useState(false);

  async function refreshData() {
    const [bRes, uRes] = await Promise.all([
      fetch("/api/buildings"),
      fetch("/api/units"),
    ]);
    if (bRes.ok) {
      const bJson = (await bRes.json()) as { data: BuildingRow[] };
      setBuildings(bJson.data);
    }
    if (uRes.ok) {
      const uJson = (await uRes.json()) as { data: UnitListItem[] };
      setUnits(uJson.data);
    }
    router.refresh();
  }

  function openNewBuildingForm() {
    setEditingBuildingId(null);
    setBuildingNo("");
    setBuildingName("");
    setBuildingDescription("");
    setShowBuildingForm(true);
    setFeedback(null);
  }

  function openEditBuildingForm(building: BuildingRow) {
    setEditingBuildingId(building.id);
    setBuildingNo(building.building_no);
    setBuildingName(building.building_name ?? "");
    setBuildingDescription(building.description ?? "");
    setShowBuildingForm(true);
    setFeedback(null);
  }

  async function handleSaveBuilding(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingBuilding(true);
    setFeedback(null);

    try {
      const url = editingBuildingId
        ? `/api/buildings/${editingBuildingId}`
        : "/api/buildings";
      const method = editingBuildingId ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buildingNo,
          buildingName,
          description: buildingDescription,
        }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to save building.",
        });
        return;
      }

      setShowBuildingForm(false);
      setFeedback({
        type: "success",
        text: editingBuildingId
          ? "Building updated successfully."
          : "Building added successfully.",
      });
      await refreshData();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSavingBuilding(false);
    }
  }

  async function handleToggleBuildingStatus(building: BuildingRow) {
    const nextStatus = building.status === "archived" ? "active" : "archived";
    setFeedback(null);
    const response = await fetch(`/api/buildings/${building.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!response.ok) {
      setFeedback({ type: "error", text: "Unable to update building status." });
      return;
    }
    setFeedback({
      type: "success",
      text:
        nextStatus === "archived"
          ? `Building ${building.building_no} archived.`
          : `Building ${building.building_no} restored.`,
    });
    await refreshData();
  }

  function openNewUnitForm() {
    setEditingUnitId(null);
    const activeBuildings = buildings.filter((b) => b.status === "active");
    setUnitBuildingId(activeBuildings[0]?.id ?? buildings[0]?.id ?? "");
    setUnitNo("");
    setShowUnitForm(true);
    setFeedback(null);
  }

  function openEditUnitForm(unit: UnitListItem) {
    setEditingUnitId(unit.id);
    setUnitBuildingId(unit.building_id);
    setUnitNo(unit.unit_no);
    setShowUnitForm(true);
    setFeedback(null);
  }

  async function handleSaveUnit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingUnit(true);
    setFeedback(null);

    try {
      const url = editingUnitId ? `/api/units/${editingUnitId}` : "/api/units";
      const method = editingUnitId ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buildingId: unitBuildingId,
          unitNo,
        }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to save unit.",
        });
        return;
      }

      setShowUnitForm(false);
      setFeedback({
        type: "success",
        text: editingUnitId
          ? "Unit updated successfully."
          : "Unit added successfully.",
      });
      await refreshData();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSavingUnit(false);
    }
  }

  async function handleToggleUnitStatus(unit: UnitListItem) {
    const nextStatus = unit.status === "archived" ? "active" : "archived";
    setFeedback(null);
    const response = await fetch(`/api/units/${unit.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!response.ok) {
      setFeedback({ type: "error", text: "Unable to update unit status." });
      return;
    }
    setFeedback({
      type: "success",
      text:
        nextStatus === "archived"
          ? `Unit ${unit.unit_no} archived.`
          : `Unit ${unit.unit_no} restored.`,
    });
    await refreshData();
  }

  async function handleAssignOwner(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assigningUnit || !selectedHomeownerId) return;
    setSavingAssignment(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/units/${assigningUnit.id}/owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeownerId: selectedHomeownerId }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to assign homeowner.",
        });
        return;
      }

      setAssigningUnit(null);
      setSelectedHomeownerId("");
      setFeedback({
        type: "success",
        text: "Registered homeowner assigned to unit.",
      });
      await refreshData();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSavingAssignment(false);
    }
  }

  const filteredBuildings = buildings.filter((b) => {
    if (statusFilter !== "all" && b.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return `${b.building_code} ${b.building_no} ${b.building_name ?? ""}`
        .toLowerCase()
        .includes(q);
    }
    return true;
  });

  const filteredUnits = units.filter((u) => {
    if (statusFilter !== "all" && u.status !== statusFilter) return false;
    if (buildingFilter !== "all" && u.building_id !== buildingFilter) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return `${u.unit_code} ${u.buildingNo} ${u.unit_no} ${u.currentHomeowner?.fullName ?? ""}`
        .toLowerCase()
        .includes(q);
    }
    return true;
  });

  const statusBadgeVariant = (status: string) => {
    if (status === "active") return "success" as const;
    if (status === "inactive") return "warning" as const;
    return "neutral" as const;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
            Properties
          </h2>
          <p className="text-sm text-[#64748B]">
            Manage registered buildings, units, and unit homeowner assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "buildings" ? (
            <Button type="button" onClick={openNewBuildingForm}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Building</span>
            </Button>
          ) : (
            <Button
              type="button"
              onClick={openNewUnitForm}
              disabled={buildings.length === 0}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Unit</span>
            </Button>
          )}
        </div>
      </div>

      {/* Top-Center Toast */}
      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Property sections"
        className="flex items-center gap-2 border-b border-[#E5E7EB] pb-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "buildings"}
          onClick={() => setActiveTab("buildings")}
          className={
            activeTab === "buildings"
              ? "inline-flex items-center gap-2 rounded-lg bg-[#DCFCE7] px-4 py-2 text-sm font-medium text-[#15803D]"
              : "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm text-[#64748B] hover:bg-white hover:text-[#1F2937]"
          }
        >
          <Building2 className="h-4 w-4" />
          <span>Buildings ({buildings.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "units"}
          onClick={() => setActiveTab("units")}
          className={
            activeTab === "units"
              ? "inline-flex items-center gap-2 rounded-lg bg-[#DCFCE7] px-4 py-2 text-sm font-medium text-[#15803D]"
              : "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm text-[#64748B] hover:bg-white hover:text-[#1F2937]"
          }
        >
          <DoorOpen className="h-4 w-4" />
          <span>Units ({units.length})</span>
        </button>
      </div>

      {/* Add/Edit Building Form */}
      {showBuildingForm && activeTab === "buildings" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              {editingBuildingId ? "Edit Building" : "Add Building"}
            </CardTitle>
            <button
              type="button"
              onClick={() => setShowBuildingForm(false)}
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
              aria-label="Close building form"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveBuilding}
              className="grid gap-4 sm:grid-cols-3"
            >
              <div className="space-y-1.5">
                <Label htmlFor="building-no" required>
                  Building No.
                </Label>
                <Input
                  id="building-no"
                  placeholder="e.g., 1 or A"
                  value={buildingNo}
                  onChange={(e) => setBuildingNo(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="building-name">Building Name</Label>
                <Input
                  id="building-name"
                  placeholder="Optional building name"
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="building-desc">Description</Label>
                <Input
                  id="building-desc"
                  placeholder="Optional description"
                  value={buildingDescription}
                  onChange={(e) => setBuildingDescription(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2 sm:col-span-3">
                <Button type="submit" disabled={savingBuilding}>
                  {savingBuilding ? "Saving..." : "Save Building"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowBuildingForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Add/Edit Unit Form */}
      {showUnitForm && activeTab === "units" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{editingUnitId ? "Edit Unit" : "Add Unit"}</CardTitle>
            <button
              type="button"
              onClick={() => setShowUnitForm(false)}
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
              aria-label="Close unit form"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveUnit}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="unit-building" required>
                  Building
                </Label>
                <select
                  id="unit-building"
                  value={unitBuildingId}
                  onChange={(e) => setUnitBuildingId(e.target.value)}
                  required
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                >
                  <option value="">Select a building</option>
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      Building {b.building_no}
                      {b.building_name ? ` — ${b.building_name}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="unit-no" required>
                  Unit No.
                </Label>
                <Input
                  id="unit-no"
                  placeholder="e.g., 204"
                  value={unitNo}
                  onChange={(e) => setUnitNo(e.target.value)}
                  required
                />
              </div>

              <div className="flex items-center gap-2 sm:col-span-2">
                <Button type="submit" disabled={savingUnit}>
                  {savingUnit ? "Saving..." : "Save Unit"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowUnitForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Assign Homeowner Form */}
      {assigningUnit ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              Assign Homeowner — Building {assigningUnit.buildingNo}, Unit{" "}
              {assigningUnit.unit_no}
            </CardTitle>
            <button
              type="button"
              onClick={() => setAssigningUnit(null)}
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
              aria-label="Close homeowner assignment"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent>
            {homeowners.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No homeowners registered yet.{" "}
                <Link
                  href="/homeowners"
                  className="font-medium text-[#15803D] underline"
                >
                  Register a homeowner first.
                </Link>
              </p>
            ) : (
              <form
                onSubmit={handleAssignOwner}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="assign-owner-select" required>
                    Registered Homeowner
                  </Label>
                  <select
                    id="assign-owner-select"
                    value={selectedHomeownerId}
                    onChange={(e) => setSelectedHomeownerId(e.target.value)}
                    required
                    className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                  >
                    <option value="">Select a registered homeowner</option>
                    {homeowners
                      .filter((h) => h.status === "active")
                      .map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.fullName} ({h.homeowner_code})
                        </option>
                      ))}
                  </select>
                </div>
                <Button type="submit" disabled={savingAssignment}>
                  {savingAssignment ? "Assigning..." : "Assign Homeowner"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setAssigningUnit(null)}
                >
                  Cancel
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Search & Filters */}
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
              placeholder={
                activeTab === "buildings"
                  ? "Search building number or name..."
                  : "Search unit number, building, or homeowner..."
              }
              className="pl-9"
              aria-label="Search records"
            />
          </div>

          {activeTab === "units" ? (
            <select
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              aria-label="Filter by building"
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#1F2937]"
            >
              <option value="all">All Buildings</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  Building {b.building_no}
                </option>
              ))}
            </select>
          ) : null}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#1F2937]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>
        </CardContent>
      </Card>

      {/* Buildings Table */}
      {activeTab === "buildings" ? (
        filteredBuildings.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No buildings found"
            description="Add a building to begin organizing units, homeowners, and residents."
            action={
              <Button type="button" onClick={openNewBuildingForm}>
                <Plus className="h-4 w-4" />
                <span>Add Building</span>
              </Button>
            }
          />
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Building ID</TableHead>
                  <TableHead>Building No.</TableHead>
                  <TableHead>Building Name</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBuildings.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-mono text-xs text-[#64748B]">
                      {b.building_code}
                    </TableCell>
                    <TableCell className="font-medium">
                      Building {b.building_no}
                    </TableCell>
                    <TableCell>{b.building_name ?? "—"}</TableCell>
                    <TableCell className="text-[#64748B]">
                      {b.description ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={statusBadgeVariant(b.status)}
                        className="capitalize"
                      >
                        {b.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => openEditBuildingForm(b)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleToggleBuildingStatus(b)}
                        >
                          {b.status === "archived" ? (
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
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )
      ) : null}

      {/* Units Table */}
      {activeTab === "units" ? (
        filteredUnits.length === 0 ? (
          <EmptyState
            icon={DoorOpen}
            title="No units found"
            description={
              buildings.length === 0
                ? "Create a building first before adding units."
                : "Add a unit to assign registered homeowners and residents."
            }
            action={
              buildings.length > 0 ? (
                <Button type="button" onClick={openNewUnitForm}>
                  <Plus className="h-4 w-4" />
                  <span>Add Unit</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setActiveTab("buildings")}
                >
                  Go to Buildings
                </Button>
              )
            }
          />
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Unit ID</TableHead>
                  <TableHead>Building No.</TableHead>
                  <TableHead>Unit No.</TableHead>
                  <TableHead>Registered Homeowner</TableHead>
                  <TableHead>Residents</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUnits.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-mono text-xs text-[#64748B]">
                      {u.unit_code}
                    </TableCell>
                    <TableCell>Building {u.buildingNo}</TableCell>
                    <TableCell className="font-medium">
                      Unit {u.unit_no}
                    </TableCell>
                    <TableCell>
                      {u.currentHomeowner ? (
                        u.currentHomeowner.fullName
                      ) : (
                        <span className="text-[#64748B]">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell>{u.residentCount}</TableCell>
                    <TableCell>
                      <Badge
                        variant={statusBadgeVariant(u.status)}
                        className="capitalize"
                      >
                        {u.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <Button asChild size="sm" variant="secondary">
                          <Link href={`/properties/units/${u.id}`}>
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Details</span>
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setAssigningUnit(u);
                            setSelectedHomeownerId(
                              u.currentHomeowner?.id ?? "",
                            );
                          }}
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Owner</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => openEditUnitForm(u)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleToggleUnitStatus(u)}
                        >
                          {u.status === "archived" ? "Restore" : "Archive"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )
      ) : null}
    </div>
  );
}
