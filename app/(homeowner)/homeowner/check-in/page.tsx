import { HomeownerDashboardClient } from "@/features/homeowner-portal/homeowner-dashboard-client";
import { PREVIEW_HOMEOWNER_ID, requireApprovedHomeowner } from "@/lib/auth";
import { getHomeownerPortalContext } from "@/services/homeowner-portal.service";

export default async function HomeownerCheckInPage() {
  const { profile } = await requireApprovedHomeowner();
  const context = await getHomeownerPortalContext(
    profile.homeowner_id ?? PREVIEW_HOMEOWNER_ID,
  );

  return <HomeownerDashboardClient context={context} focusCheckInOnly />;
}
