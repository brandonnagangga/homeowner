"use client";

import * as React from "react";
import Link from "next/link";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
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
import { TablePagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPhDateTime } from "@/lib/time";
import type { LogbookOverviewData } from "@/services/logbook.service";
import type { ResidentListItem } from "@/services/resident.service";

type ReportType =
  | "resident_masterlist"
  | "resident_activity"
  | "guest_activity"
  | "residents_checked_in"
  | "guests_checked_in";

export function ReportsView({
  residents,
  logbook,
}: {
  residents: ResidentListItem[];
  logbook: LogbookOverviewData;
}) {
  const [reportType, setReportType] = React.useState<ReportType>(
    "resident_masterlist",
  );
  const [exporting, setExporting] = React.useState(false);
  const [currentPage, setCurrentPage] = React.useState(1);
  const PAGE_SIZE = 10;

  const openResidents = logbook.residentLogs.filter(
    (l) => l.entry_status === "checked_in" && l.check_out_at === null,
  );
  const openGuests = logbook.guestLogs.filter(
    (l) => l.entry_status === "checked_in" && l.check_out_at === null,
  );

  async function handleExportExcel() {
    let title = "Report";
    let subtitle = "Valley View Township Portal";
    let sheetName = "Report";
    let headers: string[] = [];
    let rows: string[][] = [];
    let fileName = "valley-view-report.xlsx";

    if (reportType === "resident_masterlist") {
      title = "Resident Masterlist";
      subtitle = "Registered household residents sorted by building and unit";
      sheetName = "Resident Masterlist";
      headers = [
        "Resident ID",
        "Full Name",
        "Building No.",
        "Unit No.",
        "Homeowner",
        "Status",
      ];
      rows = [...residents]
        .sort((a, b) => {
          const bCmp = a.buildingNo.localeCompare(b.buildingNo, undefined, {
            numeric: true,
          });
          if (bCmp !== 0) return bCmp;
          return a.unitNo.localeCompare(b.unitNo, undefined, { numeric: true });
        })
        .map((r) => [
          r.resident_code,
          r.fullName,
          `Building ${r.buildingNo}`,
          `Unit ${r.unitNo}`,
          r.homeownerName,
          r.status === "active" ? "Active" : r.status,
        ]);
      fileName = "valley-view-resident-masterlist.xlsx";
    } else if (
      reportType === "resident_activity" ||
      reportType === "residents_checked_in"
    ) {
      const source =
        reportType === "residents_checked_in"
          ? openResidents
          : logbook.residentLogs;
      title =
        reportType === "residents_checked_in"
          ? "Residents Currently Inside"
          : "Resident Entry & Exit Activity";
      subtitle = "Recorded resident check-in and check-out logs (Philippine Time)";
      sheetName = "Resident Activity";
      headers = [
        "Resident ID",
        "Resident Name",
        "Building No.",
        "Unit No.",
        "Check-In (PHT)",
        "Check-Out (PHT)",
        "Status",
      ];
      rows = source.map((l) => [
        l.snapshot_resident_code,
        l.snapshot_resident_name,
        `Building ${l.snapshot_building_no}`,
        `Unit ${l.snapshot_unit_no}`,
        formatPhDateTime(l.check_in_at),
        l.check_out_at ? formatPhDateTime(l.check_out_at) : "—",
        l.entry_status === "checked_in" ? "Checked In" : "Checked Out",
      ]);
      fileName = `valley-view-${reportType.replaceAll("_", "-")}.xlsx`;
    } else {
      const source =
        reportType === "guests_checked_in" ? openGuests : logbook.guestLogs;
      title =
        reportType === "guests_checked_in"
          ? "Guests Currently Inside"
          : "Guest Entry & Exit Activity";
      subtitle = "Recorded guest visits with host resident details (Philippine Time)";
      sheetName = "Guest Activity";
      headers = [
        "Guest Name",
        "Host Resident",
        "Building No.",
        "Unit No.",
        "Purpose",
        "Check-In (PHT)",
        "Check-Out (PHT)",
        "Status",
      ];
      rows = source.map((l) => [
        l.snapshot_guest_name,
        l.snapshot_host_resident_name,
        `Building ${l.snapshot_building_no}`,
        `Unit ${l.snapshot_unit_no}`,
        l.snapshot_purpose_of_visit,
        formatPhDateTime(l.check_in_at),
        l.check_out_at ? formatPhDateTime(l.check_out_at) : "—",
        l.entry_status === "checked_in" ? "Checked In" : "Checked Out",
      ]);
      fileName = `valley-view-${reportType.replaceAll("_", "-")}.xlsx`;
    }

    setExporting(true);
    try {
      const res = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          subtitle,
          sheetName,
          fileName,
          headers,
          rows,
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
            Reports
          </h2>
          <p className="text-sm text-[#64748B]">
            Generate resident masterlists and recorded entry and exit reports.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting}
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{exporting ? "Exporting..." : "Export Excel"}</span>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/logbook">
              <FileSpreadsheet className="h-4 w-4" />
              <span>Weekly Excel Export</span>
            </Link>
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            <span>Print Report</span>
          </Button>
        </div>
      </div>

      {/* Report Selector */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[#D1D5DB] bg-white p-1.5">
        {(
          [
            {
              id: "resident_masterlist",
              label: `Resident Masterlist (${residents.length})`,
            },
            {
              id: "resident_activity",
              label: `Resident Entry & Exit (${logbook.residentLogs.length})`,
            },
            {
              id: "guest_activity",
              label: `Guest Entry & Exit (${logbook.guestLogs.length})`,
            },
            {
              id: "residents_checked_in",
              label: `Residents Checked In (${openResidents.length})`,
            },
            {
              id: "guests_checked_in",
              label: `Guests Checked In (${openGuests.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setReportType(tab.id)}
            className={
              reportType === tab.id
                ? "min-h-[40px] rounded-lg bg-[#15803D] px-3.5 py-2 text-sm font-bold text-white transition-colors"
                : "min-h-[40px] rounded-lg px-3.5 py-2 text-sm font-bold text-[#111827] transition-colors hover:bg-[#F5F8F6]"
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Report Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#15803D]">
            <BarChart3 className="h-5 w-5" />
            <CardTitle>
              {reportType === "resident_masterlist"
                ? "Resident Masterlist"
                : reportType === "resident_activity"
                  ? "Resident Entry and Exit Report"
                  : reportType === "guest_activity"
                    ? "Guest Entry and Exit Report"
                    : reportType === "residents_checked_in"
                      ? "Residents Currently Checked In"
                      : "Guests Currently Checked In"}
            </CardTitle>
          </div>
          <CardDescription>
            Generated from live database records. Open entry records represent
            recorded activity, not guaranteed physical presence.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {reportType === "resident_masterlist" ? (
            <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resident ID</TableHead>
                  <TableHead>Full Name</TableHead>
                  <TableHead>Building No.</TableHead>
                  <TableHead>Unit No.</TableHead>
                  <TableHead>Homeowner</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {residents.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-8 text-center text-sm text-[#64748B]"
                    >
                      No resident records available.
                    </TableCell>
                  </TableRow>
                ) : (
                  residents
                    .slice(
                      (Math.min(
                        currentPage,
                        Math.max(1, Math.ceil(residents.length / PAGE_SIZE)),
                      ) -
                        1) *
                        PAGE_SIZE,
                      Math.min(
                        currentPage,
                        Math.max(1, Math.ceil(residents.length / PAGE_SIZE)),
                      ) * PAGE_SIZE,
                    )
                    .map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">
                        {r.resident_code}
                      </TableCell>
                      <TableCell className="font-medium">
                        {r.fullName}
                      </TableCell>
                      <TableCell>Building {r.buildingNo}</TableCell>
                      <TableCell>Unit {r.unitNo}</TableCell>
                      <TableCell>{r.homeownerName}</TableCell>
                      <TableCell>
                        <Badge
                          variant={r.status === "active" ? "success" : "neutral"}
                          className="capitalize"
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            <TablePagination
              totalItems={residents.length}
              pageSize={PAGE_SIZE}
              currentPage={currentPage}
              onPageChange={setCurrentPage}
            />
            </>
          ) : reportType === "resident_activity" ||
            reportType === "residents_checked_in" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resident</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead>Check-In</TableHead>
                  <TableHead>Check-Out</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(reportType === "residents_checked_in"
                  ? openResidents
                  : logbook.residentLogs
                ).length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-8 text-center text-sm text-[#64748B]"
                    >
                      No matching resident transactions.
                    </TableCell>
                  </TableRow>
                ) : (
                  (reportType === "residents_checked_in"
                    ? openResidents
                    : logbook.residentLogs
                  ).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium">
                        {l.snapshot_resident_name}
                      </TableCell>
                      <TableCell>
                        Bldg {l.snapshot_building_no} · Unit {l.snapshot_unit_no}
                      </TableCell>
                      <TableCell className="text-xs">
                        {new Date(l.check_in_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-xs">
                        {l.check_out_at
                          ? new Date(l.check_out_at).toLocaleString()
                          : "—"}
                      </TableCell>
                      <TableCell>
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
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Guest</TableHead>
                  <TableHead>Host Resident</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Check-In</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(reportType === "guests_checked_in"
                  ? openGuests
                  : logbook.guestLogs
                ).length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-8 text-center text-sm text-[#64748B]"
                    >
                      No matching guest transactions.
                    </TableCell>
                  </TableRow>
                ) : (
                  (reportType === "guests_checked_in"
                    ? openGuests
                    : logbook.guestLogs
                  ).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium">
                        {l.snapshot_guest_name}
                      </TableCell>
                      <TableCell>{l.snapshot_host_resident_name}</TableCell>
                      <TableCell>
                        Bldg {l.snapshot_building_no} · Unit {l.snapshot_unit_no}
                      </TableCell>
                      <TableCell>{l.snapshot_purpose_of_visit}</TableCell>
                      <TableCell className="text-xs">
                        {new Date(l.check_in_at).toLocaleString()}
                      </TableCell>
                      <TableCell>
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
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
