"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  Building2,
  Edit3,
  Home,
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

export interface HomeownersManagerProps {
  initialHomeowners: HomeownerListItem[];
  initialUnits: UnitListItem[];
}

export function HomeownersManager({
  initialHomeowners,
  initialUnits,
}: HomeownersManagerProps) {
  const router = useRouter();
  const [homeowners, setHomeowners] = React.useState(initialHomeowners);
  const [units, setUnits] = React.useState(initialUnits);

  // Filters
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");

  // Feedback
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Form state
  const [showForm, setShowForm] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [suffix, setSuffix] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // Assign unit modal/card
  const [assigningHomeowner, setAssigningHomeowner] =
    React.useState<HomeownerListItem | null>(null);
  const [selectedUnitId, setSelectedUnitId] = React.useState("");
  const [savingUnitLink, setSavingUnitLink] = React.useState(false);

  async function refreshData() {
    const [hRes, uRes] = await Promise.all([
      fetch("/api/homeowners"),
      fetch("/api/units"),
    ]);
    if (hRes.ok) {
      const hJson = (await hRes.json()) as { data: HomeownerListItem[] };
      setHomeowners(hJson.data);
    }
    if (uRes.ok) {
      const uJson = (await uRes.json()) as { data: UnitListItem[] };
      setUnits(uJson.data);
    }
    router.refresh();
  }

  function openNewForm() {
    setEditingId(null);
    setLastName("");
    setFirstName("");
    setMiddleName("");
    setSuffix("");
    setMobileNumber("");
    setEmail("");
    setShowForm(true);
    setFeedback(null);
  }

  function openEditForm(h: HomeownerListItem) {
    setEditingId(h.id);
    setLastName(h.last_name);
    setFirstName(h.first_name);
    setMiddleName(h.middle_name ?? "");
    setSuffix(h.suffix ?? "");
    setMobileNumber(h.mobile_number ?? "");
    setEmail(h.email ?? "");
    setShowForm(true);
    setFeedback(null);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const url = editingId ? `/api/homeowners/${editingId}` : "/api/homeowners";
      const method = editingId ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lastName,
          firstName,
          middleName,
          suffix,
          mobileNumber,
          email,
        }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to save homeowner.",
        });
        return;
      }

      setShowForm(false);
      setFeedback({
        type: "success",
        text: editingId
          ? "Homeowner updated successfully."
          : "Homeowner registered successfully.",
      });
      await refreshData();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(h: HomeownerListItem) {
    const nextStatus = h.status === "archived" ? "active" : "archived";
    setFeedback(null);

    const response = await fetch(`/api/homeowners/${h.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });

    if (!response.ok) {
      setFeedback({
        type: "error",
        text: "Unable to update homeowner status.",
      });
      return;
    }

    setFeedback({
      type: "success",
      text:
        nextStatus === "archived"
          ? `${h.fullName} archived.`
          : `${h.fullName} restored.`,
    });
    await refreshData();
  }

  async function handleAssignUnit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assigningHomeowner || !selectedUnitId) return;
    setSavingUnitLink(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/units/${selectedUnitId}/owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeownerId: assigningHomeowner.id }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to assign unit.",
        });
        return;
      }

      setAssigningHomeowner(null);
      setSelectedUnitId("");
      setFeedback({
        type: "success",
        text: `Unit assigned to ${assigningHomeowner.fullName}.`,
      });
      await refreshData();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSavingUnitLink(false);
    }
  }

  const filtered = homeowners.filter((h) => {
    if (statusFilter !== "all" && h.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return `${h.homeowner_code} ${h.fullName} ${h.mobile_number ?? ""} ${h.email ?? ""}`
        .toLowerCase()
        .includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
            Homeowners
          </h2>
          <p className="text-sm text-[#64748B]">
            Register property owners and manage their assigned units.
          </p>
        </div>

        <Button type="button" onClick={openNewForm}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Register Homeowner</span>
        </Button>
      </div>

      {/* Top-Center Toast */}
      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Register / Edit Form */}
      {showForm ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              {editingId ? "Edit Homeowner" : "Register Homeowner"}
            </CardTitle>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
              aria-label="Close homeowner form"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ho-last-name" required>
                  Last Name
                </Label>
                <Input
                  id="ho-last-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ho-first-name" required>
                  First Name
                </Label>
                <Input
                  id="ho-first-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ho-middle-name">Middle Name</Label>
                <Input
                  id="ho-middle-name"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ho-suffix">Suffix</Label>
                <Input
                  id="ho-suffix"
                  placeholder="e.g., Jr., III"
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ho-mobile">Mobile Number</Label>
                <Input
                  id="ho-mobile"
                  placeholder="Optional mobile number"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ho-email">Email Address</Label>
                <Input
                  id="ho-email"
                  type="email"
                  placeholder="Optional email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2 sm:col-span-3">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Homeowner"}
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

      {/* Assign Unit Form */}
      {assigningHomeowner ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              Assign Unit to {assigningHomeowner.fullName}
            </CardTitle>
            <button
              type="button"
              onClick={() => setAssigningHomeowner(null)}
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8F6]"
              aria-label="Close unit assignment"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent>
            {units.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No units available yet.{" "}
                <Link
                  href="/properties"
                  className="font-medium text-[#15803D] underline"
                >
                  Add buildings and units first.
                </Link>
              </p>
            ) : (
              <form
                onSubmit={handleAssignUnit}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="assign-unit-select" required>
                    Select Unit
                  </Label>
                  <select
                    id="assign-unit-select"
                    value={selectedUnitId}
                    onChange={(e) => setSelectedUnitId(e.target.value)}
                    required
                    className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                  >
                    <option value="">Select a building and unit</option>
                    {units
                      .filter((u) => u.status === "active")
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          Building {u.buildingNo} — Unit {u.unit_no}
                          {u.currentHomeowner
                            ? ` (Current: ${u.currentHomeowner.fullName})`
                            : ""}
                        </option>
                      ))}
                  </select>
                </div>
                <Button type="submit" disabled={savingUnitLink}>
                  {savingUnitLink ? "Assigning..." : "Assign Unit"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setAssigningHomeowner(null)}
                >
                  Cancel
                </Button>
              </form>
            )}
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
              placeholder="Search homeowner name, ID, mobile, or email..."
              className="pl-9"
              aria-label="Search homeowners"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter homeowners by status"
            className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#1F2937]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>
        </CardContent>
      </Card>

      {/* Homeowners Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Home}
          title="No homeowners found"
          description="Register a homeowner to associate property owners with one or more units."
          action={
            <Button type="button" onClick={openNewForm}>
              <Plus className="h-4 w-4" />
              <span>Register Homeowner</span>
            </Button>
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Homeowner ID</TableHead>
                <TableHead>Full Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Registered Units</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="font-mono text-xs text-[#64748B]">
                    {h.homeowner_code}
                  </TableCell>
                  <TableCell className="font-medium">{h.fullName}</TableCell>
                  <TableCell className="text-xs text-[#64748B]">
                    <div>{h.mobile_number ?? "—"}</div>
                    <div>{h.email ?? ""}</div>
                  </TableCell>
                  <TableCell>
                    {h.units.length === 0 ? (
                      <span className="text-xs text-[#64748B]">None</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {h.units.map((u) => (
                          <Link
                            key={u.unitId}
                            href={`/properties/units/${u.unitId}`}
                          >
                            <Badge variant="success">
                              Bldg {u.buildingNo} · Unit {u.unitNo}
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        h.status === "active"
                          ? "success"
                          : h.status === "inactive"
                            ? "warning"
                            : "neutral"
                      }
                      className="capitalize"
                    >
                      {h.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setAssigningHomeowner(h);
                          setSelectedUnitId("");
                        }}
                      >
                        <Building2 className="h-3.5 w-3.5" />
                        <span>Assign Unit</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditForm(h)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleToggleStatus(h)}
                      >
                        {h.status === "archived" ? (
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
      )}
    </div>
  );
}
