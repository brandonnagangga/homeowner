import Link from "next/link";
import { Building2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function PendingApprovalPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F8F6] px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#15803D] text-white">
          <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-lg font-semibold text-[#1F2937]">Resident Portal</p>
      </div>

      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF3C7] text-[#B45309]">
            <Clock className="h-6 w-6" />
          </div>
          <CardTitle>Administrator Approval Pending</CardTitle>
          <CardDescription>
            Your homeowner account is waiting for administrator review. You can
            access the homeowner portal after approval.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="secondary" className="w-full">
            <Link href="/login">Return to Sign In</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
