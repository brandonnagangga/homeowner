"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, CheckCircle2, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PagePreloader } from "@/components/ui/preloader";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastBanner } from "@/components/ui/toast-banner";
import type { HomeownerPortalContext } from "@/services/homeowner-portal.service";

export function HomeownerSetupForm({
  context,
}: {
  context: HomeownerPortalContext;
}) {
  const router = useRouter();
  const draftKey = `homeowner_setup_draft_${context.homeownerId}`;
  const nameParts = context.homeownerName.trim().split(/\s+/);
  const [firstName, setFirstName] = React.useState(nameParts[0] ?? "");
  const [middleName, setMiddleName] = React.useState("");
  const [lastName, setLastName] = React.useState(
    nameParts.slice(1).join(" ") || "",
  );
  const [suffix, setSuffix] = React.useState("");
  const [relationshipToOwner, setRelationshipToOwner] = React.useState("Owner");
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [gender, setGender] = React.useState("");
  const [civilStatus, setCivilStatus] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [companyName, setCompanyName] = React.useState("");
  const [position, setPosition] = React.useState("");
  const [workAddress, setWorkAddress] = React.useState("");

  const [emergencyFirstName, setEmergencyFirstName] = React.useState("");
  const [emergencyLastName, setEmergencyLastName] = React.useState("");
  const [emergencyContactNumber, setEmergencyContactNumber] =
    React.useState("");
  const [emergencyRelationship, setEmergencyRelationship] = React.useState("");

  const [draftRestored, setDraftRestored] = React.useState(false);
  const [draftReady, setDraftReady] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Restore saved draft after mount so accidental reloads never lose typed input
  React.useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      try {
        const raw = window.sessionStorage.getItem(draftKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed.firstName) setFirstName(parsed.firstName);
        if (parsed.middleName) setMiddleName(parsed.middleName);
        if (parsed.lastName) setLastName(parsed.lastName);
        if (parsed.suffix) setSuffix(parsed.suffix);
        if (parsed.relationshipToOwner)
          setRelationshipToOwner(parsed.relationshipToOwner);
        if (parsed.dateOfBirth) setDateOfBirth(parsed.dateOfBirth);
        if (parsed.gender) setGender(parsed.gender);
        if (parsed.civilStatus) setCivilStatus(parsed.civilStatus);
        if (parsed.mobileNumber) setMobileNumber(parsed.mobileNumber);
        if (parsed.companyName) setCompanyName(parsed.companyName);
        if (parsed.position) setPosition(parsed.position);
        if (parsed.workAddress) setWorkAddress(parsed.workAddress);
        if (parsed.emergencyFirstName)
          setEmergencyFirstName(parsed.emergencyFirstName);
        if (parsed.emergencyLastName)
          setEmergencyLastName(parsed.emergencyLastName);
        if (parsed.emergencyContactNumber)
          setEmergencyContactNumber(parsed.emergencyContactNumber);
        if (parsed.emergencyRelationship)
          setEmergencyRelationship(parsed.emergencyRelationship);
        setDraftRestored(true);
      } catch {
        // Ignore malformed draft
      } finally {
        setDraftReady(true);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [draftKey]);

  // Auto-save draft whenever any field changes (only after initial restore check completes)
  React.useEffect(() => {
    if (!draftReady) return;
    try {
      window.sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          firstName,
          middleName,
          lastName,
          suffix,
          relationshipToOwner,
          dateOfBirth,
          gender,
          civilStatus,
          mobileNumber,
          companyName,
          position,
          workAddress,
          emergencyFirstName,
          emergencyLastName,
          emergencyContactNumber,
          emergencyRelationship,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    draftReady,
    draftKey,
    firstName,
    middleName,
    lastName,
    suffix,
    relationshipToOwner,
    dateOfBirth,
    gender,
    civilStatus,
    mobileNumber,
    companyName,
    position,
    workAddress,
    emergencyFirstName,
    emergencyLastName,
    emergencyContactNumber,
    emergencyRelationship,
  ]);

  const unitId = context.units[0]?.unitId ?? "";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!unitId) {
      setFeedback({
        type: "error",
        text: "No unit is assigned to your account yet. Contact the administrator.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/homeowner/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId,
          relationshipToOwner,
          firstName,
          middleName,
          lastName,
          suffix,
          dateOfBirth,
          gender,
          civilStatus,
          mobileNumber,
          companyName,
          position,
          workAddress,
          emergencyFirstName,
          emergencyLastName,
          emergencyContactNumber,
          emergencyRelationship,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to save your information.",
        });
        setSaving(false);
        return;
      }

      try {
        window.sessionStorage.removeItem(draftKey);
      } catch {
        // Ignore
      }
      setRedirecting(true);
      router.push(payload.redirectTo ?? "/homeowner/dashboard");
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {redirecting ? (
        <PagePreloader label="Opening your portal..." fullScreen />
      ) : null}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#15803D]">
          <span>Step 2 of 2</span>
          <span>·</span>
          <span>Setup Information</span>
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-[#111827]">
          Complete Your Resident Information
        </h2>
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {draftRestored ? (
        <p className="rounded-lg border border-[#BBF7D0] bg-[#DCFCE7]/50 px-3 py-2 text-xs font-semibold text-[#15803D]">
          Draft restored automatically. Your entries are saved as you type.
        </p>
      ) : null}

      {/* Assigned Property Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#DCFCE7]/50 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#15803D]">
          <Building2 className="h-4 w-4" />
          <span>
            Assigned Property: Building {context.buildingNo} · Unit{" "}
            {context.unitNo}
          </span>
        </div>
        <Badge variant="success">Verified by Invite</Badge>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
            <CardDescription>
              You can also add more household members later in My Household.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="s-first" required>
                First Name
              </Label>
              <Input
                id="s-first"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-last" required>
                Last Name
              </Label>
              <Input
                id="s-last"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-middle">Middle Name</Label>
              <Input
                id="s-middle"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-suffix">Suffix</Label>
              <Input
                id="s-suffix"
                placeholder="Jr., Sr., III"
                value={suffix}
                onChange={(e) => setSuffix(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-rel" required>
                Relationship to Owner
              </Label>
              <Input
                id="s-rel"
                value={relationshipToOwner}
                onChange={(e) => setRelationshipToOwner(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-mobile">Mobile Number</Label>
              <Input
                id="s-mobile"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={15}
                placeholder="09XXXXXXXXX (numbers only)"
                value={mobileNumber}
                onChange={(e) =>
                  setMobileNumber(e.target.value.replace(/\D/g, ""))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-dob">Date of Birth</Label>
              <Input
                id="s-dob"
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-gender">Gender</Label>
              <select
                id="s-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827]"
              >
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-civil">Civil Status</Label>
              <select
                id="s-civil"
                value={civilStatus}
                onChange={(e) => setCivilStatus(e.target.value)}
                className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827]"
              >
                <option value="">Select</option>
                <option value="Single">Single</option>
                <option value="Married">Married</option>
                <option value="Widowed">Widowed</option>
                <option value="Separated">Separated</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-company">Company Name</Label>
              <Input
                id="s-company"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-pos">Position</Label>
              <Input
                id="s-pos"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="s-work">Work Address</Label>
              <Input
                id="s-work"
                value={workAddress}
                onChange={(e) => setWorkAddress(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Emergency Contact</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="s-em-first" required>
                First Name
              </Label>
              <Input
                id="s-em-first"
                value={emergencyFirstName}
                onChange={(e) => setEmergencyFirstName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-em-last" required>
                Last Name
              </Label>
              <Input
                id="s-em-last"
                value={emergencyLastName}
                onChange={(e) => setEmergencyLastName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-em-phone" required>
                Contact Number
              </Label>
              <Input
                id="s-em-phone"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={15}
                placeholder="09XXXXXXXXX (numbers only)"
                value={emergencyContactNumber}
                onChange={(e) =>
                  setEmergencyContactNumber(e.target.value.replace(/\D/g, ""))
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-em-rel" required>
                Relationship
              </Label>
              <Input
                id="s-em-rel"
                placeholder="Spouse, Parent, Sibling"
                value={emergencyRelationship}
                onChange={(e) => setEmergencyRelationship(e.target.value)}
                required
              />
            </div>
          </CardContent>
        </Card>

        <Button
          type="submit"
          size="lg"
          disabled={saving || redirecting}
          className="w-full"
        >
          {saving || redirecting ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          )}
          <span>
            {saving || redirecting
              ? "Saving Information..."
              : "Save & Proceed to My Account"}
          </span>
        </Button>
      </form>
    </div>
  );
}
