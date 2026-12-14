"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  UserPlus,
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

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (password.length < 8) {
      setErrorMessage("Password must contain at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }
    if (!acceptPrivacy) {
      setErrorMessage("Accept the privacy notice to create an account.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          confirmPassword,
          acceptPrivacy,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(payload.error ?? "Unable to create account.");
        setSubmitting(false);
        return;
      }

      setRedirecting(true);
      router.push(
        payload.redirectTo ??
          `/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Network error. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F8F6] px-4 py-10">
      {redirecting ? (
        <PagePreloader label="Sending verification code..." fullScreen />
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
            Check-In and Check-Out Monitoring System
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Create Homeowner Account</CardTitle>
          <CardDescription>
            Register with any valid email address. We will send a 6-digit code
            to verify your email.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
              <Label htmlFor="reg-email" required>
                Email Address
              </Label>
              <Input
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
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
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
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
              <p className="text-xs text-[#64748B]">
                Use at least 8 characters. Do not reuse passwords from other
                sites.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-confirm" required>
                Confirm Password
              </Label>
              <Input
                id="reg-confirm"
                name="confirmPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F8F6] p-3.5 text-xs text-[#374151]">
              <div className="mb-2 flex items-center gap-1.5 font-bold text-[#15803D]">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Privacy Notice</span>
              </div>
              <p className="leading-relaxed">
                This system collects only necessary resident, emergency contact,
                property, and check-in/check-out records for entry monitoring.
                Device location is checked only during check-in and check-out
                and is never tracked in the background.
              </p>
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 font-semibold text-[#111827]">
                <input
                  type="checkbox"
                  checked={acceptPrivacy}
                  onChange={(e) => setAcceptPrivacy(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#D1D5DB] accent-[#15803D]"
                  required
                />
                <span>
                  I understand and accept this privacy notice.{" "}
                  <span className="text-[#DC2626]">*</span>
                </span>
              </label>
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
                  : "Create Account"}
              </span>
            </Button>

            <div className="border-t border-[#E5E7EB] pt-3 text-center">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] hover:underline"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Already have an account? Sign In</span>
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
