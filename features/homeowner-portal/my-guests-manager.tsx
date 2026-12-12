"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Download,
  ExternalLink,
  Plus,
  UserCheck,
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
import type { GuestQrCardData } from "@/services/guest.service";
import type { HomeownerPortalContext } from "@/services/homeowner-portal.service";

export function MyGuestsManager({
  context,
}: {
  context: HomeownerPortalContext;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [issuedQr, setIssuedQr] = React.useState<GuestQrCardData | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [hostResidentId, setHostResidentId] = React.useState(
    context.residents[0]?.id ?? "",
  );
  const [purposeOfVisit, setPurposeOfVisit] = React.useState("Family Visit");
  const [expectedVisitDate, setExpectedVisitDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [validityHours, setValidityHours] = React.useState("12");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/homeowner/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          mobileNumber,
          hostResidentId,
          purposeOfVisit,
          expectedVisitDate,
          validityHours: Number(validityHours),
        }),
      });
      const payload = (await response.json()) as {
        qrCard?: GuestQrCardData;
        error?: string;
      };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to register guest.",
        });
        return;
      }

      setIssuedQr(payload.qrCard ?? null);
      setShowForm(false);
      setFirstName("");
      setLastName("");
      setMobileNumber("");
      setFeedback({
        type: "success",
        text: "Guest registered and temporary QR pass generated.",
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
            My Guests
          </h2>
          <p className="text-sm text-[#64748B]">
            Register guests for Building {context.buildingNo} · Unit{" "}
            {context.unitNo} and share their temporary QR pass.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          disabled={context.residents.length === 0}
        >
          <Plus className="h-4 w-4" />
          <span>Register Guest</span>
        </Button>
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {issuedQr ? (
        <Card className="border-2 border-[#15803D]/30">
          <CardHeader className="flex flex-row items-center justify-between bg-[#F5F8F6]">
            <CardTitle>Shareable Guest QR Pass</CardTitle>
            <button
              type="button"
              onClick={() => setIssuedQr(null)}
              aria-label="Close QR pass"
            >
              <X className="h-4 w-4 text-[#64748B]" />
            </button>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4 p-6 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={issuedQr.qrDataUrl}
              alt={`Guest QR pass for ${issuedQr.guestName}`}
              className="h-44 w-44 rounded-lg border border-[#E5E7EB] p-2"
            />
            <div className="space-y-1.5 text-sm">
              <p className="text-lg font-semibold">{issuedQr.guestName}</p>
              <p className="text-[#15803D] font-medium">
                Building {issuedQr.buildingNo} · Unit {issuedQr.unitNo}
              </p>
              <p className="text-xs text-[#64748B]">
                Host: {issuedQr.hostResidentName} · {issuedQr.purposeOfVisit}
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button asChild size="sm">
                  <a
                    href={issuedQr.qrDataUrl}
                    download={`${issuedQr.visitCode}-guest-qr.png`}
                  >
                    <Download className="h-4 w-4" />
                    <span>Download QR</span>
                  </a>
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <Link href={`/pass/${issuedQr.rawToken}`} target="_blank">
                    <ExternalLink className="h-4 w-4" />
                    <span>Open Guest Pass Link</span>
                  </Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {showForm ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Register Guest</CardTitle>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Close form"
            >
              <X className="h-4 w-4 text-[#64748B]" />
            </button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="mg-first" required>
                  Guest First Name
                </Label>
                <Input
                  id="mg-first"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mg-last" required>
                  Guest Last Name
                </Label>
                <Input
                  id="mg-last"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mg-mobile">Mobile Number</Label>
                <Input
                  id="mg-mobile"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mg-host" required>
                  Host Resident
                </Label>
                <select
                  id="mg-host"
                  value={hostResidentId}
                  onChange={(e) => setHostResidentId(e.target.value)}
                  required
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                >
                  {context.residents.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fullName} (Bldg {r.buildingNo} · Unit {r.unitNo})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mg-purpose" required>
                  Purpose of Visit
                </Label>
                <select
                  id="mg-purpose"
                  value={purposeOfVisit}
                  onChange={(e) => setPurposeOfVisit(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                >
                  <option value="Family Visit">Family Visit</option>
                  <option value="Personal Visit">Personal Visit</option>
                  <option value="Delivery">Delivery</option>
                  <option value="Service or Maintenance">
                    Service or Maintenance
                  </option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mg-date" required>
                  Expected Visit Date
                </Label>
                <Input
                  id="mg-date"
                  type="date"
                  value={expectedVisitDate}
                  onChange={(e) => setExpectedVisitDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mg-hours" required>
                  Pass Validity (Hours)
                </Label>
                <Input
                  id="mg-hours"
                  type="number"
                  min={1}
                  max={72}
                  value={validityHours}
                  onChange={(e) => setValidityHours(e.target.value)}
                  required
                />
              </div>
              <div className="flex items-end gap-2 sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  {saving ? "Generating..." : "Save & Generate Guest QR"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {context.guestVisits.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No guests registered yet"
          description="Register a guest to generate a temporary QR pass link they can use to check in and check out."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Guest Name</TableHead>
                <TableHead>Host Resident</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead>Expected Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Guest Pass</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {context.guestVisits.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">{v.guestName}</TableCell>
                  <TableCell>{v.hostResidentName}</TableCell>
                  <TableCell>{v.purposeOfVisit}</TableCell>
                  <TableCell>{v.expectedVisitDate}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        v.visitStatus === "checked_in" ? "success" : "neutral"
                      }
                      className="capitalize"
                    >
                      {v.visitStatus.replace("_", " ")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {v.qrTokenPreview ? (
                      <Button asChild size="sm" variant="secondary">
                        <Link
                          href={`/pass/${v.qrTokenPreview}`}
                          target="_blank"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open Pass</span>
                        </Link>
                      </Button>
                    ) : (
                      "—"
                    )}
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
