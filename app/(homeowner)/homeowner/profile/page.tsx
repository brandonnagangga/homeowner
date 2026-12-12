import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PREVIEW_HOMEOWNER_ID, requireApprovedHomeowner } from "@/lib/auth";
import { getHomeownerPortalContext } from "@/services/homeowner-portal.service";

export default async function HomeownerProfilePage() {
  const { profile } = await requireApprovedHomeowner();
  const context = await getHomeownerPortalContext(
    profile.homeowner_id ?? PREVIEW_HOMEOWNER_ID,
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
          My Profile
        </h2>
        <p className="text-sm text-[#64748B]">
          Review your verified homeowner account and assigned property details.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{context.homeownerName}</CardTitle>
            <Badge variant="success">Approved Homeowner</Badge>
          </div>
          <CardDescription>{profile.email}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-[#64748B]">Assigned Building</p>
            <p className="font-medium">Building {context.buildingNo}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Assigned Unit</p>
            <p className="font-medium">Unit {context.unitNo}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Registered Household Members</p>
            <p className="font-medium">{context.residents.length}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Property Change Policy</p>
            <p className="text-xs text-[#64748B]">
              Contact the administrator to update building or unit assignments.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
