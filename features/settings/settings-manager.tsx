"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  KeyRound,
  Shield,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeaderHelp } from "@/components/ui/page-header-help";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LocationsManager } from "@/features/locations/locations-manager";
import { ToastBanner } from "@/components/ui/toast-banner";
import type { LocationRecord } from "@/services/location.service";

export interface SettingsPageData {
  settings: Record<string, string | number>;
  stats: {
    totalResidents: number;
    totalGuests: number;
    residentLogCount: number;
    guestLogCount: number;
    historicalLogCount: number;
    openEntryCount: number;
    completedLogCount: number;
    estimatedUsedMb: number;
    configuredLimitMb: number;
    warningPercent: number;
    criticalPercent: number;
    lastExportDate: string | null;
    lastImportDate: string | null;
    lastCleanupDate: string | null;
    measuredAt: string;
  };
  staffAccounts: Array<{
    id: string;
    full_name: string;
    email: string;
    role: string;
    is_active: boolean;
  }>;
  auditLogs: Array<{
    id: string;
    actor_email: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    reason: string | null;
    created_at: string;
  }>;
}

type SettingsTab = "location" | "general" | "data" | "staff" | "audit" | "privacy";

export function SettingsManager({
  data,
  initialLocations,
}: {
  data: SettingsPageData;
  initialLocations: LocationRecord[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<SettingsTab>("location");
  const [associationName, setAssociationName] = React.useState(
    String(data.settings.association_name ?? "Resident Portal"),
  );
  const [associationId, setAssociationId] = React.useState(
    String(data.settings.association_identifier ?? "ASSOC-001"),
  );
  const [timezone, setTimezone] = React.useState(
    String(data.settings.display_timezone ?? "Asia/Manila"),
  );
  const [defaultRadius, setDefaultRadius] = React.useState(
    String(data.settings.default_radius_meters ?? 50),
  );
  const [warningPercent, setWarningPercent] = React.useState(
    String(data.settings.storage_warning_percent ?? 80),
  );
  const [criticalPercent, setCriticalPercent] = React.useState(
    String(data.settings.storage_critical_percent ?? 90),
  );
  const [saving, setSaving] = React.useState(false);
  const [savedMsg, setSavedMsg] = React.useState<string | null>(null);
  const [passwordTarget, setPasswordTarget] =
    React.useState<PasswordTargetAccount | null>(null);
  const [accountToast, setAccountToast] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const usedPercent = Math.min(
    100,
    Math.round(
      (data.stats.estimatedUsedMb / Math.max(1, data.stats.configuredLimitMb)) *
        100,
    ),
  );

  async function handleSaveGeneral(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          association_name: associationName,
          association_identifier: associationId,
          display_timezone: timezone,
          default_radius_meters: Number(defaultRadius),
          storage_warning_percent: Number(warningPercent),
          storage_critical_percent: Number(criticalPercent),
        }),
      });
      if (res.ok) {
        setSavedMsg("Settings saved successfully.");
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeaderHelp
        title="Settings"
        helpText="Set the reference map location (e.g., Valley View) and radius, configure association preferences, monitor storage, and review audit logs."
      />

      <ToastBanner toast={accountToast} onDismiss={() => setAccountToast(null)} />

      {/* Settings Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-2">
        {(
          [
            { id: "location", label: "Location Setup" },
            { id: "general", label: "General" },
            { id: "data", label: "Data Management" },
            { id: "staff", label: "Accounts" },
            { id: "audit", label: `Audit Logs (${data.auditLogs.length})` },
            { id: "privacy", label: "Privacy & Security" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={
              activeTab === tab.id
                ? "rounded-lg bg-[#DCFCE7] px-3.5 py-2 text-sm font-bold text-[#15803D]"
                : "rounded-lg px-3.5 py-2 text-sm font-semibold text-[#374151] hover:bg-white hover:text-[#111827]"
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Location Setup Tab */}
      {activeTab === "location" ? (
        <LocationsManager initialLocations={initialLocations} />
      ) : null}

      {/* General Tab */}
      {activeTab === "general" ? (
        <Card>
          <CardHeader>
            <CardTitle>General & Threshold Settings</CardTitle>
            <CardDescription>
              Configure association identity, display timezone (Asia/Manila),
              and storage warning thresholds.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {savedMsg ? (
              <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-2.5 text-sm text-[#15803D]">
                <CheckCircle2 className="h-4 w-4" />
                <span>{savedMsg}</span>
              </div>
            ) : null}

            <form
              onSubmit={handleSaveGeneral}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="set-name" required>
                  Association Name
                </Label>
                <Input
                  id="set-name"
                  value={associationName}
                  onChange={(e) => setAssociationName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-id" required>
                  Association Identifier
                </Label>
                <Input
                  id="set-id"
                  value={associationId}
                  onChange={(e) => setAssociationId(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-tz" required>
                  Display Timezone
                </Label>
                <Input
                  id="set-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-rad" required>
                  Default Allowed Radius (Meters)
                </Label>
                <Input
                  id="set-rad"
                  type="number"
                  min={5}
                  max={5000}
                  value={defaultRadius}
                  onChange={(e) => setDefaultRadius(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-warn" required>
                  Storage Warning Threshold (%)
                </Label>
                <Input
                  id="set-warn"
                  type="number"
                  min={50}
                  max={95}
                  value={warningPercent}
                  onChange={(e) => setWarningPercent(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-crit" required>
                  Storage Critical Threshold (%)
                </Label>
                <Input
                  id="set-crit"
                  type="number"
                  min={60}
                  max={99}
                  value={criticalPercent}
                  onChange={(e) => setCriticalPercent(e.target.value)}
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Settings"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Data Management Tab */}
      {activeTab === "data" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#15803D]">
                  <Database className="h-5 w-5" />
                  <CardTitle>Database Storage Usage</CardTitle>
                </div>
                <Button asChild size="sm" variant="secondary">
                  <Link href="/logbook">Open Weekly Export</Link>
                </Button>
              </div>
              <CardDescription>
                Measured at {new Date(data.stats.measuredAt).toLocaleString()}.
                Text-only records; no images or files are stored permanently.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>
                    Used: <strong>{data.stats.estimatedUsedMb.toFixed(2)} MB</strong>{" "}
                    of {data.stats.configuredLimitMb} MB
                  </span>
                  <span className="font-medium text-[#15803D]">
                    {usedPercent}%
                  </span>
                </div>
                <Progress value={usedPercent} />
              </div>

              {usedPercent >= data.stats.warningPercent ? (
                <div className="flex items-center gap-2 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-sm text-[#B45309]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Storage usage has reached the configured warning threshold.
                    Run Weekly Export to archive completed logs.
                  </span>
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-4 text-sm">
                <div className="rounded-lg border border-[#E5E7EB] p-3">
                  <p className="text-xs text-[#64748B]">Total Residents</p>
                  <p className="mt-1 text-lg font-semibold">
                    {data.stats.totalResidents}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] p-3">
                  <p className="text-xs text-[#64748B]">Total Guests</p>
                  <p className="mt-1 text-lg font-semibold">
                    {data.stats.totalGuests}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] p-3">
                  <p className="text-xs text-[#64748B]">Completed Logs</p>
                  <p className="mt-1 text-lg font-semibold">
                    {data.stats.completedLogCount}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] p-3">
                  <p className="text-xs text-[#64748B]">Open Entries</p>
                  <p className="mt-1 text-lg font-semibold">
                    {data.stats.openEntryCount}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Staff Accounts Tab */}
      {activeTab === "staff" ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <Users className="h-5 w-5" />
              <CardTitle>Registered User Accounts</CardTitle>
            </div>
            <CardDescription>
              Reset passwords for administrators, guards, and homeowners here or
              from Register Account → Directory.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {/* Mobile Cards */}
            <div className="divide-y divide-[#E5E7EB] md:hidden">
              {data.staffAccounts.map((acc) => (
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
                    <Badge variant={acc.is_active ? "success" : "neutral"}>
                      {acc.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="neutral" className="capitalize">
                      {acc.role === "staff" ? "Guard" : acc.role}
                    </Badge>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setPasswordTarget(acc)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Change Password</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Full Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.staffAccounts.map((acc) => (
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
                        <Badge variant={acc.is_active ? "success" : "neutral"}>
                          {acc.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setPasswordTarget(acc)}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Change Password</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Audit Logs Tab */}
      {activeTab === "audit" ? (
        <Card>
          <CardHeader>
            <CardTitle>Audit Logs</CardTitle>
            <CardDescription>
              Recorded administrative actions, guard-assisted entries, manual
              corrections, exports, deletions, and historical imports.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Record</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.auditLogs.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-8 text-center text-sm text-[#64748B]"
                    >
                      No audit events recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs text-[#64748B]">
                        {new Date(log.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-xs">
                        {log.actor_email}
                      </TableCell>
                      <TableCell className="font-medium">{log.action}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.entity_id ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs text-[#64748B]">
                        {log.reason ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {/* Privacy & Security Tab */}
      {activeTab === "privacy" ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <Shield className="h-5 w-5" />
              <CardTitle>Privacy and Data Protection Notice</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-[#475569]">
            <p>
              This system collects structured text information solely for
              resident and guest entry and exit monitoring. It does not store
              photographs, signatures, or identity document files.
            </p>
            <p>
              Location verification runs only during active check-in or
              check-out requests. Continuous or background GPS tracking is never
              performed.
            </p>
            <p>
              Exported Excel files contain personal information and must be
              stored securely by authorized administrators.
            </p>
          </CardContent>
        </Card>
      ) : null}
      <ChangePasswordDialog
        account={passwordTarget}
        onClose={() => setPasswordTarget(null)}
        onSuccess={(message) => {
          setAccountToast({ type: "success", text: message });
          router.refresh();
        }}
      />
    </div>
  );
}
