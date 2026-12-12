"use client";

import * as React from "react";
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardEdit,
  LogIn,
  LogOut,
  QrCode,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CheckInOutResult } from "@/services/checkin.service";
import type { GuestVisitListItem } from "@/services/guest.service";
import type { LocationRecord } from "@/services/location.service";
import type { ResidentListItem } from "@/services/resident.service";

export interface QrScannerConsoleProps {
  locations: LocationRecord[];
  residents: ResidentListItem[];
  guestVisits: GuestVisitListItem[];
}

export function QrScannerConsole({
  locations,
  residents,
  guestVisits,
}: QrScannerConsoleProps) {
  const activeLocations = React.useMemo(
    () => locations.filter((l) => l.status === "active"),
    [locations],
  );
  const [locationId, setLocationId] = React.useState(
    activeLocations[0]?.id ?? "",
  );
  const [action, setAction] = React.useState<"check_in" | "check_out">(
    "check_in",
  );
  const [qrToken, setQrToken] = React.useState("");
  const [cameraActive, setCameraActive] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [processing, setProcessing] = React.useState(false);
  const [result, setResult] = React.useState<CheckInOutResult | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Manual entry state
  const [manualType, setManualType] = React.useState<"resident" | "guest">(
    "resident",
  );
  const [manualResidentId, setManualResidentId] = React.useState("");
  const [manualGuestVisitId, setManualGuestVisitId] = React.useState("");
  const [manualReason, setManualReason] = React.useState("Lost QR Pass");

  const scannerRef = React.useRef<{
    stop: () => Promise<void>;
    clear: () => void;
  } | null>(null);

  // Clean up camera when leaving page
  React.useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  async function submitQrScan(tokenToSubmit: string) {
    if (!locationId) {
      setErrorMessage("Select an authorized location first.");
      return;
    }
    if (!tokenToSubmit.trim()) {
      setErrorMessage("Scan or enter a QR pass token.");
      return;
    }
    setProcessing(true);
    setErrorMessage(null);
    setResult(null);

    try {
      const res = await fetch("/api/check-in-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          locationId,
          mode: "staff_scanner_qr",
          qrToken: tokenToSubmit.trim(),
        }),
      });
      const payload = (await res.json()) as {
        data?: CheckInOutResult;
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setErrorMessage(payload.error ?? "Unable to process QR scan.");
        return;
      }
      setResult(payload.data);
      setQrToken("");
    } catch {
      setErrorMessage("Network error. Try again.");
    } finally {
      setProcessing(false);
    }
  }

  async function handleStartCamera() {
    setCameraError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("qr-camera-region");
      scannerRef.current = scanner;
      setCameraActive(true);

      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          setQrToken(decodedText);
          void submitQrScan(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        },
      );
    } catch {
      setCameraActive(false);
      setCameraError(
        "Unable to access camera. Check browser camera permission or use a USB QR scanner / manual entry below.",
      );
    }
  }

  async function handleStopCamera() {
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      scannerRef.current.clear();
      scannerRef.current = null;
    }
    setCameraActive(false);
  }

  async function handleManualSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locationId) {
      setErrorMessage("Select an authorized location first.");
      return;
    }
    setProcessing(true);
    setErrorMessage(null);
    setResult(null);

    try {
      const res = await fetch("/api/check-in-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          locationId,
          mode: "staff_manual",
          manualResidentId:
            manualType === "resident" ? manualResidentId : undefined,
          manualGuestVisitId:
            manualType === "guest" ? manualGuestVisitId : undefined,
          manualReason,
        }),
      });
      const payload = (await res.json()) as {
        data?: CheckInOutResult;
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setErrorMessage(payload.error ?? "Unable to record manual transaction.");
        return;
      }
      setResult(payload.data);
    } catch {
      setErrorMessage("Network error. Try again.");
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
          QR Scanner
        </h2>
        <p className="text-sm text-[#64748B]">
          Select an authorized station location, choose Check In or Check Out,
          and scan a resident or guest QR pass.
        </p>
      </div>

      {/* Station Controls */}
      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="scanner-location" required>
              Current Location
            </Label>
            <select
              id="scanner-location"
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
            >
              {activeLocations.length === 0 ? (
                <option value="">
                  No active locations — configure one in Locations
                </option>
              ) : (
                activeLocations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.allowed_radius_meters} m)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label>Transaction Action</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={action === "check_in" ? "default" : "secondary"}
                onClick={() => setAction("check_in")}
              >
                <LogIn className="h-4 w-4" />
                <span>Check In</span>
              </Button>
              <Button
                type="button"
                variant={action === "check_out" ? "default" : "secondary"}
                onClick={() => setAction("check_out")}
              >
                <LogOut className="h-4 w-4" />
                <span>Check Out</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Transaction Result / Error */}
      {result ? (
        <Card className="border-2 border-[#15803D] bg-[#DCFCE7]/40">
          <CardContent className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 text-[#15803D]" />
              <div>
                <p className="text-base font-semibold text-[#15803D]">
                  {result.message}
                </p>
                <p className="text-sm font-medium text-[#1F2937]">
                  {result.personName} ({result.personType}) — Building{" "}
                  {result.buildingNo} · Unit {result.unitNo}
                </p>
                {result.hostResidentName ? (
                  <p className="text-xs text-[#64748B]">
                    Visiting Resident: {result.hostResidentName}
                  </p>
                ) : null}
                <p className="text-xs text-[#64748B]">
                  {result.locationName} ·{" "}
                  {new Date(result.recordedAt).toLocaleString()}
                </p>
              </div>
            </div>
            <Badge variant="success" className="capitalize">
              {result.action.replace("_", " ")}
            </Badge>
          </CardContent>
        </Card>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEE2E2]/60 px-4 py-3 text-sm text-[#DC2626]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Camera & USB Scanner */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#15803D]">
                <QrCode className="h-5 w-5" />
                <CardTitle>Camera / USB QR Scanner</CardTitle>
              </div>
              {cameraActive ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={handleStopCamera}
                >
                  <CameraOff className="h-4 w-4" />
                  <span>Stop Camera</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleStartCamera}
                >
                  <Camera className="h-4 w-4" />
                  <span>Start Camera</span>
                </Button>
              )}
            </div>
            <CardDescription>
              Use your device camera or scan directly into the token field using
              a USB QR scanner.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              id="qr-camera-region"
              className="min-h-[180px] overflow-hidden rounded-xl border border-dashed border-[#E5E7EB] bg-[#F5F8F6] flex items-center justify-center text-xs text-[#64748B]"
            >
              {!cameraActive ? "Camera preview is off." : null}
            </div>

            {cameraError ? (
              <p className="text-xs text-[#B45309]">{cameraError}</p>
            ) : null}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQrScan(qrToken);
              }}
              className="flex gap-2"
            >
              <Input
                value={qrToken}
                onChange={(e) => setQrToken(e.target.value)}
                placeholder="Scan or paste QR pass token (RES_... or GST_...)"
                aria-label="QR pass token"
              />
              <Button type="submit" disabled={processing || !locationId}>
                {processing ? "Processing..." : "Confirm"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Audited Manual Entry */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <ClipboardEdit className="h-5 w-5" />
              <CardTitle>Staff-Assisted Manual Entry</CardTitle>
            </div>
            <CardDescription>
              Use when a QR pass is lost, damaged, or camera/location
              verification fails. Every manual transaction is audited.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={manualType === "resident" ? "default" : "secondary"}
                  onClick={() => setManualType("resident")}
                >
                  Resident
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={manualType === "guest" ? "default" : "secondary"}
                  onClick={() => setManualType("guest")}
                >
                  Guest Visit
                </Button>
              </div>

              {manualType === "resident" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="manual-res" required>
                    Select Resident
                  </Label>
                  <select
                    id="manual-res"
                    value={manualResidentId}
                    onChange={(e) => setManualResidentId(e.target.value)}
                    required
                    className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                  >
                    <option value="">Choose registered resident</option>
                    {residents.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName} — Bldg {r.buildingNo}, Unit {r.unitNo}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="manual-guest" required>
                    Select Guest Visit
                  </Label>
                  <select
                    id="manual-guest"
                    value={manualGuestVisitId}
                    onChange={(e) => setManualGuestVisitId(e.target.value)}
                    required
                    className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                  >
                    <option value="">Choose registered guest visit</option>
                    {guestVisits.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.guestName} (Host: {v.hostResidentName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="manual-reason" required>
                  Manual Transaction Reason
                </Label>
                <select
                  id="manual-reason"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  required
                  className="flex h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                >
                  <option value="Lost QR Pass">Lost QR Pass</option>
                  <option value="Damaged QR Pass">Damaged QR Pass</option>
                  <option value="Camera Failure">Camera Failure</option>
                  <option value="Location Verification Failure">
                    Location Verification Failure
                  </option>
                  <option value="No Smartphone">No Smartphone</option>
                  <option value="Record Correction">Record Correction</option>
                </select>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={processing || !locationId}
              >
                {processing
                  ? "Recording..."
                  : action === "check_in"
                    ? "Record Manual Check-In"
                    : "Record Manual Check-Out"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
