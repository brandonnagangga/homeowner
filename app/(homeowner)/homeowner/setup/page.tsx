import { connection } from "next/server";
import { HomeownerSetupForm } from "@/features/homeowner-portal/homeowner-setup-form";
import { PREVIEW_HOMEOWNER_ID, requireHomeownerForSetup } from "@/lib/auth";
import { getHomeownerPortalContext } from "@/services/homeowner-portal.service";
import { listBuildings, listUnits } from "@/services/property.service";

export default async function HomeownerSetupPage() {
  await connection();
  const { profile } = await requireHomeownerForSetup();
  const [context, buildings, units] = await Promise.all([
    profile.homeowner_id
      ? getHomeownerPortalContext(profile.homeowner_id)
      : getHomeownerPortalContext(PREVIEW_HOMEOWNER_ID),
    listBuildings({ status: "active" }),
    listUnits({ status: "active" }),
  ]);

  return (
    <HomeownerSetupForm
      context={context}
      verifiedEmail={profile.email}
      buildings={buildings}
      units={units}
    />
  );
}
