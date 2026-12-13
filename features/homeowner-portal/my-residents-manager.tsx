"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Car, PawPrint, Plus, Trash2, Users, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { HomeownerPortalContext } from "@/services/homeowner-portal.service";

const VEHICLE_TYPES = [
  "Car",
  "Motorcycle",
  "SUV / Van",
  "Bicycle / E-Bike",
  "Other",
] as const;

const PET_TYPES = ["Dog", "Cat", "Bird", "Other"] as const;

export function MyResidentsManager({
  context,
}: {
  context: HomeownerPortalContext;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<
    "residents" | "vehicles" | "pets"
  >("residents");
  const [showResidentForm, setShowResidentForm] = React.useState(false);
  const [showVehicleForm, setShowVehicleForm] = React.useState(false);
  const [showPetForm, setShowPetForm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Household Resident state
  const [unitId, setUnitId] = React.useState(context.units[0]?.unitId ?? "");
  const [relationshipToOwner, setRelationshipToOwner] =
    React.useState("Spouse");
  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [emergencyLastName, setEmergencyLastName] = React.useState("");
  const [emergencyFirstName, setEmergencyFirstName] = React.useState("");
  const [emergencyContactNumber, setEmergencyContactNumber] =
    React.useState("");
  const [emergencyRelationship, setEmergencyRelationship] =
    React.useState("Spouse");

  // Vehicle state
  const [vehicleType, setVehicleType] =
    React.useState<(typeof VEHICLE_TYPES)[number]>("Car");
  const [otherVehicleType, setOtherVehicleType] = React.useState("");
  const [plateNumber, setPlateNumber] = React.useState("");
  const [makeModel, setMakeModel] = React.useState("");
  const [vehicleColor, setVehicleColor] = React.useState("");

  // Pet state
  const [petName, setPetName] = React.useState("");
  const [petType, setPetType] = React.useState<(typeof PET_TYPES)[number]>("Dog");
  const [otherPetType, setOtherPetType] = React.useState("");
  const [petBreed, setPetBreed] = React.useState("");
  const [petColor, setPetColor] = React.useState("");
  const [petNotes, setPetNotes] = React.useState("");

  async function handleResidentSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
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
      setShowResidentForm(false);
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

  async function handleVehicleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/homeowner/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: unitId || null,
          vehicleType,
          plateNumber,
          makeModel:
            vehicleType === "Other" && otherVehicleType.trim()
              ? makeModel.trim()
                ? `${otherVehicleType.trim()} — ${makeModel.trim()}`
                : otherVehicleType.trim()
              : makeModel,
          color: vehicleColor,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to add vehicle.",
        });
        return;
      }
      setShowVehicleForm(false);
      setOtherVehicleType("");
      setPlateNumber("");
      setMakeModel("");
      setVehicleColor("");
      setFeedback({ type: "success", text: "Vehicle registered." });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveVehicle(id: string) {
    const res = await fetch("/api/homeowner/vehicles", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setFeedback({ type: "success", text: "Vehicle removed." });
      router.refresh();
    }
  }

  async function handlePetSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/homeowner/pets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: unitId || null,
          petName,
          petType,
          breed:
            petType === "Other" && otherPetType.trim()
              ? petBreed.trim()
                ? `${otherPetType.trim()} — ${petBreed.trim()}`
                : otherPetType.trim()
              : petBreed,
          color: petColor,
          notes: petNotes,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to add pet.",
        });
        return;
      }
      setShowPetForm(false);
      setOtherPetType("");
      setPetName("");
      setPetBreed("");
      setPetColor("");
      setPetNotes("");
      setFeedback({ type: "success", text: "Pet registered." });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleRemovePet(id: string) {
    const res = await fetch("/api/homeowner/pets", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setFeedback({ type: "success", text: "Pet removed." });
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <PageHeaderHelp
        eyebrow={`Building ${context.buildingNo} · Unit ${context.unitNo}`}
        title="My Household"
        helpText="Manage your household residents, registered vehicles, and pets for your assigned unit."
        actions={
          activeTab === "residents" ? (
            <Button
              type="button"
              onClick={() => setShowResidentForm((prev) => !prev)}
              disabled={context.units.length === 0}
            >
              <Plus className="h-4 w-4" />
              <span>Add Resident</span>
            </Button>
          ) : activeTab === "vehicles" ? (
            <Button
              type="button"
              onClick={() => setShowVehicleForm((prev) => !prev)}
            >
              <Plus className="h-4 w-4" />
              <span>Add Vehicle</span>
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => setShowPetForm((prev) => !prev)}
            >
              <Plus className="h-4 w-4" />
              <span>Add Pet</span>
            </Button>
          )
        }
      />

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* 3 Household Tabs: Residents, Vehicles, Pets */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#D1D5DB] bg-white p-1.5 sm:inline-flex">
        <button
          type="button"
          onClick={() => setActiveTab("residents")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
            activeTab === "residents"
              ? "bg-[#15803D] text-white"
              : "text-[#1F2937] hover:bg-[#F5F8F6]"
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span>Residents ({context.residents.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("vehicles")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
            activeTab === "vehicles"
              ? "bg-[#15803D] text-white"
              : "text-[#1F2937] hover:bg-[#F5F8F6]"
          }`}
        >
          <Car className="h-4 w-4 shrink-0" />
          <span>Vehicles ({context.vehicles.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("pets")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
            activeTab === "pets"
              ? "bg-[#15803D] text-white"
              : "text-[#1F2937] hover:bg-[#F5F8F6]"
          }`}
        >
          <PawPrint className="h-4 w-4 shrink-0" />
          <span>Pets ({context.pets.length})</span>
        </button>
      </div>

      {/* TAB 1: RESIDENTS */}
      {activeTab === "residents" ? (
        <div className="space-y-4">
          {showResidentForm ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Register Household Member</CardTitle>
                <button
                  type="button"
                  onClick={() => setShowResidentForm(false)}
                  aria-label="Close form"
                >
                  <X className="h-4 w-4 text-[#4B5563]" />
                </button>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleResidentSubmit}
                  className="grid gap-4 sm:grid-cols-3"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="hr-unit" required>
                      Assigned Unit
                    </Label>
                    <select
                      id="hr-unit"
                      value={unitId}
                      onChange={(e) => setUnitId(e.target.value)}
                      required
                      className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827]"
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
                    <Label htmlFor="hr-mobile">Mobile Number</Label>
                    <Input
                      id="hr-mobile"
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
                    <Label htmlFor="hr-email">Email</Label>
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
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={15}
                      placeholder="09XXXXXXXXX (numbers only)"
                      value={emergencyContactNumber}
                      onChange={(e) =>
                        setEmergencyContactNumber(
                          e.target.value.replace(/\D/g, ""),
                        )
                      }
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
                      {saving ? "Saving..." : "Save Resident"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setShowResidentForm(false)}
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
              title="No household residents yet"
              description="Add yourself or your household members under your unit."
            />
          ) : (
            <Card>
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {context.residents.map((r) => (
                  <div key={r.id} className="flex items-start justify-between gap-2 p-4">
                    <div>
                      <p className="text-sm font-bold text-[#111827]">
                        {r.fullName}
                      </p>
                      <p className="text-xs font-semibold text-[#4B5563]">
                        {r.relationship_to_owner} · Building {r.buildingNo} · Unit{" "}
                        {r.unitNo}
                      </p>
                      <p className="font-mono text-[11px] text-[#6B7280]">
                        {r.resident_code}
                      </p>
                    </div>
                    <Badge
                      variant={r.status === "active" ? "success" : "neutral"}
                      className="capitalize"
                    >
                      {r.status}
                    </Badge>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Relationship</TableHead>
                      <TableHead>Property</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {context.residents.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-semibold">
                          <div>{r.fullName}</div>
                          <div className="font-mono text-xs text-[#4B5563]">
                            {r.resident_code}
                          </div>
                        </TableCell>
                        <TableCell>{r.relationship_to_owner}</TableCell>
                        <TableCell className="whitespace-nowrap">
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
              </div>
            </Card>
          )}
        </div>
      ) : null}

      {/* TAB 2: VEHICLES */}
      {activeTab === "vehicles" ? (
        <div className="space-y-4">
          {showVehicleForm ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Add Vehicle</CardTitle>
                <button
                  type="button"
                  onClick={() => setShowVehicleForm(false)}
                  aria-label="Close vehicle form"
                >
                  <X className="h-4 w-4 text-[#4B5563]" />
                </button>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleVehicleSubmit}
                  className="grid gap-4 sm:grid-cols-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="v-type" required>
                      Vehicle Type
                    </Label>
                    <select
                      id="v-type"
                      value={vehicleType}
                      onChange={(e) =>
                        setVehicleType(
                          e.target.value as (typeof VEHICLE_TYPES)[number],
                        )
                      }
                      className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827]"
                    >
                      {VEHICLE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  {vehicleType === "Other" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="v-other-type" required>
                        Specify Vehicle Type
                      </Label>
                      <Input
                        id="v-other-type"
                        placeholder="e.g., E-Bike, Golf Cart"
                        value={otherVehicleType}
                        onChange={(e) => setOtherVehicleType(e.target.value)}
                        required
                      />
                    </div>
                  ) : null}
                  <div className="space-y-1.5">
                    <Label htmlFor="v-plate" required>
                      Plate Number
                    </Label>
                    <Input
                      id="v-plate"
                      placeholder="ABC 1234"
                      value={plateNumber}
                      onChange={(e) =>
                        setPlateNumber(e.target.value.toUpperCase())
                      }
                      className="font-mono uppercase"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="v-model">Make & Model</Label>
                    <Input
                      id="v-model"
                      placeholder="e.g., Toyota Vios"
                      value={makeModel}
                      onChange={(e) => setMakeModel(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="v-color">Color</Label>
                    <Input
                      id="v-color"
                      placeholder="e.g., Silver"
                      value={vehicleColor}
                      onChange={(e) => setVehicleColor(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2 sm:col-span-4">
                    <Button type="submit" disabled={saving}>
                      {saving ? "Saving..." : "Save Vehicle"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setShowVehicleForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {context.vehicles.length === 0 ? (
            <EmptyState
              icon={Car}
              title="No vehicles registered"
              description="Add your household cars, motorcycles, or bikes for easy reference."
            />
          ) : (
            <Card>
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {context.vehicles.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-2 p-4">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#15803D]">
                        {v.plate_number}
                      </p>
                      <p className="text-xs font-semibold text-[#111827]">
                        {v.vehicle_type}
                        {v.make_model ? ` · ${v.make_model}` : ""}
                      </p>
                      {v.color ? (
                        <p className="text-xs text-[#4B5563]">Color: {v.color}</p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => handleRemoveVehicle(v.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                      <span>Remove</span>
                    </Button>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plate Number</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Make & Model</TableHead>
                      <TableHead>Color</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {context.vehicles.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell className="whitespace-nowrap font-mono font-bold text-[#15803D]">
                          {v.plate_number}
                        </TableCell>
                        <TableCell>{v.vehicle_type}</TableCell>
                        <TableCell>{v.make_model ?? "—"}</TableCell>
                        <TableCell>{v.color ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => handleRemoveVehicle(v.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                            <span>Remove</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </div>
      ) : null}

      {/* TAB 3: PETS */}
      {activeTab === "pets" ? (
        <div className="space-y-4">
          {showPetForm ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Add Pet</CardTitle>
                <button
                  type="button"
                  onClick={() => setShowPetForm(false)}
                  aria-label="Close pet form"
                >
                  <X className="h-4 w-4 text-[#4B5563]" />
                </button>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handlePetSubmit}
                  className="grid gap-4 sm:grid-cols-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="p-name" required>
                      Pet Name
                    </Label>
                    <Input
                      id="p-name"
                      placeholder="e.g., Bantay"
                      value={petName}
                      onChange={(e) => setPetName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-type" required>
                      Pet Type
                    </Label>
                    <select
                      id="p-type"
                      value={petType}
                      onChange={(e) =>
                        setPetType(e.target.value as (typeof PET_TYPES)[number])
                      }
                      className="flex h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#111827]"
                    >
                      {PET_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  {petType === "Other" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="p-other-type" required>
                        Specify Pet Type
                      </Label>
                      <Input
                        id="p-other-type"
                        placeholder="e.g., Rabbit, Hamster"
                        value={otherPetType}
                        onChange={(e) => setOtherPetType(e.target.value)}
                        required
                      />
                    </div>
                  ) : null}
                  <div className="space-y-1.5">
                    <Label htmlFor="p-breed">Breed</Label>
                    <Input
                      id="p-breed"
                      placeholder="e.g., Shih Tzu"
                      value={petBreed}
                      onChange={(e) => setPetBreed(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-color">Color</Label>
                    <Input
                      id="p-color"
                      placeholder="e.g., Brown & White"
                      value={petColor}
                      onChange={(e) => setPetColor(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-4">
                    <Label htmlFor="p-notes">Notes (Optional)</Label>
                    <Input
                      id="p-notes"
                      placeholder="Optional description or vaccination note"
                      value={petNotes}
                      onChange={(e) => setPetNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2 sm:col-span-4">
                    <Button type="submit" disabled={saving}>
                      {saving ? "Saving..." : "Save Pet"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setShowPetForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {context.pets.length === 0 ? (
            <EmptyState
              icon={PawPrint}
              title="No pets registered"
              description="Add your household pets for community safety and records."
            />
          ) : (
            <Card>
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {context.pets.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 p-4">
                    <div>
                      <p className="text-sm font-bold text-[#111827]">
                        {p.pet_name}
                      </p>
                      <p className="text-xs font-semibold text-[#4B5563]">
                        {p.pet_type}
                        {p.breed ? ` · ${p.breed}` : ""}
                        {p.color ? ` · ${p.color}` : ""}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => handleRemovePet(p.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                      <span>Remove</span>
                    </Button>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pet Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Breed</TableHead>
                      <TableHead>Color</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {context.pets.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-semibold">
                          {p.pet_name}
                        </TableCell>
                        <TableCell>{p.pet_type}</TableCell>
                        <TableCell>{p.breed ?? "—"}</TableCell>
                        <TableCell>{p.color ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => handleRemovePet(p.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                            <span>Remove</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </div>
      ) : null}
    </div>
  );
}
