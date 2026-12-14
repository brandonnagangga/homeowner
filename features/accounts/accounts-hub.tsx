"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Search,
  ShieldCheck,
  Users,
  X,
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
import { formatPhDate } from "@/lib/time";
import type { ResidentListItem } from "@/services/resident.service";

export interface AccountSummaryRow {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  email_verified_at?: string | null;
  property_verification_status?: "not_verified" | "verified";
  requested_building_no?: string | null;
  requested_unit_no?: string | null;
  created_at?: string;
}

export function AccountsHub({
  initialAccounts,
  initialResidents,
}: {
  initialAccounts: AccountSummaryRow[];
  initialResidents: ResidentListItem[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<
    "directory" | "suspended" | "guard"
  >("directory");
  const [accounts, setAccounts] = React.useState(initialAccounts);
  const [accountSearch, setAccountSearch] = React.useState("");
  const [accountFilter, setAccountFilter] = React.useState<
    "all" | "same_unit" | "unverified_email" | "unverified_property"
  >("all");
  const [accountsPage, setAccountsPage] = React.useState(1);
  const [residentsPage, setResidentsPage] = React.useState(1);
  const [guardsPage, setGuardsPage] = React.useState(1);
  const [busyAccountKey, setBusyAccountKey] = React.useState<string | null>(
    null,
  );
  const PAGE_SIZE = 10;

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
  const [editTarget, setEditTarget] = React.useState<AccountSummaryRow | null>(
    null,
  );
  const [editFullName, setEditFullName] = React.useState("");
  const [editBuildingNo, setEditBuildingNo] = React.useState("");
  const [editUnitNo, setEditUnitNo] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);

  function openEditModal(account: AccountSummaryRow) {
    setEditTarget(account);
    setEditFullName(account.full_name);
    setEditBuildingNo(account.requested_building_no ?? "");
    setEditUnitNo(account.requested_unit_no ?? "");
    setFeedback(null);
  }

  async function handleSaveAccountEdit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editTarget.id,
          fullName: editFullName.trim(),
          requestedBuildingNo: editBuildingNo.trim() || null,
          requestedUnitNo: editUnitNo.trim() || null,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update account details.",
        });
        return;
      }
      setEditTarget(null);
      setFeedback({
        type: "success",
        text: `Updated account details for ${editFullName.trim()}.`,
      });
      await refreshAccounts();
    } finally {
      setSavingEdit(false);
    }
  }

  async function refreshAccounts() {
    const res = await fetch("/api/staff");
    if (res.ok) {
      const json = (await res.json()) as { data: AccountSummaryRow[] };
      setAccounts(json.data);
    }
    router.refresh();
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
      await refreshAccounts();
    } finally {
      setCreatingGuard(false);
    }
  }

  async function handleToggleAccount(account: AccountSummaryRow) {
    const key = `${account.id}:toggle`;
    if (busyAccountKey === key) return;
    setBusyAccountKey(key);
    try {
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
        text: `${account.full_name} is now ${!account.is_active ? "active" : "suspended"}.`,
      });
      await refreshAccounts();
    } finally {
      setBusyAccountKey(null);
    }
  }

  async function handleTogglePropertyVerification(account: AccountSummaryRow) {
    const key = `${account.id}:verify`;
    if (busyAccountKey === key) return;
    setBusyAccountKey(key);
    try {
      const nextStatus =
        account.property_verification_status === "verified"
          ? "not_verified"
          : "verified";
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: account.id,
          propertyVerificationStatus: nextStatus,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update property verification.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text:
          nextStatus === "verified"
            ? `Property verified for ${account.full_name}.`
            : `Property marked as not verified for ${account.full_name}.`,
      });
      await refreshAccounts();
    } finally {
      setBusyAccountKey(null);
    }
  }

  const activeAccounts = accounts.filter((a) => a.is_active);
  const suspendedAccounts = accounts.filter((a) => !a.is_active);
  const guardAccounts = accounts.filter((a) => a.role === "staff");

  // Detect accounts sharing the same Building + Unit (e.g., duplicate registrations or multiple residents in one unit)
  const unitKeyFor = (acc: AccountSummaryRow): string | null => {
    const b = acc.requested_building_no?.trim().toLowerCase();
    const u = acc.requested_unit_no?.trim().toLowerCase();
    if (!b && !u) return null;
    return `${b ?? ""}::${u ?? ""}`;
  };

  const activeUnitCounts = new Map<string, number>();
  for (const acc of activeAccounts) {
    const key = unitKeyFor(acc);
    if (!key) continue;
    activeUnitCounts.set(key, (activeUnitCounts.get(key) ?? 0) + 1);
  }

  const sharedUnitAccountsCount = activeAccounts.filter((acc) => {
    const key = unitKeyFor(acc);
    return key !== null && (activeUnitCounts.get(key) ?? 0) > 1;
  }).length;

  const baseList =
    activeTab === "suspended" ? suspendedAccounts : activeAccounts;

  const displayedAccounts = baseList
    .filter((acc) => {
      if (accountFilter === "same_unit") {
        const key = unitKeyFor(acc);
        if (!key || (activeUnitCounts.get(key) ?? 0) <= 1) return false;
      } else if (accountFilter === "unverified_email") {
        if (acc.role !== "homeowner" || Boolean(acc.email_verified_at)) {
          return false;
        }
      } else if (accountFilter === "unverified_property") {
        if (
          acc.role !== "homeowner" ||
          acc.property_verification_status === "verified"
        ) {
          return false;
        }
      }
      if (accountSearch.trim()) {
        const q = accountSearch.trim().toLowerCase();
        return `${acc.full_name} ${acc.email} ${acc.requested_building_no ?? ""} ${acc.requested_unit_no ?? ""} ${acc.role}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      if (accountFilter === "same_unit") {
        const ka = unitKeyFor(a) ?? "";
        const kb = unitKeyFor(b) ?? "";
        return ka.localeCompare(kb, undefined, { numeric: true });
      }
      return 0;
    });

  const safeAccountsPage = Math.min(
    accountsPage,
    Math.max(1, Math.ceil(displayedAccounts.length / PAGE_SIZE)),
  );
  const paginatedAccounts = displayedAccounts.slice(
    (safeAccountsPage - 1) * PAGE_SIZE,
    safeAccountsPage * PAGE_SIZE,
  );

  const safeResidentsPage = Math.min(
    residentsPage,
    Math.max(1, Math.ceil(initialResidents.length / PAGE_SIZE)),
  );
  const paginatedResidents = initialResidents.slice(
    (safeResidentsPage - 1) * PAGE_SIZE,
    safeResidentsPage * PAGE_SIZE,
  );

  const safeGuardsPage = Math.min(
    guardsPage,
    Math.max(1, Math.ceil(guardAccounts.length / PAGE_SIZE)),
  );
  const paginatedGuards = guardAccounts.slice(
    (safeGuardsPage - 1) * PAGE_SIZE,
    safeGuardsPage * PAGE_SIZE,
  );

  return (
    <div className="space-y-6">
      <PageHeaderHelp
        title="Accounts"
        helpText="Monitor self-registered homeowner accounts, filter accounts sharing the same unit, verify property details, review suspended accounts, change passwords, or create Guard accounts."
      />

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* 3 Clean Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[#D1D5DB] bg-white p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("directory")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
            activeTab === "directory"
              ? "bg-[#15803D] text-white"
              : "text-[#111827] hover:bg-[#F5F8F6]"
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span>Registered Accounts ({activeAccounts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("suspended")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
            activeTab === "suspended"
              ? "bg-[#15803D] text-white"
              : "text-[#111827] hover:bg-[#F5F8F6]"
          }`}
        >
          <Ban className="h-4 w-4 shrink-0" />
          <span>Suspended Accounts ({suspendedAccounts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("guard")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
            activeTab === "guard"
              ? "bg-[#15803D] text-white"
              : "text-[#111827] hover:bg-[#F5F8F6]"
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Create Guard Account</span>
        </button>
      </div>

      {/* TAB 1 & TAB 2: Active or Suspended Accounts */}
      {activeTab === "directory" || activeTab === "suspended" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader className="space-y-3">
              <div>
                <CardTitle>
                  {activeTab === "suspended"
                    ? `Suspended Accounts (${displayedAccounts.length})`
                    : `Registered Accounts (${displayedAccounts.length})`}
                </CardTitle>
                <CardDescription>
                  {activeTab === "suspended"
                    ? "Suspended accounts cannot sign in until an administrator restores them."
                    : "Homeowners register directly at /register and verify their email address. Use the Same Unit filter to review multiple accounts registered to the same unit."}
                </CardDescription>
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <Input
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                    placeholder="Search name, email, building, or unit..."
                    className="pl-9"
                    aria-label="Search accounts"
                  />
                </div>
                {activeTab === "directory" ? (
                  <select
                    value={accountFilter}
                    onChange={(e) =>
                      setAccountFilter(
                        e.target.value as
                          | "all"
                          | "same_unit"
                          | "unverified_email"
                          | "unverified_property",
                      )
                    }
                    aria-label="Filter accounts"
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#1F2937]"
                  >
                    <option value="all">All Active Accounts</option>
                    <option value="same_unit">
                      Same Unit / Shared Unit ({sharedUnitAccountsCount})
                    </option>
                    <option value="unverified_email">Unverified Email</option>
                    <option value="unverified_property">
                      Unverified Property
                    </option>
                  </select>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {displayedAccounts.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={activeTab === "suspended" ? Ban : Users}
                    title={
                      activeTab === "suspended"
                        ? "No suspended accounts"
                        : "No matching accounts"
                    }
                    description={
                      activeTab === "suspended"
                        ? "Suspended accounts will appear here so they stay separated from active accounts."
                        : "Try clearing your search or changing the filter."
                    }
                  />
                </div>
              ) : (
                <>
              {/* Mobile Cards */}
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {paginatedAccounts.map((acc) => {
                  const isEmailVerified = Boolean(acc.email_verified_at);
                  const isPropVerified =
                    acc.property_verification_status === "verified";
                  const uKey = unitKeyFor(acc);
                  const sharedCount = uKey ? (activeUnitCounts.get(uKey) ?? 0) : 0;
                  return (
                    <div key={acc.id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#111827]">
                            {acc.full_name}
                          </p>
                          <p className="text-xs font-medium text-[#4B5563]">
                            {acc.email}
                          </p>
                          {acc.requested_building_no ||
                          acc.requested_unit_no ? (
                            <p className="text-xs font-semibold text-[#15803D]">
                              Building {acc.requested_building_no ?? "—"} · Unit{" "}
                              {acc.requested_unit_no ?? "—"}
                            </p>
                          ) : null}
                          {sharedCount > 1 && acc.is_active ? (
                            <Badge variant="warning" className="mt-1">
                              Shared Unit · {sharedCount} accounts
                            </Badge>
                          ) : null}
                        </div>
                        <Badge variant={acc.is_active ? "success" : "error"}>
                          {acc.is_active ? "Active" : "Suspended"}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="neutral" className="capitalize">
                          {acc.role === "staff" ? "Guard" : acc.role}
                        </Badge>
                        {acc.role === "homeowner" ? (
                          <>
                            <Badge
                              variant={isEmailVerified ? "success" : "warning"}
                            >
                              Email:{" "}
                              {isEmailVerified ? "Verified" : "Not Verified"}
                            </Badge>
                            <Badge
                              variant={isPropVerified ? "success" : "neutral"}
                            >
                              Property:{" "}
                              {isPropVerified ? "Verified" : "Not Verified"}
                            </Badge>
                          </>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {acc.role === "homeowner" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              handleTogglePropertyVerification(acc)
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {isPropVerified
                                ? "Unverify Property"
                                : "Verify Property"}
                            </span>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => openEditModal(acc)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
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
                          {acc.is_active ? "Suspend" : "Restore"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Property</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Email Status</TableHead>
                      <TableHead>Property Status</TableHead>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedAccounts.map((acc) => {
                      const isEmailVerified = Boolean(acc.email_verified_at);
                      const isPropVerified =
                        acc.property_verification_status === "verified";
                      const uKey = unitKeyFor(acc);
                      const sharedCount = uKey
                        ? (activeUnitCounts.get(uKey) ?? 0)
                        : 0;
                      return (
                        <TableRow key={acc.id}>
                          <TableCell>
                            <div className="font-semibold text-[#111827]">
                              {acc.full_name}
                            </div>
                            <div className="text-xs text-[#4B5563]">
                              {acc.email}
                            </div>
                            {acc.created_at ? (
                              <div className="text-[11px] text-[#64748B]">
                                Registered {formatPhDate(acc.created_at)}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs font-medium">
                            <div>
                              {acc.requested_building_no || acc.requested_unit_no
                                ? `Bldg ${acc.requested_building_no ?? "—"} · Unit ${acc.requested_unit_no ?? "—"}`
                                : "—"}
                            </div>
                            {sharedCount > 1 && acc.is_active ? (
                              <Badge variant="warning" className="mt-1">
                                Shared Unit ({sharedCount})
                              </Badge>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <Badge variant="neutral" className="capitalize">
                              {acc.role === "staff" ? "Guard" : acc.role}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {acc.role === "homeowner" ? (
                              <Badge
                                variant={
                                  isEmailVerified ? "success" : "warning"
                                }
                              >
                                {isEmailVerified ? "Verified" : "Not Verified"}
                              </Badge>
                            ) : (
                              <span className="text-xs text-[#64748B]">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {acc.role === "homeowner" ? (
                              <Badge
                                variant={isPropVerified ? "success" : "neutral"}
                              >
                                {isPropVerified ? "Verified" : "Not Verified"}
                              </Badge>
                            ) : (
                              <span className="text-xs text-[#64748B]">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={acc.is_active ? "success" : "error"}
                            >
                              {acc.is_active ? "Active" : "Suspended"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {acc.role === "homeowner" ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  disabled={
                                    busyAccountKey === `${acc.id}:verify`
                                  }
                                  onClick={() =>
                                    handleTogglePropertyVerification(acc)
                                  }
                                >
                                  {busyAccountKey === `${acc.id}:verify` ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  <span>
                                    {busyAccountKey === `${acc.id}:verify`
                                      ? "Saving..."
                                      : isPropVerified
                                        ? "Unverify"
                                        : "Verify Property"}
                                  </span>
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => openEditModal(acc)}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => setPasswordTarget(acc)}
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                <span>Password</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={busyAccountKey === `${acc.id}:toggle`}
                                onClick={() => handleToggleAccount(acc)}
                              >
                                {busyAccountKey === `${acc.id}:toggle` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : null}
                                <span>
                                  {busyAccountKey === `${acc.id}:toggle`
                                    ? "Updating..."
                                    : acc.is_active
                                      ? "Suspend"
                                      : "Restore"}
                                </span>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <TablePagination
                totalItems={displayedAccounts.length}
                pageSize={PAGE_SIZE}
                currentPage={safeAccountsPage}
                onPageChange={setAccountsPage}
              />
                </>
              )}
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
                    {paginatedResidents.map((r) => (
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
              <TablePagination
                totalItems={initialResidents.length}
                pageSize={PAGE_SIZE}
                currentPage={safeResidentsPage}
                onPageChange={setResidentsPage}
              />
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* TAB 3: Create Guard / Admin Account + Registered Guards Table */}
      {activeTab === "guard" ? (
        <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Create Guard Account</CardTitle>
            <CardDescription>
              Guard accounts only have access to Check In / Out (for Guests and
              Residents) and read-only Logbook monitoring.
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
                  <option value="staff">
                    Guard (Check In / Out + Logbook)
                  </option>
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
                  {creatingGuard ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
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

        {/* Registered Guard Accounts Table */}
        <Card>
          <CardHeader>
            <CardTitle>
              Registered Guard Accounts ({guardAccounts.length})
            </CardTitle>
            <CardDescription>
              Manage guard credentials, change passwords, or suspend and restore
              guard access.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {guardAccounts.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={ShieldCheck}
                  title="No guard accounts registered yet"
                  description="Create a guard account above to enable Guard-Assisted Check In / Check Out."
                />
              </div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Guard Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedGuards.map((g) => (
                      <TableRow key={g.id}>
                        <TableCell className="font-semibold text-[#111827]">
                          <div>{g.full_name}</div>
                          {g.created_at ? (
                            <div className="text-[11px] font-normal text-[#64748B]">
                              Created {formatPhDate(g.created_at)}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-sm text-[#4B5563]">
                          {g.email}
                        </TableCell>
                        <TableCell>
                          <Badge variant={g.is_active ? "success" : "error"}>
                            {g.is_active ? "Active" : "Suspended"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => openEditModal(g)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setPasswordTarget(g)}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>Change Password</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={busyAccountKey === `${g.id}:toggle`}
                              onClick={() => handleToggleAccount(g)}
                            >
                              {busyAccountKey === `${g.id}:toggle` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : null}
                              <span>
                                {busyAccountKey === `${g.id}:toggle`
                                  ? "Updating..."
                                  : g.is_active
                                    ? "Suspend"
                                    : "Restore"}
                              </span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <TablePagination
                  totalItems={guardAccounts.length}
                  pageSize={PAGE_SIZE}
                  currentPage={safeGuardsPage}
                  onPageChange={setGuardsPage}
                />
              </>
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

      {/* Admin Edit Homeowner / Account Details Modal */}
      {editTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-account-modal-title"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h2
                  id="edit-account-modal-title"
                  className="text-base font-bold text-[#111827]"
                >
                  Edit Account Details
                </h2>
                <p className="text-xs font-medium text-[#64748B]">
                  {editTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !savingEdit && setEditTarget(null)}
                disabled={savingEdit}
                aria-label="Close edit account modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F5F8F6] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAccountEdit} className="space-y-4 p-5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-acc-name" required>
                  Full Name
                </Label>
                <Input
                  id="edit-acc-name"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  required
                />
              </div>
              {editTarget.role === "homeowner" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-acc-bldg">Building No.</Label>
                    <Input
                      id="edit-acc-bldg"
                      placeholder="e.g., 1"
                      value={editBuildingNo}
                      onChange={(e) => setEditBuildingNo(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-acc-unit">Unit No.</Label>
                    <Input
                      id="edit-acc-unit"
                      placeholder="e.g., 207"
                      value={editUnitNo}
                      onChange={(e) => setEditUnitNo(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={savingEdit}
                  onClick={() => setEditTarget(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
