"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Printer,
  QrCode,
  RefreshCw,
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
import type {
  ResidentProfileDetail,
  ResidentQrCardData,
} from "@/services/resident.service";

type ProfileTab =
  | "personal"
  | "emergency"
  | "property"
  | "guests"
  | "logbook"
  | "history";

export function ResidentProfileView({
  profile,
  canManageQr,
}: {
  profile: ResidentProfileDetail;
  canManageQr: boolean;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<ProfileTab>("personal");
  const [qrCard, setQrCard] = React.useState<ResidentQrCardData | null>(
    profile.activeQrCard,
  );
  const [showQrPanel, setShowQrPanel] = React.useState(false);
  const [replaceReason, setReplaceReason] = React.useState("");
  const [replacing, setReplacing] = React.useState(false);
  const [message, setMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleReplaceQr(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!replaceReason.trim()) return;
    setReplacing(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/residents/${profile.resident.id}/qr`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: replaceReason }),
      });
      const payload = (await response.json()) as {
        data?: ResidentQrCardData;
        error?: string;
      };
      if (!response.ok || !payload.data) {
        setMessage({
          type: "error",
          text: payload.error ?? "Unable to replace QR pass.",
        });
        return;
      }

      setQrCard(payload.data);
      setReplaceReason("");
      setShowQrPanel(true);
      setMessage({
        type: "success",
        text: "Previous QR pass revoked and new QR pass generated.",
      });
      router.refresh();
    } finally {
      setReplacing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Profile Header */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-semibold text-[#1F2937]">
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
            <p className="text-sm text-[#64748B]">
              <span className="font-mono">{profile.resident.resident_code}</span>{" "}
              · Building {profile.resident.buildingNo} · Unit{" "}
              {profile.resident.unitNo}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => setShowQrPanel((prev) => !prev)}
            >
              <QrCode className="h-4 w-4" />
              <span>{showQrPanel ? "Hide QR Pass" : "View QR Pass"}</span>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/residents">
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Residents</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {message ? (
        <div
          role={message.type === "error" ? "alert" : "status"}
          className={
            message.type === "error"
              ? "flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEE2E2]/60 px-4 py-3 text-sm text-[#DC2626]"
              : "flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-3 text-sm text-[#15803D]"
          }
        >
          {message.type === "error" ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          <span>{message.text}</span>
        </div>
      ) : null}

      {/* White & Green Resident QR Pass Card (No Photograph) */}
      {showQrPanel ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="border-2 border-[#15803D]/30">
            <CardHeader className="border-b border-[#E5E7EB] bg-[#F5F8F6]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#15803D]">
                    {qrCard?.associationName ?? "Resident Portal"}
                  </p>
                  <CardTitle className="mt-1">Resident QR Pass</CardTitle>
                </div>
                <Badge variant="success">Permanent Pass</Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
              {qrCard ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrCard.qrDataUrl}
                    alt={`QR Pass for ${qrCard.fullName}`}
                    className="h-52 w-52 rounded-lg border border-[#E5E7EB] bg-white p-2"
                  />
                  <div className="space-y-0.5">
                    <p className="text-lg font-semibold text-[#1F2937]">
                      {qrCard.fullName}
                    </p>
                    <p className="font-mono text-xs text-[#64748B]">
                      {qrCard.residentCode}
                    </p>
                    <p className="text-sm font-medium text-[#15803D]">
                      Building {qrCard.buildingNo} · Unit {qrCard.unitNo}
                    </p>
                  </div>
                  <p className="max-w-xs text-xs text-[#64748B]">
                    Present this QR pass at an authorized entrance or exit
                    station for check-in or check-out.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button asChild size="sm">
                      <a
                        href={qrCard.qrDataUrl}
                        download={`${qrCard.residentCode}-qr-pass.png`}
                      >
                        <Download className="h-4 w-4" />
                        <span>Download QR</span>
                      </a>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => window.print()}
                    >
                      <Printer className="h-4 w-4" />
                      <span>Print Card</span>
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-[#64748B]">
                  Generate or replace the QR pass to display the downloadable
                  QR credential.
                </p>
              )}
            </CardContent>
          </Card>

          {canManageQr ? (
            <Card>
              <CardHeader>
                <CardTitle>Replace QR Pass</CardTitle>
                <CardDescription>
                  Revoke the current QR credential and issue a new one. Previous
                  credentials cannot initiate new entries.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleReplaceQr} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="replace-reason" required>
                      Replacement Reason
                    </Label>
                    <Input
                      id="replace-reason"
                      placeholder="e.g., Lost QR card or damaged print"
                      value={replaceReason}
                      onChange={(e) => setReplaceReason(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" disabled={replacing}>
                    <RefreshCw className="h-4 w-4" />
                    <span>
                      {replacing ? "Replacing..." : "Replace QR Pass"}
                    </span>
                  </Button>
                </form>

                {profile.qrHistory.length > 0 ? (
                  <div className="border-t border-[#E5E7EB] pt-3">
                    <p className="mb-2 text-xs font-semibold uppercase text-[#64748B]">
                      Credential History
                    </p>
                    <ul className="space-y-1.5 text-xs">
                      {profile.qrHistory.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between rounded bg-[#F5F8F6] px-2.5 py-1.5"
                        >
                          <span className="font-mono">{item.tokenPrefix}…</span>
                          <Badge
                            variant={
                              item.status === "active" ? "success" : "neutral"
                            }
                            className="capitalize"
                          >
                            {item.status}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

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
