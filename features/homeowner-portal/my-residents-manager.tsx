"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Users, X } from "lucide-react";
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

export function MyResidentsManager({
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

  const [unitId, setUnitId] = React.useState(context.units[0]?.unitId ?? "");
  const [relationshipToOwner, setRelationshipToOwner] = React.useState("Spouse");
  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [emergencyLastName, setEmergencyLastName] = React.useState("");
  const [emergencyFirstName, setEmergencyFirstName] = React.useState("");
  const [emergencyContactNumber, setEmergencyContactNumber] = React.useState("");
  const [emergencyRelationship, setEmergencyRelationship] = React.useState("Spouse");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/homeowner/residents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId,
          relationshipToOwner,
          lastName,
          firstName,
          middleName,
          mobileNumber,
          email,
          emergencyLastName,
          emergencyFirstName,
          emergencyContactNumber,
          emergencyRelationship,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to register household resident.",
        });
        return;
      }

      setShowForm(false);
      setLastName("");
      setFirstName("");
      setMiddleName("");
      setFeedback({
        type: "success",
        text: "Household resident added to your unit.",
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
            My Residents
          </h2>
          <p className="text-sm text-[#64748B]">
            Register household members under Building {context.buildingNo} ·
            Unit {context.unitNo}. Property assignment changes require
            administrator review.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          disabled={context.units.length === 0}
        >
          <Plus className="h-4 w-4" />
          <span>Add Household Member</span>
        </Button>
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {showForm ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Register Household Member</CardTitle>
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
                <Label htmlFor="hr-unit" required>
                  Assigned Unit
                </Label>
                <select
                  id="hr-unit"
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  required
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                >
                  {context.units.map((u) => (
                    <option key={u.unitId} value={u.unitId}>
                      Building {u.buildingNo} · Unit {u.unitNo}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-rel" required>
                  Relationship to Owner
                </Label>
                <Input
                  id="hr-rel"
                  value={relationshipToOwner}
                  onChange={(e) => setRelationshipToOwner(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-last" required>
                  Last Name
                </Label>
                <Input
                  id="hr-last"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-first" required>
                  First Name
                </Label>
                <Input
                  id="hr-first"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-middle">Middle Name</Label>
                <Input
                  id="hr-middle"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-mobile">Mobile Number</Label>
                <Input
                  id="hr-mobile"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-email">Email Address</Label>
                <Input
                  id="hr-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-em-first" required>
                  Emergency Contact First Name
                </Label>
                <Input
                  id="hr-em-first"
                  value={emergencyFirstName}
                  onChange={(e) => setEmergencyFirstName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-em-last" required>
                  Emergency Contact Last Name
                </Label>
                <Input
                  id="hr-em-last"
                  value={emergencyLastName}
                  onChange={(e) => setEmergencyLastName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-em-phone" required>
                  Emergency Contact Number
                </Label>
                <Input
                  id="hr-em-phone"
                  value={emergencyContactNumber}
                  onChange={(e) => setEmergencyContactNumber(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-em-rel" required>
                  Emergency Relationship
                </Label>
                <Input
                  id="hr-em-rel"
                  value={emergencyRelationship}
                  onChange={(e) => setEmergencyRelationship(e.target.value)}
                  required
                />
              </div>
              <div className="flex items-end gap-2 sm:col-span-3">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Household Member"}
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

      {context.residents.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No household residents registered"
          description="Add your resident profile and household members under your assigned unit."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resident ID</TableHead>
                <TableHead>Full Name</TableHead>
                <TableHead>Relationship</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {context.residents.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs text-[#64748B]">
                    {r.resident_code}
                  </TableCell>
                  <TableCell className="font-medium">{r.fullName}</TableCell>
                  <TableCell>{r.relationship_to_owner}</TableCell>
                  <TableCell>
                    Building {r.buildingNo} · Unit {r.unitNo}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={r.status === "active" ? "success" : "neutral"}
                      className="capitalize"
                    >
                      {r.status}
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
