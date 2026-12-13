"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Loader2,
  UserPlus,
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

interface VerifiedInvite {
  invitationCode: string;
  homeownerFullName: string;
  buildingNo: string;
  unitNo: string;
}

function RegisterHomeownerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") ?? "";
  const [invitationCode, setInvitationCode] = React.useState(initialCode);
  const [verifiedInvite, setVerifiedInvite] =
    React.useState<VerifiedInvite | null>(null);
  const [verifying, setVerifying] = React.useState(false);

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const verifyCodeValue = React.useCallback(async (codeToVerify: string) => {
    const trimmed = codeToVerify.trim();
    if (!trimmed) return;
    setErrorMessage(null);
    setVerifying(true);
    try {
      const response = await fetch("/api/auth/verify-invitation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invitationCode: trimmed }),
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
  }, []);

  // Automatically verify invite code if opened from direct invite link (?code=...)
  React.useEffect(() => {
    const trimmed = initialCode.trim();
    if (!trimmed) return;
    let cancelled = false;
    fetch("/api/auth/verify-invitation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invitationCode: trimmed }),
    })
      .then((res) =>
        res.json().then((payload) => ({ ok: res.ok, payload })),
      )
      .then(({ ok, payload }) => {
        if (cancelled) return;
        const p = payload as {
          ok?: boolean;
          data?: VerifiedInvite;
          error?: string;
        };
        if (!ok || !p.ok || !p.data) {
          setErrorMessage(p.error ?? "Invalid or expired invitation code.");
          return;
        }
        setVerifiedInvite(p.data);
      })
      .catch(() => {
        if (!cancelled) setErrorMessage("Network error. Try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [initialCode]);

  async function handleVerifySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await verifyCodeValue(invitationCode);
  }

  async function handleCreateAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verifiedInvite) return;
    setErrorMessage(null);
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
          requestedBuildingNo: verifiedInvite.buildingNo,
          requestedUnitNo: verifiedInvite.unitNo,
          password,
          confirmPassword,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(
          payload.error ?? "Unable to create homeowner account.",
        );
        setSubmitting(false);
        return;
      }

      setRedirecting(true);
      // Proceed directly to Step 2: Setup Information (no email verification needed)
      router.push(payload.redirectTo ?? "/homeowner/setup");
      router.refresh();
    } catch {
      setErrorMessage("Network error. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F8F6] px-4 py-10">
      {redirecting ? (
        <PagePreloader label="Opening account setup..." fullScreen />
      ) : null}
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
            <Home className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#15803D]">
            <span>Step 1 of 2</span>
            <span>·</span>
            <span>Create Account</span>
          </div>
          <CardTitle className="mt-1 text-xl">
            {verifiedInvite ? "Set Your Login Details" : "Enter Invitation Code"}
          </CardTitle>
          <CardDescription>
            {verifiedInvite
              ? "After this step, you will complete your resident information and enter your account immediately."
              : "Use the invitation code or link from your administrator."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEE2E2]/70 p-3 text-sm font-medium text-[#DC2626]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {!verifiedInvite ? (
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-code" required>
                  Invitation Code
                </Label>
                <Input
                  id="invite-code"
                  placeholder="HOA-XXXX-XXXX"
                  value={invitationCode}
                  onChange={(e) =>
                    setInvitationCode(e.target.value.toUpperCase())
                  }
                  className="font-mono uppercase"
                  required
                />
              </div>

              <Button type="submit" disabled={verifying} className="w-full">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>
                  {verifying ? "Verifying Code..." : "Continue with Code"}
                </span>
              </Button>
            </form>
          ) : (
            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div className="rounded-xl border border-[#BBF7D0] bg-[#DCFCE7]/50 p-3.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-[#15803D]">
                    <CheckCircle2 className="h-4 w-4" />
                    Invitation Verified
                  </span>
                  <Badge variant="success">
                    Bldg {verifiedInvite.buildingNo} · Unit{" "}
                    {verifiedInvite.unitNo}
                  </Badge>
                </div>
                <p className="mt-1 font-bold text-[#111827]">
                  {verifiedInvite.homeownerFullName}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-email" required>
                  Email Address
                </Label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-password" required>
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#4B5563] hover:text-[#111827]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-confirm" required>
                  Confirm Password
                </Label>
                <Input
                  id="reg-confirm"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <Button
                type="submit"
                disabled={submitting || redirecting}
                className="w-full"
              >
                {submitting || redirecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {submitting || redirecting
                    ? "Creating Account..."
                    : "Create Account & Continue"}
                </span>
              </Button>
            </form>
          )}

          <div className="border-t border-[#E5E7EB] pt-3 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Already have an account? Sign In</span>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F8F6] text-sm font-semibold text-[#4B5563]">
          Loading invitation...
        </div>
      }
    >
      <RegisterHomeownerContent />
    </React.Suspense>
  );
}
