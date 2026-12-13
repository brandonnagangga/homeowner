"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Crosshair,
  MapPin,
  Plus,
  Power,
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
import type { LocationRecord } from "@/services/location.service";

const LeafletMapPicker = dynamic(
  () =>
    import("./leaflet-map-picker").then((mod) => mod.LeafletMapPicker),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-72 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F8F6] text-sm text-[#64748B]">
        Loading OpenStreetMap...
      </div>
    ),
  },
);

export function LocationsManager({
  initialLocations,
}: {
  initialLocations: LocationRecord[];
}) {
  const router = useRouter();
  const [locations, setLocations] = React.useState(initialLocations);
  const initialActive =
    initialLocations.find((l) => l.status === "active") ??
    initialLocations[0] ??
    null;

  const [editingId, setEditingId] = React.useState<string | null>(
    initialActive?.id ?? null,
  );
  const [showForm, setShowForm] = React.useState(true);
  const [name, setName] = React.useState(initialActive?.name ?? "");
  const [description, setDescription] = React.useState(
    initialActive?.description ?? "",
  );
  const [latitude, setLatitude] = React.useState(
    initialActive?.latitude ?? 14.5995,
  );
  const [longitude, setLongitude] = React.useState(
    initialActive?.longitude ?? 120.9842,
  );
  const [allowedRadiusMeters, setAllowedRadiusMeters] = React.useState(
    String(initialActive?.allowed_radius_meters ?? 50),
  );
  const [allowedTransactionType, setAllowedTransactionType] = React.useState<
    "check_in" | "check_out" | "both"
  >(initialActive?.allowed_transaction_type ?? "both");
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const activeLocation =
    locations.find((l) => l.status === "active") ?? locations[0] ?? null;

  function loadLocationIntoForm(loc: LocationRecord) {
    setEditingId(loc.id);
    setName(loc.name);
    setDescription(loc.description ?? "");
    setLatitude(loc.latitude);
    setLongitude(loc.longitude);
    setAllowedRadiusMeters(String(loc.allowed_radius_meters));
    setAllowedTransactionType(loc.allowed_transaction_type);
    setShowForm(true);
  }

  function startNewLocation() {
    setEditingId(null);
    setName("");
    setDescription("");
    setLatitude(activeLocation?.latitude ?? 14.5995);
    setLongitude(activeLocation?.longitude ?? 120.9842);
    setAllowedRadiusMeters("50");
    setAllowedTransactionType("both");
    setShowForm(true);
  }

  async function refreshLocations() {
    const res = await fetch("/api/locations");
    if (res.ok) {
      const json = (await res.json()) as { data: LocationRecord[] };
      setLocations(json.data);
    }
    router.refresh();
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setFeedback({
        type: "error",
        text: "Browser location services are not available on this device.",
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(Number(position.coords.latitude.toFixed(6)));
        setLongitude(Number(position.coords.longitude.toFixed(6)));
        setFeedback({
          type: "success",
          text: `Current location loaded (accuracy ±${Math.round(position.coords.accuracy)} m).`,
        });
      },
      () => {
        setFeedback({
          type: "error",
          text: "Permit location access to use your current coordinates.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const endpoint = editingId
        ? `/api/locations/${editingId}`
        : "/api/locations";
      const method = editingId ? "PATCH" : "POST";
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          latitude,
          longitude,
          allowedRadiusMeters: Number(allowedRadiusMeters),
          allowedTransactionType,
        }),
      });
      const payload = (await response.json()) as {
        data?: LocationRecord;
        error?: string;
      };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to save location.",
        });
        return;
      }

      if (payload.data) {
        setEditingId(payload.data.id);
      }
      setFeedback({
        type: "success",
        text: editingId
          ? `Location "${name}" updated successfully.`
          : `Location "${name}" saved successfully.`,
      });
      await refreshLocations();
    } catch {
      setFeedback({ type: "error", text: "Network error. Try again." });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(loc: LocationRecord) {
    const nextStatus = loc.status === "active" ? "inactive" : "active";
    const res = await fetch(`/api/locations/${loc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setFeedback({
        type: "success",
        text: `${loc.name} is now ${nextStatus}.`,
      });
      await refreshLocations();
    }
  }

  return (
    <div className="space-y-6">
      {/* Prominent Current Location Setup Banner */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7]/60 px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#15803D]">
              Current Location Setup
            </p>
            <p className="text-base font-bold text-[#111827]">
              {activeLocation ? activeLocation.name : "Not configured yet"}
            </p>
            {activeLocation ? (
              <p className="text-xs font-semibold text-[#374151]">
                Radius: {activeLocation.allowed_radius_meters} m · Coordinates:{" "}
                <span className="font-mono">
                  {activeLocation.latitude.toFixed(5)},{" "}
                  {activeLocation.longitude.toFixed(5)}
                </span>
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={startNewLocation}>
            <Plus className="h-4 w-4" />
            <span>Add New Location</span>
          </Button>
        </div>
      </div>

      <ToastBanner toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Add Location Form with Interactive OpenStreetMap */}
      {showForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Configure Reference Location</CardTitle>
            <CardDescription>
              Tap or click anywhere on the map to set the entrance coordinates,
              or enter coordinates manually. Adjust the reference radius below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <LeafletMapPicker
              latitude={latitude}
              longitude={longitude}
              radiusMeters={Math.max(5, Number(allowedRadiusMeters) || 50)}
              onSelectLocation={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
            />

            <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="loc-name" required>
                  Location Name
                </Label>
                <Input
                  id="loc-name"
                  placeholder="e.g., Main Entrance"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="loc-desc">Description</Label>
                <Input
                  id="loc-desc"
                  placeholder="Optional description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="loc-type" required>
                  Allowed Transaction Type
                </Label>
                <select
                  id="loc-type"
                  value={allowedTransactionType}
                  onChange={(e) =>
                    setAllowedTransactionType(
                      e.target.value as "check_in" | "check_out" | "both",
                    )
                  }
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                >
                  <option value="both">Both (Check In & Check Out)</option>
                  <option value="check_in">Check In Only</option>
                  <option value="check_out">Check Out Only</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="loc-lat" required>
                  Latitude
                </Label>
                <Input
                  id="loc-lat"
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(Number(e.target.value))}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="loc-lng" required>
                  Longitude
                </Label>
                <Input
                  id="loc-lng"
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(Number(e.target.value))}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="loc-radius" required>
                    Reference Radius (Meters)
                  </Label>
                  <span className="text-xs font-medium text-[#15803D]">
                    {Number(allowedRadiusMeters) || 50} m
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={10}
                    max={1000}
                    step={10}
                    value={Math.min(1000, Math.max(10, Number(allowedRadiusMeters) || 50))}
                    onChange={(e) => setAllowedRadiusMeters(e.target.value)}
                    aria-label="Adjust reference radius slider"
                    className="h-2 flex-1 accent-[#15803D]"
                  />
                  <Input
                    id="loc-radius"
                    type="number"
                    min={5}
                    max={5000}
                    value={allowedRadiusMeters}
                    onChange={(e) => setAllowedRadiusMeters(e.target.value)}
                    className="w-24"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Location"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleUseCurrentLocation}
                >
                  <Crosshair className="h-4 w-4" />
                  <span>Use Current Location</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Locations Table */}
      {locations.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No authorized locations configured"
          description="Add your Main Entrance, Exit Gate, or Building Entrance above to enable location verification."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Location ID</TableHead>
                <TableHead>Location Name</TableHead>
                <TableHead>Coordinates</TableHead>
                <TableHead>Allowed Radius</TableHead>
                <TableHead>Transaction Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {locations.map((loc) => (
                <TableRow key={loc.id}>
                  <TableCell className="font-mono text-xs text-[#64748B]">
                    {loc.location_code}
                  </TableCell>
                  <TableCell className="font-medium">
                    <div>{loc.name}</div>
                    {loc.description ? (
                      <div className="text-xs text-[#64748B]">
                        {loc.description}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-[#64748B]">
                    {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                  </TableCell>
                  <TableCell>{loc.allowed_radius_meters} m</TableCell>
                  <TableCell className="capitalize">
                    {loc.allowed_transaction_type.replace("_", " ")}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={loc.status === "active" ? "success" : "neutral"}
                      className="capitalize"
                    >
                      {loc.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => loadLocationIntoForm(loc)}
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
                        <span>View / Edit</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleToggleStatus(loc)}
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>
                          {loc.status === "active" ? "Deactivate" : "Activate"}
                        </span>
                      </Button>
                    </div>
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
