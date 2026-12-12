import { Shield } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireApprovedHomeowner } from "@/lib/auth";

export default async function HomeownerSettingsPage() {
  const { profile } = await requireApprovedHomeowner();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
          Settings
        </h2>
        <p className="text-sm text-[#64748B]">
          Account privacy and location monitoring information.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#15803D]">
            <Shield className="h-5 w-5" />
            <CardTitle>Location & Privacy Settings</CardTitle>
          </div>
          <CardDescription>Signed in as {profile.email}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-[#475569]">
          <p>
            Your browser requests device location only when you select Check In
            or Check Out. Distance from the registered reference location is
            recorded in kilometers for monitoring only and never blocks your
            transaction.
          </p>
          <p>
            This system does not continuously track your device, does not
            collect background location, and does not store photographs or
            supporting documents.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
