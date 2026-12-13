"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, UserCheck, X } from "lucide-react";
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
import type { HomeownerPortalContext } from "@/services/homeowner-portal.service";

export function MyGuestsManager({
  context,
}: {
  context: HomeownerPortalContext;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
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
        error?: string;
      };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to register guest.",
        });
        return;
      }

      setShowForm(false);
      setFirstName("");
      setLastName("");
      setMobileNumber("");
      setFeedback({
        type: "success",
        text: "Guest visit registered. The guard can check them in on arrival.",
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
          <p className="text-sm font-medium text-[#4B5563]">
            Pre-register guests for Building {context.buildingNo} · Unit{" "}
            {context.unitNo}. Guards will check them in upon arrival.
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
                  {saving ? "Saving..." : "Register Guest"}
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
          description="Pre-register expected guests so guards can check them in quickly on arrival."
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {context.guestVisits.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-semibold">{v.guestName}</TableCell>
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
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
