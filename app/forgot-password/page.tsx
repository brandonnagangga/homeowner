import Link from "next/link";
import { ArrowLeft, Building2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F8F6] px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#15803D] text-white">
          <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <p className="text-lg font-bold leading-tight text-[#111827]">
            Resident Portal
          </p>
          <p className="text-xs font-medium text-[#4B5563]">
            Password Assistance
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">Need a Password Reset?</CardTitle>
          <CardDescription>
            Contact your Property Administrator to set a new password for your
            account.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-[#BBF7D0] bg-[#DCFCE7]/50 p-4 text-sm text-[#1F2937]">
            <p className="font-semibold text-[#15803D]">
              Administrator-Managed Reset
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#374151]">
              This portal does not send automated reset emails. Your
              administrator can update your password directly from{" "}
              <strong>Register Account → Directory</strong> or{" "}
              <strong>Settings → Accounts</strong>.
            </p>
          </div>

          <Button asChild className="w-full">
            <Link href="/login">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Sign In</span>
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
