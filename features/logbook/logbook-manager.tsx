"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  Download,
  Eye,
  History,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { RecordDetailsModal } from "@/components/logbook/record-details-modal";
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
import { PersonTypeBadge } from "@/components/ui/person-type-badge";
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
import { formatDistanceKm } from "@/lib/geo";
import { formatPhDateTime } from "@/lib/time";
import type { LogbookOverviewData } from "@/services/logbook.service";

type LogbookTab = "resident" | "guest" | "history" | "exports";
type HistorySubTab = "resident" | "guest";

export function LogbookManager({
  initialData,
  canExportAndDelete,
}: {
  initialData: LogbookOverviewData;
  canExportAndDelete: boolean;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<LogbookTab>("resident");
  const [historySubTab, setHistorySubTab] =
    React.useState<HistorySubTab>("resident");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [sortBy, setSortBy] = React.useState<
    | "check_in_desc"
    | "check_in_asc"
    | "check_out_desc"
    | "name_asc"
    | "unit_asc"
    | "duration_desc"
  >("check_in_desc");
  const [selectedLogId, setSelectedLogId] = React.useState<string | null>(null);
  const closeRecordDetails = React.useCallback(() => setSelectedLogId(null), []);
  const [residentPage, setResidentPage] = React.useState(1);
  const [guestPage, setGuestPage] = React.useState(1);
  const PAGE_SIZE = 10;

  // Weekly Export panel
  const [showExportPanel, setShowExportPanel] = React.useState(false);
  const [startDate, setStartDate] = React.useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [scope, setScope] = React.useState<"resident" | "guest" | "both">(
    "both",
  );
  const [exporting, setExporting] = React.useState(false);
  const [lastExportBatch, setLastExportBatch] = React.useState<{
    batchId: string;
    exportCode: string;
    eligibleCount: number;
  } | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  // Import History panel
  const [showImportPanel, setShowImportPanel] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const historyTotal =
    initialData.historicalResidentLogs.length +
    initialData.historicalGuestLogs.length;
  const radiusKm = (initialData.referenceRadiusMeters || 50) / 1000;
  const distanceColorClass = (
    availability: "available" | "unavailable" | null | undefined,
    distanceKm: number | null,
  ) => {
    if (availability !== "available" || distanceKm === null) {
      return "text-[#64748B]";
    }
    return distanceKm > radiusKm
      ? "font-semibold text-[#DC2626]"
      : "font-semibold text-[#15803D]";
  };

  async function handleWeeklyExport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setExporting(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/exports/weekly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startDate, endDate, scope }),
      });

      if (!response.ok) {
        const err = (await response.json()) as { error?: string };
        setFeedback({
          type: "error",
          text: err.error ?? "Unable to generate weekly export.",
        });
        return;
      }

      const batchId = response.headers.get("X-Export-Batch-Id") ?? "";
      const exportCode = response.headers.get("X-Export-Code") ?? "";
      const resCount = Number(
        response.headers.get("X-Export-Resident-Count") ?? 0,
      );
      const guestCount = Number(
        response.headers.get("X-Export-Guest-Count") ?? 0,
      );

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Resident-Guest-Logs_${startDate}_to_${endDate}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);

      setLastExportBatch({
        batchId,
        exportCode,
        eligibleCount: resCount + guestCount,
      });
      setFeedback({
        type: "success",
        text: `Exported ${resCount} resident and ${guestCount} guest completed records (${exportCode}). Store this file securely because it contains personal information.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error during export." });
    } finally {
      setExporting(false);
    }
  }

  async function handleConfirmDeleteBatch() {
    if (!lastExportBatch) return;
    setDeleting(true);
    setFeedback(null);

    try {
      const res = await fetch(
        `/api/exports/${lastExportBatch.batchId}/delete`,
        {
          method: "POST",
        },
      );
      const payload = (await res.json()) as {
        data?: { deletedCount: number; exportCode: string };
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to delete exported records.",
        });
        return;
      }

      setLastExportBatch(null);
      setFeedback({
        type: "success",
        text: `Deleted ${payload.data.deletedCount} completed logs for ${payload.data.exportCode}. Active check-ins and master records remain protected.`,
      });
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  async function handleImportHistory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem(
      "historyFile",
    ) as HTMLInputElement | null;
    const file = fileInput?.files?.[0];
    if (!file) return;

    setImporting(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/imports/history", {
        method: "POST",
        body: formData,
      });
      const payload = (await res.json()) as {
        data?: {
          importCode: string;
          importedCount: number;
          duplicateCount: number;
          invalidCount: number;
        };
        error?: string;
      };

      if (!res.ok || !payload.data) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to import history file.",
        });
        return;
      }

      setShowImportPanel(false);
      setActiveTab("history");
      setFeedback({
        type: "success",
        text: `Import ${payload.data.importCode} complete: ${payload.data.importedCount} imported, ${payload.data.duplicateCount} duplicates skipped, ${payload.data.invalidCount} invalid.`,
      });
      router.refresh();
    } finally {
      setImporting(false);
    }
  }

  const filteredResidentLogs = initialData.residentLogs
    .filter((l) => {
      if (statusFilter !== "all" && l.entry_status !== statusFilter)
        return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return `${l.snapshot_resident_code} ${l.snapshot_resident_name} ${l.snapshot_building_no} ${l.snapshot_unit_no}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "check_in_asc")
        return a.check_in_at.localeCompare(b.check_in_at);
      if (sortBy === "check_out_desc")
        return (b.check_out_at ?? "").localeCompare(a.check_out_at ?? "");
      if (sortBy === "name_asc")
        return a.snapshot_resident_name.localeCompare(b.snapshot_resident_name);
      if (sortBy === "unit_asc") {
        const uCmp = a.snapshot_unit_no.localeCompare(
          b.snapshot_unit_no,
          undefined,
          { numeric: true, sensitivity: "base" },
        );
        return uCmp !== 0
          ? uCmp
          : a.snapshot_building_no.localeCompare(
              b.snapshot_building_no,
              undefined,
              { numeric: true, sensitivity: "base" },
            );
      }
      if (sortBy === "duration_desc")
        return (b.duration_minutes ?? -1) - (a.duration_minutes ?? -1);
      return b.check_in_at.localeCompare(a.check_in_at);
    });

  const filteredGuestLogs = initialData.guestLogs
    .filter((l) => {
      if (statusFilter !== "all" && l.entry_status !== statusFilter)
        return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return `${l.snapshot_guest_name} ${l.snapshot_host_resident_name} ${l.snapshot_building_no} ${l.snapshot_unit_no} ${l.snapshot_purpose_of_visit}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "check_in_asc")
        return a.check_in_at.localeCompare(b.check_in_at);
      if (sortBy === "check_out_desc")
        return (b.check_out_at ?? "").localeCompare(a.check_out_at ?? "");
      if (sortBy === "name_asc")
        return a.snapshot_guest_name.localeCompare(b.snapshot_guest_name);
      if (sortBy === "unit_asc") {
        const uCmp = a.snapshot_unit_no.localeCompare(
          b.snapshot_unit_no,
          undefined,
          { numeric: true, sensitivity: "base" },
        );
        return uCmp !== 0
          ? uCmp
          : a.snapshot_building_no.localeCompare(
              b.snapshot_building_no,
              undefined,
              { numeric: true, sensitivity: "base" },
            );
      }
      if (sortBy === "duration_desc")
        return (b.duration_minutes ?? -1) - (a.duration_minutes ?? -1);
      return b.check_in_at.localeCompare(a.check_in_at);
    });

  const safeResidentPage = Math.min(
    residentPage,
    Math.max(1, Math.ceil(filteredResidentLogs.length / PAGE_SIZE)),
  );
  const paginatedResidentLogs = filteredResidentLogs.slice(
    (safeResidentPage - 1) * PAGE_SIZE,
    safeResidentPage * PAGE_SIZE,
  );

  const safeGuestPage = Math.min(
    guestPage,
    Math.max(1, Math.ceil(filteredGuestLogs.length / PAGE_SIZE)),
  );
  const paginatedGuestLogs = filteredGuestLogs.slice(
    (safeGuestPage - 1) * PAGE_SIZE,
    safeGuestPage * PAGE_SIZE,
  );

  return (
    <div className="space-y-5">
      {/* Clean Action Bar (Admin-only Export & Import — no redundant Logbook header) */}
      {canExportAndDelete ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setShowImportPanel((prev) => !prev);
              setShowExportPanel(false);
            }}
          >
            <Upload className="h-4 w-4" />
            <span>Import History</span>
          </Button>
          <Button
            type="button"
            onClick={() => {
              setShowExportPanel((prev) => !prev);
              setShowImportPanel(false);
            }}
          >
            <Download className="h-4 w-4" />
            <span>Weekly Export</span>
          </Button>
        </div>
      ) : null}

      {/* 3 Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-sm text-[#64748B]">Resident logs</p>
            <p className="mt-1 text-2xl font-semibold text-[#15803D]">
              {initialData.residentLogs.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-sm text-[#64748B]">Guest logs</p>
            <p className="mt-1 text-2xl font-semibold text-[#15803D]">
              {initialData.guestLogs.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-sm text-[#64748B]">History logs</p>
            <p className="mt-1 text-2xl font-semibold text-[#15803D]">
              {historyTotal}
            </p>
          </CardContent>
        </Card>
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Weekly Export & Optional Safe Deletion Panel */}
      {showExportPanel ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Weekly Excel Export</CardTitle>
              <CardDescription>
                Export completed logs to a signed .xlsx workbook. Export and
                Keep Records is the default option.
              </CardDescription>
            </div>
            <button
              type="button"
              onClick={() => setShowExportPanel(false)}
              aria-label="Close export panel"
            >
              <X className="h-4 w-4 text-[#64748B]" />
            </button>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleWeeklyExport}
              className="grid gap-4 sm:grid-cols-4 sm:items-end"
            >
              <div className="space-y-1.5">
                <Label htmlFor="exp-start" required>
                  Start Date
                </Label>
                <Input
                  id="exp-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-end" required>
                  End Date
                </Label>
                <Input
                  id="exp-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-scope" required>
                  Records to Export
                </Label>
                <select
                  id="exp-scope"
                  value={scope}
                  onChange={(e) =>
                    setScope(e.target.value as "resident" | "guest" | "both")
                  }
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                >
                  <option value="both">Resident and Guest Logs</option>
                  <option value="resident">Resident Logs Only</option>
                  <option value="guest">Guest Logs Only</option>
                </select>
              </div>
              <Button type="submit" disabled={exporting}>
                <Download className="h-4 w-4" />
                <span>{exporting ? "Exporting..." : "Export Excel"}</span>
              </Button>
            </form>

            {lastExportBatch ? (
              <div className="rounded-xl border border-[#FECACA] bg-[#FEE2E2]/40 p-4 space-y-3">
                <div className="flex items-start gap-2 text-sm text-[#991B1B]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Verify the downloaded file before you delete these records.
                    The system cannot recover deleted records without an export
                    file.
                  </p>
                </div>
                <p className="text-xs text-[#64748B]">
                  Export Batch: <strong>{lastExportBatch.exportCode}</strong> ·
                  Eligible completed logs:{" "}
                  <strong>{lastExportBatch.eligibleCount}</strong> (open
                  check-ins and master records will NOT be deleted).
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setLastExportBatch(null)}
                  >
                    Keep Records (Default)
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={deleting || lastExportBatch.eligibleCount === 0}
                    onClick={handleConfirmDeleteBatch}
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>
                      {deleting ? "Deleting..." : "Delete Records"}
                    </span>
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Historical Excel Import Panel */}
      {showImportPanel ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Import Historical Excel Export</CardTitle>
              <CardDescription>
                Upload a verified .xlsx file generated by this system to restore
                completed logs into History Logs without altering current entry
                status.
              </CardDescription>
            </div>
            <button
              type="button"
              onClick={() => setShowImportPanel(false)}
              aria-label="Close import panel"
            >
              <X className="h-4 w-4 text-[#64748B]" />
            </button>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleImportHistory}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="historyFile" required>
                  Select Exported Excel File (.xlsx)
                </Label>
                <Input
                  id="historyFile"
                  name="historyFile"
                  type="file"
                  accept=".xlsx"
                  required
                />
              </div>
              <Button type="submit" disabled={importing}>
                <Upload className="h-4 w-4" />
                <span>{importing ? "Verifying & Importing..." : "Import"}</span>
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* 4 Main Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[#D1D5DB] bg-white p-1.5">
        {(
          [
            { id: "resident", label: "Resident Logs" },
            { id: "guest", label: "Guest Logs" },
            { id: "history", label: "History Logs" },
            { id: "exports", label: "Export History" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={
              activeTab === tab.id
                ? "min-h-[40px] rounded-lg bg-[#15803D] px-4 py-2 text-sm font-bold text-white transition-colors"
                : "min-h-[40px] rounded-lg px-4 py-2 text-sm font-bold text-[#111827] transition-colors hover:bg-[#F5F8F6]"
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Status Filter for Operational Logs */}
      {activeTab === "resident" || activeTab === "guest" ? (
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, building, unit, or purpose..."
                className="pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by entry status"
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
            >
              <option value="all">All Entry Statuses</option>
              <option value="checked_in">Checked In</option>
              <option value="checked_out">Checked Out</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as
                    | "check_in_desc"
                    | "check_in_asc"
                    | "check_out_desc"
                    | "name_asc"
                    | "unit_asc"
                    | "duration_desc",
                )
              }
              aria-label="Sort logbook records"
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#1F2937]"
            >
              <option value="check_in_desc">Sort: Latest Check-In</option>
              <option value="check_in_asc">Sort: Oldest Check-In</option>
              <option value="check_out_desc">Sort: Latest Check-Out</option>
              <option value="name_asc">Sort: Name (A–Z)</option>
              <option value="unit_asc">Sort: Unit No. (Low → High)</option>
              <option value="duration_desc">Sort: Time Inside (Longest)</option>
            </select>
          </CardContent>
        </Card>
      ) : null}

      {/* Resident Logs Tab */}
      {activeTab === "resident" ? (
        filteredResidentLogs.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No resident logs recorded"
            description="Resident check-in and check-out records will appear here."
          />
        ) : (
          <Card>
            {/* Mobile Card View (Zero Horizontal Scroll) */}
            <div className="divide-y divide-[#E5E7EB] md:hidden">
              {paginatedResidentLogs.map((l) => (
                <div key={l.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#111827]">
                        {l.snapshot_resident_name}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <PersonTypeBadge type={l.personType} />
                        <span className="font-mono text-[11px] text-[#4B5563]">
                          {l.snapshot_resident_code}
                        </span>
                      </div>
                      <p className="font-semibold text-[#4B5563]">
                        Bldg {l.snapshot_building_no} · Unit {l.snapshot_unit_no}
                      </p>
                    </div>
                    <Badge
                      variant={
                        l.entry_status === "checked_in" ? "success" : "neutral"
                      }
                    >
                      {l.entry_status === "checked_in"
                        ? "Checked In"
                        : "Checked Out"}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F5F8F6] p-2.5">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                        Check-In
                      </span>
                      <span className="font-semibold text-[#111827]">
                        {formatPhDateTime(l.check_in_at)}
                      </span>
                      <span
                        className={`block text-[11px] ${distanceColorClass(
                          l.check_in_location_availability,
                          l.check_in_distance_km,
                        )}`}
                      >
                        {l.check_in_location_availability === "available" &&
                        l.check_in_distance_km !== null
                          ? `${formatDistanceKm(l.check_in_distance_km)} ${l.check_in_distance_km > radiusKm ? "far" : "near"}`
                          : "Location unavailable"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                        Check-Out
                      </span>
                      <span className="font-semibold text-[#111827]">
                        {l.check_out_at ? formatPhDateTime(l.check_out_at) : "—"}
                      </span>
                      {l.check_out_at ? (
                        <span
                          className={`block text-[11px] ${distanceColorClass(
                            l.check_out_location_availability,
                            l.check_out_distance_km,
                          )}`}
                        >
                          {l.check_out_location_availability === "available" &&
                          l.check_out_distance_km !== null
                            ? `${formatDistanceKm(l.check_out_distance_km)} ${l.check_out_distance_km > radiusKm ? "far" : "near"}`
                            : "Location unavailable"}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge
                      variant={
                        l.recording_method === "guard_assisted"
                          ? "info"
                          : "neutral"
                      }
                    >
                      {l.recording_method === "guard_assisted"
                        ? `Guard: ${l.recorded_by_name ?? "Staff"}`
                        : "Self-Service"}
                    </Badge>
                    {l.duration_minutes !== null ? (
                      <span className="font-semibold text-[#4B5563]">
                        Time Inside: {l.duration_minutes} min
                      </span>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedLogId(l.id)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>View</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Person</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Check-In</TableHead>
                    <TableHead>Check-Out</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Time Inside</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedResidentLogs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-semibold">
                        <div>{l.snapshot_resident_name}</div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <PersonTypeBadge type={l.personType} />
                          <span className="font-mono text-[11px] font-medium text-[#4B5563]">
                            {l.snapshot_resident_code}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        Bldg {l.snapshot_building_no} · Unit {l.snapshot_unit_no}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold text-[#111827]">
                          {formatPhDateTime(l.check_in_at)}
                        </div>
                        <div
                          className={distanceColorClass(
                            l.check_in_location_availability,
                            l.check_in_distance_km,
                          )}
                        >
                          {l.check_in_location_availability === "available" &&
                          l.check_in_distance_km !== null
                            ? `${formatDistanceKm(l.check_in_distance_km)} ${l.check_in_distance_km > radiusKm ? "far from" : "near"} ${l.snapshot_reference_location ?? l.snapshot_check_in_location}`
                            : "Location unavailable"}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {l.check_out_at ? (
                          <>
                            <div className="font-semibold text-[#111827]">
                              {formatPhDateTime(l.check_out_at)}
                            </div>
                            <div
                              className={distanceColorClass(
                                l.check_out_location_availability,
                                l.check_out_distance_km,
                              )}
                            >
                              {l.check_out_location_availability === "available" &&
                              l.check_out_distance_km !== null
                                ? `${formatDistanceKm(l.check_out_distance_km)} ${l.check_out_distance_km > radiusKm ? "far from" : "near"} ${l.snapshot_reference_location ?? l.snapshot_check_out_location ?? "location"}`
                                : "Location unavailable"}
                            </div>
                          </>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge
                          variant={
                            l.recording_method === "guard_assisted"
                              ? "info"
                              : "neutral"
                          }
                        >
                          {l.recording_method === "guard_assisted"
                            ? "Guard-Assisted"
                            : "Self-Service"}
                        </Badge>
                        {l.recording_method === "guard_assisted" &&
                        l.recorded_by_name ? (
                          <div className="mt-1 font-medium text-[#4B5563]">
                            Guard: {l.recorded_by_name}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {l.duration_minutes !== null
                          ? `${l.duration_minutes} min`
                          : "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge
                          variant={
                            l.entry_status === "checked_in"
                              ? "success"
                              : "neutral"
                          }
                        >
                          {l.entry_status === "checked_in"
                            ? "Checked In"
                            : "Checked Out"}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedLogId(l.id)}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <TablePagination
              totalItems={filteredResidentLogs.length}
              pageSize={PAGE_SIZE}
              currentPage={safeResidentPage}
              onPageChange={setResidentPage}
            />
          </Card>
        )
      ) : null}

      {/* Guest Logs Tab */}
      {activeTab === "guest" ? (
        filteredGuestLogs.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No guest logs recorded"
            description="Guest check-in and check-out records with host resident details will appear here."
          />
        ) : (
          <Card>
            {/* Mobile Card View for Guest Logs */}
            <div className="divide-y divide-[#E5E7EB] md:hidden">
              {paginatedGuestLogs.map((l) => (
                <div key={l.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#111827]">
                        {l.snapshot_guest_name}
                      </p>
                      <PersonTypeBadge type="Guest" className="mt-0.5" />
                      <p className="font-semibold text-[#4B5563]">
                        Host: {l.snapshot_host_resident_name} · Bldg{" "}
                        {l.snapshot_building_no} · Unit {l.snapshot_unit_no}
                      </p>
                      <p className="text-[#4B5563]">
                        Purpose: {l.snapshot_purpose_of_visit}
                      </p>
                    </div>
                    <Badge
                      variant={
                        l.entry_status === "checked_in" ? "success" : "neutral"
                      }
                    >
                      {l.entry_status === "checked_in"
                        ? "Checked In"
                        : "Checked Out"}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F5F8F6] p-2.5">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                        Check-In
                      </span>
                      <span className="font-semibold text-[#111827]">
                        {formatPhDateTime(l.check_in_at)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                        Check-Out
                      </span>
                      <span className="font-semibold text-[#111827]">
                        {l.check_out_at ? formatPhDateTime(l.check_out_at) : "—"}
                      </span>
                    </div>
                  </div>
                  <Badge
                    variant={
                      l.recording_method === "guard_assisted"
                        ? "info"
                        : "neutral"
                    }
                  >
                    {l.recording_method === "guard_assisted"
                      ? `Guard: ${l.recorded_by_name ?? "Staff"}`
                      : "Self-Service"}
                  </Badge>
                </div>
              ))}
            </div>

            {/* Desktop Table View for Guest Logs */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Guest</TableHead>
                    <TableHead>Host Resident</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Check-In</TableHead>
                    <TableHead>Check-Out</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedGuestLogs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-semibold">
                        {l.snapshot_guest_name}
                        <div className="mt-1"><PersonTypeBadge type="Guest" /></div>
                      </TableCell>
                      <TableCell>{l.snapshot_host_resident_name}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        Bldg {l.snapshot_building_no} · Unit {l.snapshot_unit_no}
                      </TableCell>
                      <TableCell>{l.snapshot_purpose_of_visit}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs font-semibold text-[#111827]">
                        {formatPhDateTime(l.check_in_at)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs font-semibold text-[#111827]">
                        {l.check_out_at
                          ? formatPhDateTime(l.check_out_at)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge
                          variant={
                            l.recording_method === "guard_assisted"
                              ? "info"
                              : "neutral"
                          }
                        >
                          {l.recording_method === "guard_assisted"
                            ? "Guard-Assisted"
                            : "Self-Service"}
                        </Badge>
                        {l.recording_method === "guard_assisted" &&
                        l.recorded_by_name ? (
                          <div className="mt-1 font-medium text-[#4B5563]">
                            Guard: {l.recorded_by_name}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge
                          variant={
                            l.entry_status === "checked_in"
                              ? "success"
                              : "neutral"
                          }
                        >
                          {l.entry_status === "checked_in"
                            ? "Checked In"
                            : "Checked Out"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <TablePagination
              totalItems={filteredGuestLogs.length}
              pageSize={PAGE_SIZE}
              currentPage={safeGuestPage}
              onPageChange={setGuestPage}
            />
          </Card>
        )
      ) : null}

      {/* History Logs Tab */}
      {activeTab === "history" ? (
        <div className="space-y-4">
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={historySubTab === "resident" ? "default" : "secondary"}
              onClick={() => setHistorySubTab("resident")}
            >
              Resident History ({initialData.historicalResidentLogs.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={historySubTab === "guest" ? "default" : "secondary"}
              onClick={() => setHistorySubTab("guest")}
            >
              Guest History ({initialData.historicalGuestLogs.length})
            </Button>
          </div>

          {historySubTab === "resident" ? (
            initialData.historicalResidentLogs.length === 0 ? (
              <EmptyState
                icon={History}
                title="No imported resident history"
                description="Use Import History to restore previously exported resident logs."
              />
            ) : (
              <Card>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Person</TableHead>
                      <TableHead>Original Property</TableHead>
                      <TableHead>Check-In</TableHead>
                      <TableHead>Check-Out</TableHead>
                      <TableHead>Transport &amp; Vehicle</TableHead>
                      <TableHead>Pets</TableHead>
                      <TableHead>Original Export</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {initialData.historicalResidentLogs.map((h) => (
                      <TableRow key={h.id}>
                        <TableCell className="font-medium">
                          {h.original_resident_name}
                          <div className="mt-1"><PersonTypeBadge type={h.personType} /></div>
                        </TableCell>
                        <TableCell>
                          Bldg {h.original_building_no} · Unit{" "}
                          {h.original_unit_no}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          {formatPhDateTime(h.check_in_at)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          {formatPhDateTime(h.check_out_at)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>
                            In:{" "}
                            {h.check_in_vehicle_summary ||
                              h.check_in_transport_mode ||
                              "—"}
                          </div>
                          {h.check_out_vehicle_summary ||
                          h.check_out_transport_mode ? (
                            <div className="text-[#64748B]">
                              Out:{" "}
                              {h.check_out_vehicle_summary ||
                                h.check_out_transport_mode}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs">
                          {h.accompanying_pets_summary || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {h.original_export_code}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )
          ) : initialData.historicalGuestLogs.length === 0 ? (
            <EmptyState
              icon={History}
              title="No imported guest history"
              description="Use Import History to restore previously exported guest logs."
            />
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Guest</TableHead>
                    <TableHead>Host Resident</TableHead>
                    <TableHead>Original Property</TableHead>
                    <TableHead>Check-In</TableHead>
                    <TableHead>Original Export</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {initialData.historicalGuestLogs.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="font-medium">
                        {h.original_guest_name}
                        <div className="mt-1"><PersonTypeBadge type="Guest" /></div>
                      </TableCell>
                      <TableCell>{h.original_host_resident_name}</TableCell>
                      <TableCell>
                        Bldg {h.original_building_no} · Unit{" "}
                        {h.original_unit_no}
                      </TableCell>
                      <TableCell className="text-xs">
                        {new Date(h.check_in_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {h.original_export_code}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      ) : null}

      {/* Export History Tab */}
      {activeTab === "exports" ? (
        initialData.exportBatches.length === 0 ? (
          <EmptyState
            icon={Download}
            title="No exports generated yet"
            description="Run Weekly Export to generate a signed Excel archive of completed logs."
          />
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Export ID</TableHead>
                  <TableHead>Date Range</TableHead>
                  <TableHead>File Name</TableHead>
                  <TableHead>Exported</TableHead>
                  <TableHead>Deleted</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {initialData.exportBatches.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-mono text-xs">
                      {b.export_code}
                    </TableCell>
                    <TableCell className="text-xs">
                      {b.start_date} to {b.end_date}
                    </TableCell>
                    <TableCell className="text-xs">{b.file_name}</TableCell>
                    <TableCell>
                      {b.resident_record_count + b.guest_record_count}
                    </TableCell>
                    <TableCell>{b.deleted_record_count}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          b.status === "deleted" ? "warning" : "success"
                        }
                        className="capitalize"
                      >
                        {b.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )
      ) : null}
      <RecordDetailsModal logId={selectedLogId} onClose={closeRecordDetails} />
    </div>
  );
}
