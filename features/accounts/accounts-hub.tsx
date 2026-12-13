"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  ChangePasswordDialog,
  type PasswordTargetAccount,
} from "@/components/accounts/change-password-dialog";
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
import { PageHeaderHelp } from "@/components/ui/page-header-help";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToastBanner } from "@/components/ui/toast-banner";
import { formatPhDate } from "@/lib/time";
import type { InvitationRecord } from "@/services/invitation.service";
import type { UnitListItem } from "@/services/property.service";
import type { ResidentListItem } from "@/services/resident.service";
import type { BuildingRow } from "@/types/database";

export interface AccountSummaryRow {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
}

export function AccountsHub({
  initialInvitations,
  initialAccounts,
  initialResidents,
  buildings,
  units,
}: {
  initialInvitations: InvitationRecord[];
  initialAccounts: AccountSummaryRow[];
  initialResidents: ResidentListItem[];
  buildings: BuildingRow[];
  units: UnitListItem[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<
    "homeowner" | "guard" | "directory"
  >("homeowner");
  const [invitations, setInvitations] = React.useState(initialInvitations);
  const [accounts, setAccounts] = React.useState(initialAccounts);

  // Invite Homeowner form (uses Building & Unit dropdowns from Register Properties)
  const activeBuildings = buildings.filter((b) => b.status === "active");
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [selectedBuildingId, setSelectedBuildingId] = React.useState("");
  const [selectedUnitId, setSelectedUnitId] = React.useState("");
  const [creatingInvite, setCreatingInvite] = React.useState(false);

  const unitsForSelectedBuilding = units.filter(
    (u) => u.building_id === selectedBuildingId && u.status === "active",
  );
  const selectedBuilding = activeBuildings.find(
    (b) => b.id === selectedBuildingId,
  );
  const selectedUnit = unitsForSelectedBuilding.find(
    (u) => u.id === selectedUnitId,
  );

  // Create Guard / Admin Account form
  const [guardName, setGuardName] = React.useState("");
  const [guardEmail, setGuardEmail] = React.useState("");
  const [guardPassword, setGuardPassword] = React.useState("");
  const [showGuardPassword, setShowGuardPassword] = React.useState(false);
  const [guardRole, setGuardRole] = React.useState<"staff" | "admin">("staff");
  const [creatingGuard, setCreatingGuard] = React.useState(false);

  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [passwordTarget, setPasswordTarget] =
    React.useState<PasswordTargetAccount | null>(null);

  function getRegistrationUrl(code: string): string {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/register?code=${encodeURIComponent(code)}`;
  }

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ type: "success", text: `${label} copied.` });
    } catch {
      setFeedback({
        type: "error",
        text: `Unable to copy ${label.toLowerCase()}.`,
      });
    }
  }

  async function refreshAll() {
    const [iRes, aRes] = await Promise.all([
      fetch("/api/registrations/invite"),
      fetch("/api/staff"),
    ]);
    if (iRes.ok) {
      const json = (await iRes.json()) as { data: InvitationRecord[] };
      setInvitations(json.data);
    }
    if (aRes.ok) {
      const json = (await aRes.json()) as { data: AccountSummaryRow[] };
      setAccounts(json.data);
    }
    router.refresh();
  }

  async function handleCreateInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedBuilding || !selectedUnit) {
      setFeedback({
        type: "error",
        text: "Select a registered Building and Unit first.",
      });
      return;
    }

    setCreatingInvite(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/registrations/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          buildingNo: selectedBuilding.building_no,
          unitNo: selectedUnit.unit_no,
          unitId: selectedUnit.id,
        }),
      });
      const payload = (await res.json()) as {
        data?: InvitationRecord;
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to create invite.",
        });
        return;
      }
      setFirstName("");
      setLastName("");
      setSelectedBuildingId("");
      setSelectedUnitId("");
      setFeedback({
        type: "success",
        text: `Invite ${payload.data.invitation_code} created. Copy and send the link to the homeowner.`,
      });
      await refreshAll();
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleCreateGuard(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingGuard(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: guardName,
          email: guardEmail,
          password: guardPassword,
          role: guardRole,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to create account.",
        });
        return;
      }
      setGuardName("");
      setGuardEmail("");
      setGuardPassword("");
      setFeedback({
        type: "success",
        text:
          guardRole === "staff"
            ? "Guard account created. Ready to sign in immediately."
            : "Administrator account created.",
      });
      await refreshAll();
    } finally {
      setCreatingGuard(false);
    }
  }

  async function handleToggleAccount(account: AccountSummaryRow) {
    const res = await fetch("/api/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: account.id, isActive: !account.is_active }),
    });
    const payload = (await res.json()) as { error?: string };
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: payload.error ?? "Unable to update account status.",
      });
      return;
    }
    setFeedback({
      type: "success",
      text: `${account.full_name} is now ${!account.is_active ? "active" : "inactive"}.`,
    });
    await refreshAll();
  }

  return (
    <div className="space-y-6">
      <PageHeaderHelp
        title="Register Account"
        helpText="Invite homeowners with a single-use link (they set their own login and resident details without email verification) or create Guard accounts for Check In / Check Out."
      />

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* 3 Clean Tabs */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#D1D5DB] bg-white p-1.5 sm:inline-flex">
        <button
          type="button"
          onClick={() => setActiveTab("homeowner")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
            activeTab === "homeowner"
              ? "bg-[#15803D] text-white"
              : "text-[#1F2937] hover:bg-[#F5F8F6]"
          }`}
        >
          <KeyRound className="h-4 w-4 shrink-0" />
          <span>Invite Homeowner</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("guard")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
            activeTab === "guard"
              ? "bg-[#15803D] text-white"
              : "text-[#1F2937] hover:bg-[#F5F8F6]"
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Guard Account</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("directory")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
            activeTab === "directory"
              ? "bg-[#15803D] text-white"
              : "text-[#1F2937] hover:bg-[#F5F8F6]"
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span>Directory ({accounts.length})</span>
        </button>
      </div>

      {/* TAB 1: Invite Homeowner */}
      {activeTab === "homeowner" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Generate Homeowner Invite Link</CardTitle>
              <CardDescription>
                Homeowners open the link, set their email and password, complete
                their information, and enter their account immediately.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activeBuildings.length === 0 ? (
                <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/60 p-4 sm:flex-row sm:items-center">
                  <p className="text-sm font-semibold text-[#92400E]">
                    Add your buildings and units first in Building &amp; Units so
                    you can assign them here.
                  </p>
                  <Button asChild size="sm">
                    <Link href="/properties">Open Building &amp; Units</Link>
                  </Button>
                </div>
              ) : (
                <form
                  onSubmit={handleCreateInvite}
                  className="grid gap-4 sm:grid-cols-5 sm:items-end"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="acc-first" required>
                      First Name
                    </Label>
                    <Input
                      id="acc-first"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="acc-last" required>
                      Last Name
                    </Label>
                    <Input
                      id="acc-last"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="acc-bldg" required>
                      Building
                    </Label>
                    <select
                      id="acc-bldg"
                      value={selectedBuildingId}
                      onChange={(e) => {
                        setSelectedBuildingId(e.target.value);
                        setSelectedUnitId("");
                      }}
                      required
                      className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827]"
                    >
                      <option value="">Select building...</option>
                      {activeBuildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          Building {b.building_no}
                          {b.building_name ? ` — ${b.building_name}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="acc-unit" required>
                      Unit
                    </Label>
                    <select
                      id="acc-unit"
                      value={selectedUnitId}
                      onChange={(e) => setSelectedUnitId(e.target.value)}
                      disabled={!selectedBuildingId}
                      required
                      className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827] disabled:bg-[#F5F8F6] disabled:opacity-60"
                    >
                      <option value="">
                        {selectedBuildingId
                          ? unitsForSelectedBuilding.length > 0
                            ? "Select unit..."
                            : "No units in building"
                          : "Select building first"}
                      </option>
                      {unitsForSelectedBuilding.map((u) => (
                        <option key={u.id} value={u.id}>
                          Unit {u.unit_no}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button type="submit" disabled={creatingInvite}>
                    <Plus className="h-4 w-4" />
                    <span>{creatingInvite ? "Creating..." : "Generate"}</span>
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {invitations.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="No invites issued yet"
              description="Generate a homeowner invite link above to get started."
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Issued Homeowner Invites ({invitations.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-[#E5E7EB] md:hidden">
                  {invitations.map((inv) => (
                    <div key={inv.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-bold text-[#111827]">
                            {inv.homeowner_full_name}
                          </p>
                          <p className="text-xs font-semibold text-[#4B5563]">
                            Building {inv.building_no} · Unit {inv.unit_no}
                          </p>
                        </div>
                        <Badge
                          variant={
                            inv.status === "active"
                              ? "success"
                              : inv.status === "used"
                                ? "info"
                                : "neutral"
                          }
                          className="capitalize"
                        >
                          {inv.status}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-[#D1D5DB] bg-[#F5F8F6] px-3 py-2">
                        <span className="font-mono text-sm font-bold text-[#15803D]">
                          {inv.invitation_code}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            handleCopy(inv.invitation_code, "Invite code")
                          }
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Code</span>
                        </Button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#4B5563]">
                          Expires {formatPhDate(inv.expires_at)}
                        </span>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              handleCopy(
                                getRegistrationUrl(inv.invitation_code),
                                "Invite link",
                              )
                            }
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Link</span>
                          </Button>
                          <Button asChild size="sm">
                            <a
                              href={`/register?code=${encodeURIComponent(inv.invitation_code)}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Open</span>
                            </a>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Homeowner</TableHead>
                        <TableHead>Property</TableHead>
                        <TableHead>Invite Link</TableHead>
                        <TableHead>Expires</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invitations.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell className="whitespace-nowrap font-mono font-bold text-[#15803D]">
                            {inv.invitation_code}
                          </TableCell>
                          <TableCell className="font-semibold">
                            {inv.homeowner_full_name}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            Building {inv.building_no} · Unit {inv.unit_no}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  handleCopy(
                                    getRegistrationUrl(inv.invitation_code),
                                    "Invite link",
                                  )
                                }
                              >
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copy Link</span>
                              </Button>
                              <Button asChild size="sm" variant="secondary">
                                <a
                                  href={`/register?code=${encodeURIComponent(inv.invitation_code)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>Open</span>
                                </a>
                              </Button>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-[#4B5563]">
                            {formatPhDate(inv.expires_at)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                inv.status === "active"
                                  ? "success"
                                  : inv.status === "used"
                                    ? "info"
                                    : "neutral"
                              }
                              className="capitalize"
                            >
                              {inv.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ) : null}

      {/* TAB 2: Create Guard / Admin Account */}
      {activeTab === "guard" ? (
        <Card>
          <CardHeader>
            <CardTitle>Create Guard Account</CardTitle>
            <CardDescription>
              Guard accounts only have access to Check In / Out (for Guests and
              Residents without a phone) and read-only Logbook monitoring.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateGuard}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="g-name" required>
                  Full Name
                </Label>
                <Input
                  id="g-name"
                  placeholder="e.g., Guard Mario Santos"
                  value={guardName}
                  onChange={(e) => setGuardName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-role" required>
                  Account Role
                </Label>
                <select
                  id="g-role"
                  value={guardRole}
                  onChange={(e) =>
                    setGuardRole(e.target.value as "staff" | "admin")
                  }
                  className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm font-semibold text-[#111827]"
                >
                  <option value="staff">Guard (Check In / Out + Logbook)</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-email" required>
                  Email Address
                </Label>
                <Input
                  id="g-email"
                  type="email"
                  placeholder="guard@association.com"
                  value={guardEmail}
                  onChange={(e) => setGuardEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-pass" required>
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="g-pass"
                    type={showGuardPassword ? "text" : "password"}
                    minLength={8}
                    placeholder="At least 8 characters"
                    value={guardPassword}
                    onChange={(e) => setGuardPassword(e.target.value)}
                    required
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGuardPassword((prev) => !prev)}
                    aria-label={
                      showGuardPassword ? "Hide password" : "Show password"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#4B5563] hover:text-[#111827]"
                  >
                    {showGuardPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={creatingGuard}>
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {creatingGuard
                      ? "Creating Account..."
                      : "Create Account"}
                  </span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* TAB 3: Directory (Accounts + Homeowner-Registered Residents Read-Only) */}
      {activeTab === "directory" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Registered Accounts ({accounts.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile Cards */}
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {accounts.map((acc) => (
                  <div key={acc.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#111827]">
                          {acc.full_name}
                        </p>
                        <p className="text-xs font-medium text-[#4B5563]">
                          {acc.email}
                        </p>
                      </div>
                      <Badge variant={acc.is_active ? "success" : "error"}>
                        {acc.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="neutral" className="capitalize">
                        {acc.role === "staff" ? "Guard" : acc.role}
                      </Badge>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setPasswordTarget(acc)}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Change Password</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleToggleAccount(acc)}
                        >
                          {acc.is_active ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accounts.map((acc) => (
                      <TableRow key={acc.id}>
                        <TableCell className="font-semibold">
                          {acc.full_name}
                        </TableCell>
                        <TableCell className="text-xs text-[#4B5563]">
                          {acc.email}
                        </TableCell>
                        <TableCell>
                          <Badge variant="neutral" className="capitalize">
                            {acc.role === "staff" ? "Guard" : acc.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={acc.is_active ? "success" : "error"}>
                            {acc.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setPasswordTarget(acc)}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>Change Password</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => handleToggleAccount(acc)}
                            >
                              {acc.is_active ? "Deactivate" : "Activate"}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#15803D]" />
                <CardTitle>
                  Household Residents ({initialResidents.length})
                </CardTitle>
              </div>
              <CardDescription>
                Residents are registered and maintained by their homeowners.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {initialResidents.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Users}
                    title="No residents registered yet"
                    description="Residents will appear here after homeowners complete their account setup."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Resident</TableHead>
                      <TableHead>Property</TableHead>
                      <TableHead>Homeowner</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {initialResidents.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-semibold">
                          <div>{r.fullName}</div>
                          <div className="text-xs font-normal text-[#4B5563]">
                            {r.relationship_to_owner}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          Building {r.buildingNo} · Unit {r.unitNo}
                        </TableCell>
                        <TableCell>{r.homeownerName}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              r.status === "active" ? "success" : "neutral"
                            }
                            className="capitalize"
                          >
                            {r.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
      <ChangePasswordDialog
        account={passwordTarget}
        onClose={() => setPasswordTarget(null)}
        onSuccess={(message) =>
          setFeedback({ type: "success", text: message })
        }
      />
    </div>
  );
}
