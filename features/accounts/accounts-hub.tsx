"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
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
  const [activeTab, setActiveTab] = React.useState<"directory" | "guard">(
    "directory",
  );
  const [accounts, setAccounts] = React.useState(initialAccounts);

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
  }

  async function handleTogglePropertyVerification(account: AccountSummaryRow) {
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
  }

  return (
    <div className="space-y-6">
      <PageHeaderHelp
        title="Accounts"
        helpText="Monitor self-registered homeowner accounts, verify property details, suspend or restore accounts, change passwords, or create Guard accounts."
      />

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* 2 Clean Tabs */}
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
          <span>Registered Accounts ({accounts.length})</span>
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

      {/* TAB 1: Accounts Directory + Residents */}
      {activeTab === "directory" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Registered Accounts ({accounts.length})</CardTitle>
              <CardDescription>
                Homeowners register directly at /register and verify their email
                address. Email verification is separate from property
                verification.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile Cards */}
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {accounts.map((acc) => {
                  const isEmailVerified = Boolean(acc.email_verified_at);
                  const isPropVerified =
                    acc.property_verification_status === "verified";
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
                    {accounts.map((acc) => {
                      const isEmailVerified = Boolean(acc.email_verified_at);
                      const isPropVerified =
                        acc.property_verification_status === "verified";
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
                            {acc.requested_building_no || acc.requested_unit_no
                              ? `Bldg ${acc.requested_building_no ?? "—"} · Unit ${acc.requested_unit_no ?? "—"}`
                              : "—"}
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
                                  onClick={() =>
                                    handleTogglePropertyVerification(acc)
                                  }
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>
                                    {isPropVerified
                                      ? "Unverify"
                                      : "Verify Property"}
                                  </span>
                                </Button>
                              ) : null}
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
                                onClick={() => handleToggleAccount(acc)}
                              >
                                {acc.is_active ? "Suspend" : "Restore"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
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

      {/* TAB 2: Create Guard / Admin Account */}
      {activeTab === "guard" ? (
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
