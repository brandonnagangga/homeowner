"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import {
  isTurnstileClientEnabled,
  TurnstileWidget,
} from "@/components/auth/turnstile-widget";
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

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);
  const turnstileEnabled = isTurnstileClientEnabled();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (turnstileEnabled && !turnstileToken) {
      setErrorMessage("Complete the security verification before signing in.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          turnstileToken: turnstileToken ?? undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        needsVerification?: boolean;
        email?: string;
        redirectTo?: string;
        user?: { role?: string };
      };

      if (!response.ok || !payload.ok) {
        if (payload.needsVerification && payload.email) {
          router.push(
            `/verify-email?email=${encodeURIComponent(payload.email)}`,
          );
          return;
        }
        setErrorMessage(payload.error ?? "Unable to sign in. Check your login details.");
        if (turnstileEnabled) {
          setTurnstileResetKey((k) => k + 1);
        }
        setSubmitting(false);
        return;
      }

      setRedirecting(true);
      const target =
        payload.redirectTo ??
        (payload.user?.role === "homeowner"
          ? "/homeowner/dashboard"
          : payload.user?.role === "staff"
            ? "/check-in"
            : "/dashboard");
      router.push(target);
      router.refresh();
    } catch {
      setErrorMessage("Network error. Try again.");
      if (turnstileEnabled) {
        setTurnstileResetKey((k) => k + 1);
      }
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F8F6] px-4 py-10">
      {redirecting ? <PagePreloader label="Signing you in..." fullScreen /> : null}
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#15803D] text-white">
          <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <p className="text-lg font-semibold leading-tight text-[#1F2937]">
            Resident Portal
          </p>
          <p className="text-xs text-[#64748B]">
            Check-In and Check-Out Monitoring System
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Sign In</CardTitle>
          <CardDescription>
            Sign in with your administrator, guard, or homeowner account. Guests
            do not need accounts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEE2E2]/60 p-3 text-sm text-[#DC2626]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="email" required>
                Email Address
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="admin@association.org"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" required>
                  Password
                </Label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-[#15803D] hover:underline"
                >
                  Forgot Password?
                </Link>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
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

            <TurnstileWidget
              onToken={setTurnstileToken}
              resetKey={turnstileResetKey}
            />

            <Button
              type="submit"
              className="w-full"
              disabled={
                submitting ||
                redirecting ||
                (turnstileEnabled && !turnstileToken)
              }
            >
              {submitting || redirecting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {submitting || redirecting ? "Signing In..." : "Sign In"}
              </span>
            </Button>

            <div className="border-t border-[#E5E7EB] pt-3 text-center text-xs text-[#64748B]">
              New homeowner?{" "}
              <Link
                href="/register"
                className="font-medium text-[#15803D] hover:underline"
              >
                Create Homeowner Account
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
