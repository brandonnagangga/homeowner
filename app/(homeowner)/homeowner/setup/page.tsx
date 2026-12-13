import { connection } from "next/server";
import { HomeownerSetupForm } from "@/features/homeowner-portal/homeowner-setup-form";
import { PREVIEW_HOMEOWNER_ID, requireHomeownerForSetup } from "@/lib/auth";
import { getHomeownerPortalContext } from "@/services/homeowner-portal.service";

export default async function HomeownerSetupPage() {
  await connection();
  const { profile } = await requireHomeownerForSetup();
  const context = await getHomeownerPortalContext(
    profile.homeowner_id ?? PREVIEW_HOMEOWNER_ID,
  );
  return <HomeownerSetupForm context={context} />;
}
