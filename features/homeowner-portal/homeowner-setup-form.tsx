"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Loader2,
  Pencil,
  PhoneCall,
  User,
} from "lucide-react";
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

const WIZARD_STEPS = [
  { id: 1, title: "Personal Information", icon: User },
  { id: 2, title: "Emergency Contact", icon: PhoneCall },
  { id: 3, title: "Overview & Confirm", icon: CheckCircle2 },
] as const;

type WizardStep = 1 | 2 | 3;

export function HomeownerSetupForm({
  context,
}: {
  context: HomeownerPortalContext;
}) {
  const router = useRouter();
  const draftKey = `homeowner_setup_draft_${context.homeownerId}`;
  const nameParts = context.homeownerName.trim().split(/\s+/);

  const [step, setStep] = React.useState<WizardStep>(1);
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
        const parsed = JSON.parse(raw) as Record<string, string | number>;
        if (parsed.step === 1 || parsed.step === 2 || parsed.step === 3) {
          setStep(parsed.step);
        }
        if (typeof parsed.firstName === "string" && parsed.firstName)
          setFirstName(parsed.firstName);
        if (typeof parsed.middleName === "string" && parsed.middleName)
          setMiddleName(parsed.middleName);
        if (typeof parsed.lastName === "string" && parsed.lastName)
          setLastName(parsed.lastName);
        if (typeof parsed.suffix === "string" && parsed.suffix)
          setSuffix(parsed.suffix);
        if (
          typeof parsed.relationshipToOwner === "string" &&
          parsed.relationshipToOwner
        )
          setRelationshipToOwner(parsed.relationshipToOwner);
        if (typeof parsed.dateOfBirth === "string" && parsed.dateOfBirth)
          setDateOfBirth(parsed.dateOfBirth);
        if (typeof parsed.gender === "string" && parsed.gender)
          setGender(parsed.gender);
        if (typeof parsed.civilStatus === "string" && parsed.civilStatus)
          setCivilStatus(parsed.civilStatus);
        if (typeof parsed.mobileNumber === "string" && parsed.mobileNumber)
          setMobileNumber(parsed.mobileNumber);
        if (typeof parsed.companyName === "string" && parsed.companyName)
          setCompanyName(parsed.companyName);
        if (typeof parsed.position === "string" && parsed.position)
          setPosition(parsed.position);
        if (typeof parsed.workAddress === "string" && parsed.workAddress)
          setWorkAddress(parsed.workAddress);
        if (
          typeof parsed.emergencyFirstName === "string" &&
          parsed.emergencyFirstName
        )
          setEmergencyFirstName(parsed.emergencyFirstName);
        if (
          typeof parsed.emergencyLastName === "string" &&
          parsed.emergencyLastName
        )
          setEmergencyLastName(parsed.emergencyLastName);
        if (
          typeof parsed.emergencyContactNumber === "string" &&
          parsed.emergencyContactNumber
        )
          setEmergencyContactNumber(parsed.emergencyContactNumber);
        if (
          typeof parsed.emergencyRelationship === "string" &&
          parsed.emergencyRelationship
        )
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

  // Auto-save draft whenever any field or step changes
  React.useEffect(() => {
    if (!draftReady) return;
    try {
      window.sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          step,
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
    step,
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

  function handleNextFromStep1(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !relationshipToOwner.trim()) {
      setFeedback({
        type: "error",
        text: "Enter your first name, last name, and relationship to owner.",
      });
      return;
    }
    if (mobileNumber.trim() && !/^\d{7,15}$/.test(mobileNumber.trim())) {
      setFeedback({
        type: "error",
        text: "Mobile Number must contain numbers only (7 to 15 digits).",
      });
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleNextFromStep2(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !emergencyFirstName.trim() ||
      !emergencyLastName.trim() ||
      !emergencyContactNumber.trim() ||
      !emergencyRelationship.trim()
    ) {
      setFeedback({
        type: "error",
        text: "Complete all required emergency contact fields.",
      });
      return;
    }
    if (!/^\d{7,15}$/.test(emergencyContactNumber.trim())) {
      setFeedback({
        type: "error",
        text: "Emergency Contact Number must contain numbers only (7 to 15 digits).",
      });
      return;
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleConfirmSubmit() {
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

  const fullNameDisplay = [firstName, middleName, lastName, suffix]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

  const emergencyFullNameDisplay = [emergencyFirstName, emergencyLastName]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {redirecting ? (
        <PagePreloader label="Opening your portal..." fullScreen />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#15803D]">
            Account Setup · Step {step} of 3
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            {step === 1
              ? "Personal Information"
              : step === 2
                ? "Emergency Contact"
                : "Review & Confirm"}
          </h1>
        </div>
        <Badge variant="success" className="gap-1.5 px-3 py-1">
          <Building2 className="h-3.5 w-3.5" />
          Building {context.buildingNo} · Unit {context.unitNo}
        </Badge>
      </div>

      {/* 3-Step Wizard Progress Bar */}
      <nav aria-label="Setup steps">
        <ol className="grid grid-cols-3 gap-2 rounded-xl border border-[#D1D5DB] bg-white p-2">
          {WIZARD_STEPS.map((s) => {
            const isCompleted = step > s.id;
            const isActive = step === s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={s.id > step}
                  onClick={() => s.id < step && setStep(s.id)}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-bold transition-colors sm:text-sm ${
                    isActive
                      ? "bg-[#15803D] text-white"
                      : isCompleted
                        ? "bg-[#DCFCE7] text-[#15803D] hover:bg-[#BBF7D0]"
                        : "cursor-not-allowed text-[#64748B]"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      isActive
                        ? "bg-white text-[#15803D]"
                        : isCompleted
                          ? "bg-[#15803D] text-white"
                          : "bg-[#E5E7EB] text-[#4B5563]"
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      s.id
                    )}
                  </span>
                  <span className="hidden truncate sm:inline">{s.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {draftRestored ? (
        <p className="rounded-lg border border-[#BBF7D0] bg-[#DCFCE7]/50 px-3 py-2 text-xs font-semibold text-[#15803D]">
          Draft restored automatically. Your entries are saved as you type.
        </p>
      ) : null}

      {/* STEP 1: PERSONAL INFORMATION */}
      {step === 1 ? (
        <form onSubmit={handleNextFromStep1} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>
                Fill in your resident details to continue. You can add other
                household members after setup.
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
                <Label htmlFor="s-mid">Middle Name</Label>
                <Input
                  id="s-mid"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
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
                <Label htmlFor="s-suf">Suffix</Label>
                <Input
                  id="s-suf"
                  placeholder="Jr., III"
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

          <div className="flex justify-end">
            <Button type="submit" size="lg" className="w-full sm:w-auto">
              <span>Next: Emergency Contact</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      ) : null}

      {/* STEP 2: EMERGENCY CONTACT */}
      {step === 2 ? (
        <form onSubmit={handleNextFromStep2} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Emergency Contact</CardTitle>
              <CardDescription>
                Enter the person to contact in case of an emergency.
              </CardDescription>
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

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setStep(1)}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </Button>
            <Button type="submit" size="lg">
              <span>Next: Review &amp; Confirm</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      ) : null}

      {/* STEP 3: OVERVIEW & CONFIRMATION */}
      {step === 3 ? (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>
                  Review your details before proceeding.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setStep(1)}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </Button>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">Full Name</p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {fullNameDisplay || "—"}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Assigned Property
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  Building {context.buildingNo} · Unit {context.unitNo}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Relationship to Owner
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {relationshipToOwner || "—"}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Mobile Number
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {mobileNumber || "Not provided"}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Date of Birth / Gender / Civil Status
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {[dateOfBirth, gender, civilStatus]
                    .filter(Boolean)
                    .join(" · ") || "Not provided"}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Employment
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {[companyName, position].filter(Boolean).join(" — ") ||
                    "Not provided"}
                </p>
                {workAddress ? (
                  <p className="mt-0.5 text-xs text-[#4B5563]">{workAddress}</p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Emergency Contact</CardTitle>
                <CardDescription>
                  Verify your emergency contact details.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setStep(2)}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </Button>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">Name</p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {emergencyFullNameDisplay || "—"}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Contact Number
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {emergencyContactNumber || "—"}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Relationship
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {emergencyRelationship || "—"}
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={saving || redirecting}
              onClick={() => setStep(2)}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </Button>
            <Button
              type="button"
              size="lg"
              disabled={saving || redirecting}
              onClick={handleConfirmSubmit}
            >
              {saving || redirecting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {saving || redirecting
                  ? "Saving Information..."
                  : "Confirm & Proceed to My Account"}
              </span>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
