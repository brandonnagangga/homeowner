"use client";

import * as React from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  LogIn,
  LogOut,
  MapPin,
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

interface GuestPassDetails {
  visitCode: string;
  guestName: string;
  hostResidentName: string;
  buildingNo: string;
  unitNo: string;
  purposeOfVisit: string;
  validUntil: string;
  passStatus: string;
  entryStatus: "checked_in" | "checked_out";
  referenceLocationName: string;
  lastDistanceLabel: string;
}

export function GuestPassCheckInClient({ token }: { token: string }) {
  const [pass, setPass] = React.useState<GuestPassDetails | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const fetchPassDetails = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/pass/${encodeURIComponent(token)}`);
      const json = (await res.json()) as {
        data?: GuestPassDetails;
        error?: string;
      };
      if (!res.ok || !json.data) {
        setError(json.error ?? "This QR pass is invalid.");
        setPass(null);
        return;
      }
      setPass(json.data);
    } catch {
      setError("Unable to load guest pass.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    let cancelled = false;
    fetch(`/api/pass/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          data?: GuestPassDetails;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !json.data) {
          setError(json.error ?? "This QR pass is invalid.");
          setPass(null);
        } else {
          setPass(json.data);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load guest pass.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function requestLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) return null;
    return new Promise<{
      latitude: number;
      longitude: number;
      accuracyMeters: number;
      timestampMs: number;
    } | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
            timestampMs: pos.timestamp || Date.now(),
          }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 6000 },
      );
    });
  }

  async function handleAction(action: "check_in" | "check_out") {
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const coordinates = await requestLocation();
      const res = await fetch(`/api/pass/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, coordinates }),
      });
      const json = (await res.json()) as {
        data?: { message: string; formattedDistance: string };
        error?: string;
      };
      if (!res.ok || !json.data) {
        setError(json.error ?? "Unable to process request.");
        return;
      }
      setSuccess(
        `${json.data.message} Recorded distance: ${json.data.formattedDistance}.`,
      );
      await fetchPassDetails();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F8F6] px-4 py-8">
      <div className="mb-5 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#15803D] text-white">
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <p className="text-base font-semibold text-[#1F2937]">
            Resident Portal
          </p>
          <p className="text-xs text-[#64748B]">Temporary Guest QR Pass</p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Guest Check-In / Check-Out</CardTitle>
            {pass ? (
              <Badge
                variant={
                  pass.entryStatus === "checked_in" ? "success" : "neutral"
                }
              >
                {pass.entryStatus === "checked_in"
                  ? "Checked in"
                  : "Checked out"}
              </Badge>
            ) : null}
          </div>
          <CardDescription>
            No guest account required. Location is requested only during
            check-in or check-out for monitoring.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <p className="text-center text-sm text-[#64748B]">
              Validating guest pass...
            </p>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEE2E2]/60 p-3 text-sm text-[#DC2626]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {success ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7] p-3 text-sm text-[#15803D]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          ) : null}

          {pass ? (
            <>
              <div className="space-y-1.5 rounded-lg border border-[#E5E7EB] bg-[#F5F8F6] p-4 text-sm">
                <p className="text-base font-semibold text-[#1F2937]">
                  {pass.guestName}
                </p>
                <p className="text-xs text-[#64748B]">
                  Visiting Resident:{" "}
                  <span className="font-medium text-[#1F2937]">
                    {pass.hostResidentName}
                  </span>
                </p>
                <p className="font-medium text-[#15803D]">
                  Building {pass.buildingNo} · Unit {pass.unitNo}
                </p>
                <p className="text-xs text-[#64748B]">
                  Purpose: {pass.purposeOfVisit}
                </p>
                <p className="flex items-center gap-1 text-xs text-[#64748B]">
                  <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
                  <span>
                    {pass.referenceLocationName} · {pass.lastDistanceLabel}
                  </span>
                </p>
              </div>

              <p className="text-xs text-[#64748B]">
                Your distance does not restrict check-in or check-out. If
                location access is denied, the transaction will continue with
                location recorded as unavailable.
              </p>

              {pass.entryStatus === "checked_out" ? (
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={submitting || pass.passStatus === "used"}
                  onClick={() => handleAction("check_in")}
                >
                  <LogIn className="h-5 w-5" />
                  <span>{submitting ? "Checking In..." : "Check In"}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={submitting}
                  onClick={() => handleAction("check_out")}
                >
                  <LogOut className="h-5 w-5" />
                  <span>{submitting ? "Checking Out..." : "Check Out"}</span>
                </Button>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
