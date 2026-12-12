"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  UserCheck,
  UserPlus,
  XCircle,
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
import type { InvitationRecord } from "@/services/invitation.service";
import type { UnitListItem } from "@/services/property.service";
import type { HomeownerRegistrationRecord } from "@/services/registration.service";

export function RegistrationsManager({
  initialRegistrations,
  initialInvitations,
  units,
}: {
  initialRegistrations: HomeownerRegistrationRecord[];
  initialInvitations: InvitationRecord[];
  units: UnitListItem[];
}) {
  const router = useRouter();
  const [items, setItems] = React.useState(initialRegistrations);
  const [invitations, setInvitations] = React.useState(initialInvitations);
  const [selectedUnits, setSelectedUnits] = React.useState<
    Record<string, string>
  >({});
  const [processingId, setProcessingId] = React.useState<string | null>(null);

  // Invitation generator state
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [buildingNo, setBuildingNo] = React.useState("");
  const [unitNo, setUnitNo] = React.useState("");
  const [inviteUnitId, setInviteUnitId] = React.useState("");
  const [creatingInvite, setCreatingInvite] = React.useState(false);

  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function refresh() {
    const [rRes, iRes] = await Promise.all([
      fetch("/api/registrations"),
      fetch("/api/registrations/invite"),
    ]);
    if (rRes.ok) {
      const json = (await rRes.json()) as {
        data: HomeownerRegistrationRecord[];
      };
      setItems(json.data);
    }
    if (iRes.ok) {
      const json = (await iRes.json()) as { data: InvitationRecord[] };
      setInvitations(json.data);
    }
    router.refresh();
  }

  async function handleCreateInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingInvite(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/registrations/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          buildingNo,
          unitNo,
          unitId: inviteUnitId || undefined,
        }),
      });
      const payload = (await res.json()) as {
        data?: InvitationRecord;
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to generate invitation code.",
        });
        return;
      }

      setFirstName("");
      setLastName("");
      setBuildingNo("");
      setUnitNo("");
      setInviteUnitId("");
      setFeedback({
        type: "success",
        text: `Invitation code ${payload.data.invitation_code} created for ${payload.data.homeowner_full_name}.`,
      });
      await refresh();
    } finally {
      setCreatingInvite(false);
    }
  }

  function getRegistrationUrl(code: string): string {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/register?code=${encodeURIComponent(code)}`;
  }

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ type: "success", text: `${label} copied to clipboard.` });
    } catch {
      setFeedback({
        type: "error",
        text: `Unable to copy ${label.toLowerCase()}. Copy it manually.`,
      });
    }
  }

  async function handleReview(id: string, action: "approve" | "reject") {
    setProcessingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/registrations/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          unitId: selectedUnits[id] || undefined,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update registration.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text:
          action === "approve"
            ? "Homeowner registration approved."
            : "Homeowner registration rejected.",
      });
      await refresh();
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-[#111827]">
          Homeowner Registrations & Invitations
        </h2>
        <p className="mt-1 text-sm font-medium text-[#4B5563]">
          Issue single-use invitation codes to verified homeowners and review
          pending account activations.
        </p>
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Generate Homeowner Invitation Code */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#15803D]">
            <KeyRound className="h-5 w-5" />
            <CardTitle>Generate Homeowner Invitation Code</CardTitle>
          </div>
          <CardDescription>
            Enter the verified homeowner&apos;s basic information. The homeowner
            will complete their email, password, and Resident Information Form.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreateInvite}
            className="grid gap-4 sm:grid-cols-5 sm:items-end"
          >
            <div className="space-y-1.5">
              <Label htmlFor="inv-first" required>
                First Name
              </Label>
              <Input
                id="inv-first"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-last" required>
                Last Name
              </Label>
              <Input
                id="inv-last"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-bldg" required>
                Building No.
              </Label>
              <Input
                id="inv-bldg"
                placeholder="e.g., 1"
                value={buildingNo}
                onChange={(e) => setBuildingNo(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-unit" required>
                Unit No.
              </Label>
              <Input
                id="inv-unit"
                placeholder="e.g., 204"
                value={unitNo}
                onChange={(e) => setUnitNo(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={creatingInvite}>
              <Plus className="h-4 w-4" />
              <span>{creatingInvite ? "Creating..." : "Generate Code"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Active & Used Invitation Codes */}
      {invitations.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Issued Invitation Codes ({invitations.length})</CardTitle>
            <CardDescription>
              Copy and send the registration link or code to the homeowner.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {/* Mobile Card Layout (Chunking & Law of Common Region — zero horizontal clipping) */}
            <div className="divide-y divide-[#E5E7EB] md:hidden">
              {invitations.map((inv) => (
                <div key={inv.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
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
                      className="shrink-0 capitalize"
                    >
                      {inv.status}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-[#D1D5DB] bg-[#F5F8F6] px-3 py-2">
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                        Invitation Code
                      </span>
                      <span className="font-mono text-sm font-bold text-[#15803D]">
                        {inv.invitation_code}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        handleCopy(inv.invitation_code, "Invitation code")
                      }
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Code</span>
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#4B5563]">
                      Expires {new Date(inv.expires_at).toLocaleDateString()}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          handleCopy(
                            getRegistrationUrl(inv.invitation_code),
                            "Registration link",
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

            {/* Desktop Table Layout */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invitation Code</TableHead>
                    <TableHead>Homeowner</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Registration Link</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invitations.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#15803D]">
                            {inv.invitation_code}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(inv.invitation_code, "Invitation code")
                            }
                            title="Copy invitation code"
                            aria-label={`Copy code ${inv.invitation_code}`}
                            className="rounded p-1 text-[#4B5563] hover:bg-[#F5F8F6] hover:text-[#15803D]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </TableCell>
                      <TableCell className="font-semibold text-[#111827]">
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
                                "Registration link",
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
                      <TableCell className="whitespace-nowrap text-xs font-semibold text-[#4B5563]">
                        {new Date(inv.expires_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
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
      ) : null}

      {/* Pending / Reviewed Homeowner Account Requests */}
      {items.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="No homeowner account requests yet"
          description="Homeowners who register with an invitation code will appear here for administrator approval."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Homeowner</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Assign Unit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="font-medium">{item.full_name}</div>
                    <div className="text-xs text-[#64748B]">{item.email}</div>
                  </TableCell>
                  <TableCell>
                    Building {item.requested_building_no} · Unit{" "}
                    {item.requested_unit_no}
                  </TableCell>
                  <TableCell>
                    {item.approval_status === "pending" ? (
                      <select
                        value={selectedUnits[item.id] ?? ""}
                        onChange={(e) =>
                          setSelectedUnits((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        aria-label={`Assign unit for ${item.full_name}`}
                        className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs"
                      >
                        <option value="">Optional unit assignment</option>
                        {units
                          .filter((u) => u.status === "active")
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              Bldg {u.buildingNo} · Unit {u.unit_no}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <span className="text-xs text-[#64748B]">Reviewed</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        item.approval_status === "approved"
                          ? "success"
                          : item.approval_status === "rejected"
                            ? "error"
                            : "warning"
                      }
                      className="capitalize"
                    >
                      {item.approval_status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {item.approval_status === "pending" ? (
                      <div className="inline-flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={processingId === item.id}
                          onClick={() => handleReview(item.id, "approve")}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={processingId === item.id}
                          onClick={() => handleReview(item.id, "reject")}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-[#64748B]">—</span>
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
