"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Loader2,
  MailCheck,
  RefreshCw,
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
import { showSwalToast } from "@/lib/swal";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";

  const [email, setEmail] = React.useState(initialEmail);
  const [code, setCode] = React.useState("");
  const [cooldown, setCooldown] = React.useState(60);
  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  function handleCodeChange(value: string) {
    const digitsOnly = value.replace(/\D/g, "").slice(0, 6);
    setCode(digitsOnly);
  }

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!email.trim()) {
      setErrorMessage("Enter your registered email address.");
      return;
    }
    if (code.length !== 6) {
      setErrorMessage("Enter the 6-digit verification code.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), token: code }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        redirectTo?: string;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(payload.error ?? "This code is incorrect.");
        setSubmitting(false);
        return;
      }

      showSwalToast("success", payload.message ?? "Email verified successfully.");
      setRedirecting(true);
      router.push(payload.redirectTo ?? "/homeowner/setup");
      router.refresh();
    } catch {
      setErrorMessage("Network error. Try again.");
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0 || resending || !email.trim()) return;
    setErrorMessage(null);
    setResending(true);
    try {
      const response = await fetch("/api/auth/resend-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        retryAfterSeconds?: number;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(
          payload.error ?? "The email could not be sent. Try again.",
        );
        if (payload.retryAfterSeconds) {
          setCooldown(payload.retryAfterSeconds);
        }
        return;
      }

      setCooldown(60);
      showSwalToast("success", payload.message ?? "A new code was sent.");
    } catch {
      setErrorMessage("The email could not be sent. Try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F8F6] px-4 py-10">
      {redirecting ? (
        <PagePreloader label="Opening Resident Information Setup..." fullScreen />
      ) : null}

      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#15803D] text-white">
          <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <p className="text-lg font-bold leading-tight text-[#111827]">
            Resident Portal
          </p>
          <p className="text-xs font-medium text-[#4B5563]">
            Email Verification
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
            <MailCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">Verify Your Email</CardTitle>
          <CardDescription>
            Enter the code sent to your email.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleVerify} className="space-y-4" noValidate>
            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEE2E2]/70 p-3 text-sm font-medium text-[#DC2626]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="verify-email" required>
                Registered Email Address
              </Label>
              <Input
                id="verify-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={Boolean(initialEmail)}
                className={initialEmail ? "bg-[#F5F8F6] font-semibold" : ""}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="verify-code" required>
                6-Digit Verification Code
              </Label>
              <Input
                id="verify-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                onPaste={(e) => {
                  e.preventDefault();
                  handleCodeChange(e.clipboardData.getData("text"));
                }}
                className="h-14 text-center font-mono text-2xl font-bold tracking-[0.5em]"
                required
              />
            </div>

            <Button
              type="submit"
              disabled={submitting || redirecting || code.length !== 6}
              className="w-full"
            >
              {submitting || redirecting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {submitting || redirecting ? "Verifying..." : "Verify Email"}
              </span>
            </Button>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={cooldown > 0 || resending || !email.trim()}
                onClick={handleResend}
                className="w-full sm:w-auto"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {cooldown > 0
                    ? `Resend Code (${cooldown}s)`
                    : resending
                      ? "Sending..."
                      : "Resend Code"}
                </span>
              </Button>

              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Change Email</span>
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F8F6] text-sm font-semibold text-[#4B5563]">
          Loading verification...
        </div>
      }
    >
      <VerifyEmailContent />
    </React.Suspense>
  );
}
