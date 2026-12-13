"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ResidentProfileDetail } from "@/services/resident.service";

type ProfileTab =
  | "personal"
  | "emergency"
  | "property"
  | "guests"
  | "logbook"
  | "history";

export function ResidentProfileView({
  profile,
}: {
  profile: ResidentProfileDetail;
}) {
  const [activeTab, setActiveTab] = React.useState<ProfileTab>("personal");

  return (
    <div className="space-y-6">
      {/* Profile Header */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold text-[#111827]">
                {profile.resident.fullName}
              </h2>
              <Badge
                variant={
                  profile.resident.status === "active" ? "success" : "neutral"
                }
                className="capitalize"
              >
                {profile.resident.status}
              </Badge>
            </div>
            <p className="text-sm font-medium text-[#4B5563]">
              <span className="font-mono">{profile.resident.resident_code}</span>{" "}
              · Building {profile.resident.buildingNo} · Unit{" "}
              {profile.resident.unitNo}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="secondary">
              <Link href="/residents">
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Residents</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 6 Profile Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-2">
        {(
          [
            { id: "personal", label: "Personal Information" },
            { id: "emergency", label: "Emergency Contact" },
            { id: "property", label: "Property Information" },
            { id: "guests", label: `Guests (${profile.guests.length})` },
            { id: "logbook", label: `Logbook (${profile.logs.length})` },
            {
              id: "history",
              label: `History Logs (${profile.historyLogs.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={
              activeTab === tab.id
                ? "rounded-lg bg-[#DCFCE7] px-3.5 py-2 text-sm font-medium text-[#15803D]"
                : "rounded-lg px-3.5 py-2 text-sm text-[#64748B] hover:bg-white hover:text-[#1F2937]"
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "personal" ? (
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-[#64748B]">Relationship to Owner</p>
              <p className="font-medium">
                {profile.resident.relationship_to_owner}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Date of Birth</p>
              <p className="font-medium">
                {profile.resident.date_of_birth ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Gender / Civil Status</p>
              <p className="font-medium">
                {[profile.resident.gender, profile.resident.civil_status]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Mobile Number</p>
              <p className="font-medium">
                {profile.resident.mobile_number ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Email Address</p>
              <p className="font-medium">{profile.resident.email ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Company / Position</p>
              <p className="font-medium">
                {[profile.resident.company_name, profile.resident.position]
                  .filter(Boolean)
                  .join(" — ") || "—"}
              </p>
            </div>
            <div className="sm:col-span-3">
              <p className="text-xs text-[#64748B]">Work Address</p>
              <p className="font-medium">
                {profile.resident.work_address ?? "—"}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "emergency" ? (
        <Card>
          <CardHeader>
            <CardTitle>Emergency Contact</CardTitle>
          </CardHeader>
          <CardContent>
            {profile.emergencyContacts.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No emergency contact recorded.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {profile.emergencyContacts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-[#E5E7EB] p-4 text-sm"
                  >
                    <p className="font-semibold text-[#1F2937]">{c.fullName}</p>
                    <p className="text-xs text-[#64748B]">{c.relationship}</p>
                    <p className="mt-2 font-medium text-[#15803D]">
                      {c.contact_number}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "property" ? (
        <Card>
          <CardHeader>
            <CardTitle>Property Information</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-[#64748B]">Building No.</p>
              <p className="font-medium">
                Building {profile.resident.buildingNo}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Unit No.</p>
              <p className="font-medium">Unit {profile.resident.unitNo}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Registered Homeowner</p>
              <p className="font-medium">{profile.resident.homeownerName}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Date Accomplished</p>
              <p className="font-medium">
                {profile.resident.date_accomplished ?? "—"}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "guests" ? (
        <Card>
          <CardHeader>
            <CardTitle>Associated Guests</CardTitle>
          </CardHeader>
          <CardContent>
            {profile.guests.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No guest visits associated with this resident yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Visit ID</TableHead>
                    <TableHead>Guest Name</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Expected Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profile.guests.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell className="font-mono text-xs">
                        {g.visitCode}
                      </TableCell>
                      <TableCell className="font-medium">
                        {g.guestName}
                      </TableCell>
                      <TableCell>{g.purposeOfVisit}</TableCell>
                      <TableCell>{g.expectedVisitDate}</TableCell>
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
      ) : null}

      {activeTab === "logbook" ? (
        <Card>
          <CardHeader>
            <CardTitle>Operational Logbook</CardTitle>
          </CardHeader>
          <CardContent>
            {profile.logs.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No entry or exit transactions recorded yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Check-In</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Check-Out</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profile.logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.checkInAt}</TableCell>
                      <TableCell>{l.checkInLocation}</TableCell>
                      <TableCell>{l.checkOutAt ?? "—"}</TableCell>
                      <TableCell>
                        {l.durationMinutes !== null
                          ? `${l.durationMinutes} min`
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            l.entryStatus === "checked_in"
                              ? "success"
                              : "neutral"
                          }
                        >
                          {l.entryStatus === "checked_in"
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
      ) : null}

      {activeTab === "history" ? (
        <Card>
          <CardHeader>
            <CardTitle>Imported History Logs</CardTitle>
          </CardHeader>
          <CardContent>
            {profile.historyLogs.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No imported historical records for this resident.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Check-In</TableHead>
                    <TableHead>Check-Out</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Original Export</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profile.historyLogs.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell>{h.checkInAt}</TableCell>
                      <TableCell>{h.checkOutAt}</TableCell>
                      <TableCell>{h.durationMinutes} min</TableCell>
                      <TableCell className="font-mono text-xs">
                        {h.originalExportCode}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
