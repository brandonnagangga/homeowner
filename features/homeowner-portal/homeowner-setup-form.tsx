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
import { PagePreloader } from "@/components/ui/preloader";
import { Progress } from "@/components/ui/progress";
import { ToastBanner } from "@/components/ui/toast-banner";
import type { HomeownerPortalContext } from "@/services/homeowner-portal.service";
import type { UnitListItem } from "@/services/property.service";
import type { BuildingRow } from "@/types/database";

const WIZARD_STEPS = [
  { id: 1, title: "Personal Information", icon: User },
  { id: 2, title: "Emergency Contact", icon: PhoneCall },
  { id: 3, title: "Property Information", icon: Building2 },
  { id: 4, title: "Review Information", icon: CheckCircle2 },
] as const;

type WizardStep = 1 | 2 | 3 | 4;

export function HomeownerSetupForm({
  context,
  verifiedEmail,
  buildings,
  units,
}: {
  context: HomeownerPortalContext;
  verifiedEmail: string;
  buildings: BuildingRow[];
  units: UnitListItem[];
}) {
  const router = useRouter();
  const draftKey = `homeowner_setup_draft_${verifiedEmail.toLowerCase()}`;
  const todayIso = new Date().toISOString().slice(0, 10);

  const [step, setStep] = React.useState<WizardStep>(1);

  // Step 1 — Personal Information
  const [relationshipToOwner, setRelationshipToOwner] = React.useState("Owner");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [suffix, setSuffix] = React.useState("");
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [gender, setGender] = React.useState("");
  const [civilStatus, setCivilStatus] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [companyName, setCompanyName] = React.useState("");
  const [position, setPosition] = React.useState("");
  const [workAddress, setWorkAddress] = React.useState("");

  // Step 2 — Emergency Contact
  const [emergencyFirstName, setEmergencyFirstName] = React.useState("");
  const [emergencyMiddleName, setEmergencyMiddleName] = React.useState("");
  const [emergencyLastName, setEmergencyLastName] = React.useState("");
  const [emergencySuffix, setEmergencySuffix] = React.useState("");
  const [emergencyContactNumber, setEmergencyContactNumber] =
    React.useState("");
  const [emergencyRelationship, setEmergencyRelationship] = React.useState("");

  // Step 3 — Property Information
  const [selectedBuildingId, setSelectedBuildingId] = React.useState("");
  const [selectedUnitId, setSelectedUnitId] = React.useState(
    context.units[0]?.unitId ?? "",
  );
  const [manualPropertyMode, setManualPropertyMode] = React.useState(
    buildings.length === 0,
  );
  const [buildingNo, setBuildingNo] = React.useState(
    context.buildingNo !== "—" ? context.buildingNo : "",
  );
  const [unitNo, setUnitNo] = React.useState(
    context.unitNo !== "—" ? context.unitNo : "",
  );
  const [registeredHomeownerName, setRegisteredHomeownerName] =
    React.useState("");
  const [dateAccomplished, setDateAccomplished] = React.useState(todayIso);

  const [draftRestored, setDraftRestored] = React.useState(false);
  const [draftReady, setDraftReady] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const unitsForSelectedBuilding = units.filter(
    (u) => u.building_id === selectedBuildingId && u.status === "active",
  );

  // Restore saved draft after mount so accidental reloads never lose typed input
  React.useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      try {
        const raw = window.sessionStorage.getItem(draftKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<
          string,
          string | number | boolean
        >;
        if (
          parsed.step === 1 ||
          parsed.step === 2 ||
          parsed.step === 3 ||
          parsed.step === 4
        ) {
          setStep(parsed.step);
        }
        if (typeof parsed.relationshipToOwner === "string")
          setRelationshipToOwner(parsed.relationshipToOwner);
        if (typeof parsed.firstName === "string") setFirstName(parsed.firstName);
        if (typeof parsed.middleName === "string")
          setMiddleName(parsed.middleName);
        if (typeof parsed.lastName === "string") setLastName(parsed.lastName);
        if (typeof parsed.suffix === "string") setSuffix(parsed.suffix);
        if (typeof parsed.dateOfBirth === "string")
          setDateOfBirth(parsed.dateOfBirth);
        if (typeof parsed.gender === "string") setGender(parsed.gender);
        if (typeof parsed.civilStatus === "string")
          setCivilStatus(parsed.civilStatus);
        if (typeof parsed.mobileNumber === "string")
          setMobileNumber(parsed.mobileNumber);
        if (typeof parsed.companyName === "string")
          setCompanyName(parsed.companyName);
        if (typeof parsed.position === "string") setPosition(parsed.position);
        if (typeof parsed.workAddress === "string")
          setWorkAddress(parsed.workAddress);
        if (typeof parsed.emergencyFirstName === "string")
          setEmergencyFirstName(parsed.emergencyFirstName);
        if (typeof parsed.emergencyMiddleName === "string")
          setEmergencyMiddleName(parsed.emergencyMiddleName);
        if (typeof parsed.emergencyLastName === "string")
          setEmergencyLastName(parsed.emergencyLastName);
        if (typeof parsed.emergencySuffix === "string")
          setEmergencySuffix(parsed.emergencySuffix);
        if (typeof parsed.emergencyContactNumber === "string")
          setEmergencyContactNumber(parsed.emergencyContactNumber);
        if (typeof parsed.emergencyRelationship === "string")
          setEmergencyRelationship(parsed.emergencyRelationship);
        if (typeof parsed.selectedBuildingId === "string")
          setSelectedBuildingId(parsed.selectedBuildingId);
        if (typeof parsed.selectedUnitId === "string")
          setSelectedUnitId(parsed.selectedUnitId);
        if (typeof parsed.manualPropertyMode === "boolean")
          setManualPropertyMode(parsed.manualPropertyMode);
        if (typeof parsed.buildingNo === "string")
          setBuildingNo(parsed.buildingNo);
        if (typeof parsed.unitNo === "string") setUnitNo(parsed.unitNo);
        if (typeof parsed.registeredHomeownerName === "string")
          setRegisteredHomeownerName(parsed.registeredHomeownerName);
        if (typeof parsed.dateAccomplished === "string" && parsed.dateAccomplished)
          setDateAccomplished(parsed.dateAccomplished);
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
          emergencyMiddleName,
          emergencyLastName,
          emergencySuffix,
          emergencyContactNumber,
          emergencyRelationship,
          selectedBuildingId,
          selectedUnitId,
          manualPropertyMode,
          buildingNo,
          unitNo,
          registeredHomeownerName,
          dateAccomplished,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    draftReady,
    draftKey,
    step,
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
    emergencyMiddleName,
    emergencyLastName,
    emergencySuffix,
    emergencyContactNumber,
    emergencyRelationship,
    selectedBuildingId,
    selectedUnitId,
    manualPropertyMode,
    buildingNo,
    unitNo,
    registeredHomeownerName,
    dateAccomplished,
  ]);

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
    if (!registeredHomeownerName.trim() && relationshipToOwner === "Owner") {
      setRegisteredHomeownerName(
        [firstName, middleName, lastName, suffix]
          .map((s) => s.trim())
          .filter(Boolean)
          .join(" "),
      );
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

  function handleNextFromStep3(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !buildingNo.trim() ||
      !unitNo.trim() ||
      !registeredHomeownerName.trim() ||
      !dateAccomplished.trim()
    ) {
      setFeedback({
        type: "error",
        text: "Complete all required property information fields.",
      });
      return;
    }
    setStep(4);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleConfirmSubmit() {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/homeowner/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
          emergencyMiddleName,
          emergencyLastName,
          emergencySuffix,
          emergencyContactNumber,
          emergencyRelationship,
          unitId: manualPropertyMode ? "" : selectedUnitId,
          buildingNo,
          unitNo,
          registeredHomeownerName,
          dateAccomplished,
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

  const emergencyFullNameDisplay = [
    emergencyFirstName,
    emergencyMiddleName,
    emergencyLastName,
    emergencySuffix,
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

  const progressPercent = step * 25;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {redirecting ? (
        <PagePreloader label="Opening your dashboard..." fullScreen />
      ) : null}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#15803D]">
              Resident Information Setup · Step {step} of 4
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
              {WIZARD_STEPS[step - 1].title}
            </h1>
          </div>
          <span className="text-xs font-bold text-[#15803D]">
            {progressPercent}% Complete
          </span>
        </div>
        <Progress value={progressPercent} />
      </div>

      {/* 4-Step Wizard Stepper */}
      <nav aria-label="Setup steps">
        <ol className="grid grid-cols-4 gap-2 rounded-xl border border-[#D1D5DB] bg-white p-2">
          {WIZARD_STEPS.map((s) => {
            const isCompleted = step > s.id;
            const isActive = step === s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={s.id > step}
                  onClick={() => s.id < step && setStep(s.id)}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-xs font-bold transition-colors ${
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
                  <span className="hidden truncate md:inline">{s.title}</span>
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
                Enter your resident information. Your verified email address is
                linked automatically.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="s-rel" required>
                  Relationship to the Owner
                </Label>
                <Input
                  id="s-rel"
                  placeholder="Owner, Spouse, Child, Tenant"
                  value={relationshipToOwner}
                  onChange={(e) => setRelationshipToOwner(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-email">Email Address (Verified)</Label>
                <Input
                  id="s-email"
                  type="email"
                  value={verifiedEmail}
                  readOnly
                  className="bg-[#F5F8F6] font-semibold text-[#4B5563]"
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
                <Label htmlFor="s-suf">Suffix</Label>
                <Input
                  id="s-suf"
                  placeholder="Jr., III"
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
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
                Enter the person to contact in an emergency.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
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
                <Label htmlFor="s-em-mid">Middle Name</Label>
                <Input
                  id="s-em-mid"
                  value={emergencyMiddleName}
                  onChange={(e) => setEmergencyMiddleName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-em-suf">Suffix</Label>
                <Input
                  id="s-em-suf"
                  placeholder="Jr., III"
                  value={emergencySuffix}
                  onChange={(e) => setEmergencySuffix(e.target.value)}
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
              <span>Next: Property Information</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      ) : null}

      {/* STEP 3: PROPERTY INFORMATION */}
      {step === 3 ? (
        <form onSubmit={handleNextFromStep3} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Property Information</CardTitle>
              <CardDescription>
                Select your Building No. and Unit No., or enter them manually if
                not listed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {buildings.length > 0 ? (
                <div className="flex items-center justify-between rounded-lg bg-[#F5F8F6] px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-[#374151]">
                    {manualPropertyMode
                      ? "Manual property entry enabled."
                      : "Select from registered buildings and units."}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setManualPropertyMode((prev) => !prev);
                      setSelectedUnitId("");
                    }}
                    className="font-bold text-[#15803D] hover:underline"
                  >
                    {manualPropertyMode
                      ? "Use Registered List"
                      : "My building/unit is not listed"}
                  </button>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                {!manualPropertyMode && buildings.length > 0 ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="s-bldg-select" required>
                        Building No.
                      </Label>
                      <select
                        id="s-bldg-select"
                        value={selectedBuildingId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setSelectedBuildingId(nextId);
                          setSelectedUnitId("");
                          setUnitNo("");
                          const b = buildings.find((item) => item.id === nextId);
                          setBuildingNo(b?.building_no ?? "");
                        }}
                        required
                        className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827]"
                      >
                        <option value="">Select building...</option>
                        {buildings.map((b) => (
                          <option key={b.id} value={b.id}>
                            Building {b.building_no}
                            {b.building_name ? ` — ${b.building_name}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="s-unit-select" required>
                        Unit No.
                      </Label>
                      <select
                        id="s-unit-select"
                        value={selectedUnitId}
                        disabled={!selectedBuildingId}
                        onChange={(e) => {
                          const nextUnitId = e.target.value;
                          setSelectedUnitId(nextUnitId);
                          const u = unitsForSelectedBuilding.find(
                            (item) => item.id === nextUnitId,
                          );
                          setUnitNo(u?.unit_no ?? "");
                        }}
                        required
                        className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827] disabled:bg-[#F5F8F6] disabled:opacity-60"
                      >
                        <option value="">
                          {selectedBuildingId
                            ? unitsForSelectedBuilding.length > 0
                              ? "Select unit..."
                              : "No units found — switch to manual entry"
                            : "Select building first"}
                        </option>
                        {unitsForSelectedBuilding.map((u) => (
                          <option key={u.id} value={u.id}>
                            Unit {u.unit_no}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="s-bldg-manual" required>
                        Building No.
                      </Label>
                      <Input
                        id="s-bldg-manual"
                        placeholder="e.g., 1"
                        value={buildingNo}
                        onChange={(e) => setBuildingNo(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="s-unit-manual" required>
                        Unit No.
                      </Label>
                      <Input
                        id="s-unit-manual"
                        placeholder="e.g., 203"
                        value={unitNo}
                        onChange={(e) => setUnitNo(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="s-owner-name" required>
                    Registered Homeowner&apos;s Full Name
                  </Label>
                  <Input
                    id="s-owner-name"
                    placeholder="Full name of property owner"
                    value={registeredHomeownerName}
                    onChange={(e) => setRegisteredHomeownerName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="s-date-acc" required>
                    Date Accomplished
                  </Label>
                  <Input
                    id="s-date-acc"
                    type="date"
                    value={dateAccomplished}
                    onChange={(e) => setDateAccomplished(e.target.value)}
                    required
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setStep(2)}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </Button>
            <Button type="submit" size="lg">
              <span>Next: Review Information</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      ) : null}

      {/* STEP 4: REVIEW & CONFIRM */}
      {step === 4 ? (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>Review your personal details.</CardDescription>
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
                  Verified Email
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {verifiedEmail}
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
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Emergency Contact</CardTitle>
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

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Property Information</CardTitle>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setStep(3)}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </Button>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Building &amp; Unit
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  Building {buildingNo} · Unit {unitNo}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Registered Homeowner
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {registeredHomeownerName}
                </p>
              </div>
              <div className="rounded-lg bg-[#F5F8F6] p-3">
                <p className="text-xs font-semibold text-[#64748B]">
                  Date Accomplished
                </p>
                <p className="mt-0.5 font-bold text-[#111827]">
                  {dateAccomplished}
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
              onClick={() => setStep(3)}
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
                  ? "Completing Setup..."
                  : "Complete Setup"}
              </span>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
