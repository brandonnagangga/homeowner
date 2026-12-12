import { MyGuestsManager } from "@/features/homeowner-portal/my-guests-manager";
import { PREVIEW_HOMEOWNER_ID, requireApprovedHomeowner } from "@/lib/auth";
import { getHomeownerPortalContext } from "@/services/homeowner-portal.service";

export default async function HomeownerGuestsPage() {
  const { profile } = await requireApprovedHomeowner();
  const context = await getHomeownerPortalContext(
    profile.homeowner_id ?? PREVIEW_HOMEOWNER_ID,
  );

  return <MyGuestsManager context={context} />;
}
