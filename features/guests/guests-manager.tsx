"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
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
import type { GuestVisitListItem } from "@/services/guest.service";
import type { ResidentListItem } from "@/services/resident.service";

export interface GuestsManagerProps {
  initialVisits: GuestVisitListItem[];
  residents: ResidentListItem[];
}

export function GuestsManager({
  initialVisits,
  residents,
}: GuestsManagerProps) {
  const router = useRouter();
  const [visits, setVisits] = React.useState(initialVisits);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [showForm, setShowForm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Guest visit form state
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [suffix, setSuffix] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [hostResidentId, setHostResidentId] = React.useState("");
  const [purposeOfVisit, setPurposeOfVisit] = React.useState("Family Visit");
  const [expectedVisitDate, setExpectedVisitDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [validityHours, setValidityHours] = React.useState("12");

  const activeResidents = React.useMemo(
    () => residents.filter((r) => r.status === "active"),
    [residents],
  );

  const selectedHost = activeResidents.find((r) => r.id === hostResidentId);

  async function refreshVisits() {
    const res = await fetch("/api/guest-visits");
    if (res.ok) {
      const json = (await res.json()) as { data: GuestVisitListItem[] };
      setVisits(json.data);
    }
    router.refresh();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/guest-visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          middleName,
          lastName,
          suffix,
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
          text: payload.error ?? "Unable to register guest visit.",
        });
        return;
      }

      setShowForm(false);
      setFirstName("");
      setMiddleName("");
      setLastName("");
      setSuffix("");
      setMobileNumber("");
      setHostResidentId("");
      setFeedback({
        type: "success",
        text: "Guest visit registered successfully.",
      });
      await refreshVisits();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSaving(false);
    }
  }

  const filtered = visits.filter((v) => {
    if (statusFilter !== "all" && v.visitStatus !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return `${v.visitCode} ${v.guestName} ${v.hostResidentName} ${v.buildingNo} ${v.unitNo}`
        .toLowerCase()
        .includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
            Guests
          </h2>
          <p className="text-sm font-medium text-[#4B5563]">
            Register guests and associate each visit with a host resident.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setShowForm((prev) => !prev);
            setFeedback(null);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Register Guest</span>
        </Button>
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Register Guest Form */}
      {showForm ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Register Guest Visit</CardTitle>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Close guest form"
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="g-first" required>
                  Guest First Name
                </Label>
                <Input
                  id="g-first"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-middle">Middle Name</Label>
                <Input
                  id="g-middle"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-last" required>
                  Guest Last Name
                </Label>
                <Input
                  id="g-last"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-suffix">Suffix</Label>
                <Input
                  id="g-suffix"
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-mobile">Mobile Number</Label>
                <Input
                  id="g-mobile"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="Optional contact number"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="g-host" required>
                  Visiting Resident
                </Label>
                <select
                  id="g-host"
                  value={hostResidentId}
                  onChange={(e) => setHostResidentId(e.target.value)}
                  required
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                >
                  <option value="">Select registered resident</option>
                  {activeResidents.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fullName} — Bldg {r.buildingNo}, Unit {r.unitNo}
                    </option>
                  ))}
                </select>
              </div>

              {/* Auto-retrieved Building No. and Unit No. */}
              <div className="space-y-1.5">
                <Label htmlFor="g-bldg">Building No. (Auto-retrieved)</Label>
                <Input
                  id="g-bldg"
                  value={selectedHost ? `Building ${selectedHost.buildingNo}` : "—"}
                  readOnly
                  disabled
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-unit">Unit No. (Auto-retrieved)</Label>
                <Input
                  id="g-unit"
                  value={selectedHost ? `Unit ${selectedHost.unitNo}` : "—"}
                  readOnly
                  disabled
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="g-purpose" required>
                  Purpose of Visit
                </Label>
                <select
                  id="g-purpose"
                  value={purposeOfVisit}
                  onChange={(e) => setPurposeOfVisit(e.target.value)}
                  required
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
                <Label htmlFor="g-date" required>
                  Expected Visit Date
                </Label>
                <Input
                  id="g-date"
                  type="date"
                  value={expectedVisitDate}
                  onChange={(e) => setExpectedVisitDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="g-validity" required>
                  QR Pass Validity (Hours)
                </Label>
                <Input
                  id="g-validity"
                  type="number"
                  min={1}
                  max={72}
                  value={validityHours}
                  onChange={(e) => setValidityHours(e.target.value)}
                  required
                />
              </div>

              <div className="flex items-center gap-2 sm:col-span-3">
                <Button type="submit" disabled={saving || !hostResidentId}>
                  {saving ? "Generating Pass..." : "Save Visit & Generate QR"}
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
              placeholder="Search guest name, visiting resident, building, or unit..."
              className="pl-9"
              aria-label="Search guest visits"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter guest visits by status"
            className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
          >
            <option value="all">All Visit Statuses</option>
            <option value="expected">Expected</option>
            <option value="checked_in">Checked In</option>
            <option value="completed">Completed</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </CardContent>
      </Card>

      {/* Guest Visits Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No guest visits registered yet"
          description="Register a guest and select a host resident to generate a temporary guest QR pass."
          action={
            <Button type="button" onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" />
              <span>Register Guest</span>
            </Button>
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Visit ID</TableHead>
                <TableHead>Guest Name</TableHead>
                <TableHead>Visiting Resident</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead>Expected Date</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-mono text-xs text-[#64748B]">
                    {v.visitCode}
                  </TableCell>
                  <TableCell className="font-semibold">
                    <div>{v.guestName}</div>
                    {v.guestMobile ? (
                      <div className="text-xs font-normal text-[#4B5563]">
                        {v.guestMobile}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>{v.hostResidentName}</TableCell>
                  <TableCell>
                    Building {v.buildingNo} · Unit {v.unitNo}
                  </TableCell>
                  <TableCell>{v.purposeOfVisit}</TableCell>
                  <TableCell>{v.expectedVisitDate}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        v.visitStatus === "checked_in"
                          ? "success"
                          : v.visitStatus === "expired"
                            ? "warning"
                            : "neutral"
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
