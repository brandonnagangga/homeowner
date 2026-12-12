"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Home,
  KeyRound,
  UserPlus,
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

interface VerifiedInvite {
  invitationCode: string;
  homeownerFullName: string;
  buildingNo: string;
  unitNo: string;
}

function RegisterHomeownerContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") ?? "";
  const [invitationCode, setInvitationCode] = React.useState(initialCode);
  const [verifiedInvite, setVerifiedInvite] =
    React.useState<VerifiedInvite | null>(null);
  const [verifying, setVerifying] = React.useState(false);

  const [email, setEmail] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null,
  );

  async function handleVerifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setVerifying(true);

    try {
      const response = await fetch("/api/auth/verify-invitation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invitationCode }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: VerifiedInvite;
        error?: string;
      };
      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMessage(payload.error ?? "Invalid or expired invitation code.");
        return;
      }
      setVerifiedInvite(payload.data);
    } catch {
      setErrorMessage("Network error. Try again.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleCreateAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verifiedInvite) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);

    const parts = verifiedInvite.homeownerFullName.trim().split(/\s+/);
    const firstName = parts[0] ?? "Homeowner";
    const lastName = parts.slice(1).join(" ") || firstName;

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationCode: verifiedInvite.invitationCode,
          firstName,
          lastName,
          email,
          mobileNumber,
          requestedBuildingNo: verifiedInvite.buildingNo,
          requestedUnitNo: verifiedInvite.unitNo,
          password,
          confirmPassword,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(
          payload.error ?? "Unable to create homeowner account.",
        );
        return;
      }

      setSuccessMessage(
        payload.message ??
          "Account created. Verify your email address and wait for administrator activation.",
      );
      setPassword("");
      setConfirmPassword("");
    } catch {
      setErrorMessage("Network error. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F8F6] px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
            <Home className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">Create your account</CardTitle>
          <CardDescription>
            {verifiedInvite
              ? "Complete your email address and password to activate your account."
              : "Enter the invitation code provided by the administrator."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEE2E2]/60 p-3 text-sm text-[#DC2626]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {successMessage ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7] p-3 text-sm text-[#15803D]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          ) : null}

          {!verifiedInvite ? (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-code" required>
                  Invitation code
                </Label>
                <Input
                  id="invite-code"
                  placeholder="Enter invitation code (e.g., HOA-XXXX-XXXX)"
                  value={invitationCode}
                  onChange={(e) => setInvitationCode(e.target.value)}
                  required
                />
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={verifying || !invitationCode.trim()}
              >
                <KeyRound className="h-4 w-4" />
                <span>
                  {verifying ? "Verifying..." : "Verify Invitation Code"}
                </span>
              </Button>
            </form>
          ) : (
            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div className="rounded-lg border border-[#BBF7D0] bg-[#DCFCE7]/50 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#1F2937]">
                    {verifiedInvite.homeownerFullName}
                  </span>
                  <Badge variant="success">Verified Code</Badge>
                </div>
                <p className="mt-1 text-xs text-[#15803D]">
                  Building {verifiedInvite.buildingNo} · Unit{" "}
                  {verifiedInvite.unitNo}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-email" required>
                  Email Address
                </Label>
                <Input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-mobile">Mobile Number</Label>
                <Input
                  id="reg-mobile"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-pass" required>
                    Password
                  </Label>
                  <Input
                    id="reg-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-confirm" required>
                    Confirm Password
                  </Label>
                  <Input
                    id="reg-confirm"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                <UserPlus className="h-4 w-4" />
                <span>
                  {submitting ? "Creating Account..." : "Create Account"}
                </span>
              </Button>
            </form>
          )}

          <div className="border-t border-[#E5E7EB] pt-3">
            <Button asChild variant="secondary" className="w-full">
              <Link href="/login">
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Sign In</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function RegisterHomeownerPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F8F6] text-sm text-[#64748B]">
          Loading registration...
        </div>
      }
    >
      <RegisterHomeownerContent />
    </React.Suspense>
  );
}
