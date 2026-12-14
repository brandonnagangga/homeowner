"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  Building2,
  DoorOpen,
  Edit3,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeaderHelp } from "@/components/ui/page-header-help";
import { TablePagination } from "@/components/ui/pagination";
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

type ActiveTab = "buildings" | "units" | "archived";
type UnitSortOrder = "unit_asc" | "unit_desc" | "building_asc" | "owner_asc";

function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function PropertiesManager({
  initialBuildings,
  initialUnits,
}: PropertiesManagerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<ActiveTab>("buildings");
  const [buildings, setBuildings] = React.useState(initialBuildings);
  const [units, setUnits] = React.useState(initialUnits);

  // Filters
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [buildingFilter, setBuildingFilter] = React.useState("all");
  const [unitSort, setUnitSort] = React.useState<UnitSortOrder>("unit_asc");
  const [buildingsPage, setBuildingsPage] = React.useState(1);
  const [unitsPage, setUnitsPage] = React.useState(1);
  const [busyRowId, setBusyRowId] = React.useState<string | null>(null);
  const PAGE_SIZE = 10;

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
    if (busyRowId === building.id) return;
    setBusyRowId(building.id);
    try {
      const nextStatus = building.status === "archived" ? "active" : "archived";
      setFeedback(null);
      const response = await fetch(`/api/buildings/${building.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: "Unable to update building status.",
        });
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
    } finally {
      setBusyRowId(null);
    }
  }

  function openNewUnitForm() {
    setEditingUnitId(null);
    const activeBuildings = buildings.filter((b) => b.status === "active");
    setUnitBuildingId(activeBuildings[0]?.id ?? buildings[0]?.id ?? "");
    setUnitNo("");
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
    if (busyRowId === unit.id) return;
    setBusyRowId(unit.id);
    try {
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
    } finally {
      setBusyRowId(null);
    }
  }

  const activeBuildings = buildings.filter((b) => b.status !== "archived");
  const archivedBuildings = buildings.filter((b) => b.status === "archived");
  const activeUnits = units.filter((u) => u.status !== "archived");
  const archivedUnits = units.filter((u) => u.status === "archived");
  const archivedCount = archivedBuildings.length + archivedUnits.length;

  const filteredBuildings = activeBuildings
    .filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return `${b.building_code} ${b.building_no} ${b.building_name ?? ""}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    })
    .sort((a, b) => naturalCompare(a.building_no, b.building_no));

  const filteredUnits = activeUnits
    .filter((u) => {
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
    })
    .sort((a, b) => {
      if (unitSort === "unit_asc") {
        const uCmp = naturalCompare(a.unit_no, b.unit_no);
        return uCmp !== 0 ? uCmp : naturalCompare(a.buildingNo, b.buildingNo);
      }
      if (unitSort === "unit_desc") {
        const uCmp = naturalCompare(b.unit_no, a.unit_no);
        return uCmp !== 0 ? uCmp : naturalCompare(a.buildingNo, b.buildingNo);
      }
      if (unitSort === "building_asc") {
        const bCmp = naturalCompare(a.buildingNo, b.buildingNo);
        return bCmp !== 0 ? bCmp : naturalCompare(a.unit_no, b.unit_no);
      }
      return (a.currentHomeowner?.fullName ?? "zzz").localeCompare(
        b.currentHomeowner?.fullName ?? "zzz",
      );
    });

  const filteredArchivedBuildings = archivedBuildings.filter((b) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${b.building_code} ${b.building_no} ${b.building_name ?? ""}`
      .toLowerCase()
      .includes(q);
  });

  const filteredArchivedUnits = archivedUnits
    .filter((u) => {
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return `${u.unit_code} ${u.buildingNo} ${u.unit_no} ${u.currentHomeowner?.fullName ?? ""}`
        .toLowerCase()
        .includes(q);
    })
    .sort((a, b) => naturalCompare(a.unit_no, b.unit_no));

  const safeBuildingsPage = Math.min(
    buildingsPage,
    Math.max(1, Math.ceil(filteredBuildings.length / PAGE_SIZE)),
  );
  const paginatedBuildings = filteredBuildings.slice(
    (safeBuildingsPage - 1) * PAGE_SIZE,
    safeBuildingsPage * PAGE_SIZE,
  );

  const safeUnitsPage = Math.min(
    unitsPage,
    Math.max(1, Math.ceil(filteredUnits.length / PAGE_SIZE)),
  );
  const paginatedUnits = filteredUnits.slice(
    (safeUnitsPage - 1) * PAGE_SIZE,
    safeUnitsPage * PAGE_SIZE,
  );

  const statusBadgeVariant = (status: string) => {
    if (status === "active") return "success" as const;
    if (status === "inactive") return "warning" as const;
    return "neutral" as const;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeaderHelp
        title="Building & Units"
        helpText="Register buildings and units so homeowners can select their property during account setup. Archived records are stored in the Archived tab."
        actions={
          activeTab === "buildings" ? (
            <Button type="button" onClick={openNewBuildingForm}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Building</span>
            </Button>
          ) : activeTab === "units" ? (
            <Button
              type="button"
              onClick={openNewUnitForm}
              disabled={activeBuildings.length === 0}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Unit</span>
            </Button>
          ) : null
        }
      />

      {/* Top-Center Toast */}
      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Building and unit sections"
        className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[#D1D5DB] bg-white p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "buildings"}
          onClick={() => setActiveTab("buildings")}
          className={
            activeTab === "buildings"
              ? "inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-bold text-white transition-colors"
              : "inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-[#111827] transition-colors hover:bg-[#F5F8F6]"
          }
        >
          <Building2 className="h-4 w-4" />
          <span>Buildings ({activeBuildings.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "units"}
          onClick={() => setActiveTab("units")}
          className={
            activeTab === "units"
              ? "inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-bold text-white transition-colors"
              : "inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-[#111827] transition-colors hover:bg-[#F5F8F6]"
          }
        >
          <DoorOpen className="h-4 w-4" />
          <span>Units ({activeUnits.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "archived"}
          onClick={() => setActiveTab("archived")}
          className={
            activeTab === "archived"
              ? "inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-bold text-white transition-colors"
              : "inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-[#111827] transition-colors hover:bg-[#F5F8F6]"
          }
        >
          <Archive className="h-4 w-4" />
          <span>Archived ({archivedCount})</span>
        </button>
      </div>

      {/* Add/Edit Building Modal */}
      {showBuildingForm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="building-modal-title"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <h2
                id="building-modal-title"
                className="text-base font-bold text-[#111827]"
              >
                {editingBuildingId ? "Edit Building" : "Add Building"}
              </h2>
              <button
                type="button"
                onClick={() => setShowBuildingForm(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
                aria-label="Close building form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBuilding} className="space-y-4 p-5">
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

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowBuildingForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingBuilding}>
                  {savingBuilding ? "Saving..." : "Save Building"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Add/Edit Unit Modal */}
      {showUnitForm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unit-modal-title"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <h2
                id="unit-modal-title"
                className="text-base font-bold text-[#111827]"
              >
                {editingUnitId ? "Edit Unit" : "Add Unit"}
              </h2>
              <button
                type="button"
                onClick={() => setShowUnitForm(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
                aria-label="Close unit form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUnit} className="space-y-4 p-5">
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
                  {activeBuildings.map((b) => (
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

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowUnitForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingUnit}>
                  {savingUnit ? "Saving..." : "Save Unit"}
                </Button>
              </div>
            </form>
          </div>
        </div>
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
            <>
              <select
                value={buildingFilter}
                onChange={(e) => setBuildingFilter(e.target.value)}
                aria-label="Filter by building"
                className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#1F2937]"
              >
                <option value="all">All Buildings</option>
                {activeBuildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    Building {b.building_no}
                  </option>
                ))}
              </select>

              <select
                value={unitSort}
                onChange={(e) => setUnitSort(e.target.value as UnitSortOrder)}
                aria-label="Sort units"
                className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#1F2937]"
              >
                <option value="unit_asc">Sort: Unit No. (Low → High)</option>
                <option value="unit_desc">Sort: Unit No. (High → Low)</option>
                <option value="building_asc">Sort: Building &amp; Unit</option>
                <option value="owner_asc">Sort: Owner (A–Z)</option>
              </select>
            </>
          ) : null}

          {activeTab !== "archived" ? (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#1F2937]"
            >
              <option value="all">All Active Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          ) : null}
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
                {paginatedBuildings.map((b) => (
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
            <TablePagination
              totalItems={filteredBuildings.length}
              pageSize={PAGE_SIZE}
              currentPage={safeBuildingsPage}
              onPageChange={setBuildingsPage}
            />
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
                {paginatedUnits.map((u) => (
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
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit Details</span>
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busyRowId === u.id}
                          onClick={() => handleToggleUnitStatus(u)}
                        >
                          {busyRowId === u.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : null}
                          <span>
                            {busyRowId === u.id
                              ? "Saving..."
                              : u.status === "archived"
                                ? "Restore"
                                : "Archive"}
                          </span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <TablePagination
              totalItems={filteredUnits.length}
              pageSize={PAGE_SIZE}
              currentPage={safeUnitsPage}
              onPageChange={setUnitsPage}
            />
          </Card>
        )
      ) : null}

      {/* Archived Buildings & Units Tab */}
      {activeTab === "archived" ? (
        archivedCount === 0 ? (
          <EmptyState
            icon={Archive}
            title="No archived buildings or units"
            description="Archived buildings and units will be stored here instead of mixing with active properties."
          />
        ) : (
          <div className="space-y-6">
            {filteredArchivedUnits.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Archived Units ({filteredArchivedUnits.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Unit ID</TableHead>
                        <TableHead>Building</TableHead>
                        <TableHead>Unit No.</TableHead>
                        <TableHead>Owner</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredArchivedUnits.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="font-mono text-xs text-[#64748B]">
                            {u.unit_code}
                          </TableCell>
                          <TableCell className="font-medium">
                            Building {u.buildingNo}
                          </TableCell>
                          <TableCell>Unit {u.unit_no}</TableCell>
                          <TableCell>
                            {u.currentHomeowner?.fullName ?? (
                              <span className="text-[#64748B]">Unassigned</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="neutral">Archived</Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => handleToggleUnitStatus(u)}
                            >
                              Restore
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ) : null}

            {filteredArchivedBuildings.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Archived Buildings ({filteredArchivedBuildings.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Building ID</TableHead>
                        <TableHead>Building No.</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredArchivedBuildings.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell className="font-mono text-xs text-[#64748B]">
                            {b.building_code}
                          </TableCell>
                          <TableCell className="font-medium">
                            Building {b.building_no}
                          </TableCell>
                          <TableCell>{b.building_name ?? "—"}</TableCell>
                          <TableCell>
                            <Badge variant="neutral">Archived</Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => handleToggleBuildingStatus(b)}
                            >
                              Restore
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}
