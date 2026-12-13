import { connection } from "next/server";
import { GuardCheckInConsole } from "@/features/guard-checkin/guard-checkin-console";
import { requirePermission } from "@/lib/auth";
import { getGuardConsoleData } from "@/services/checkin.service";

export default async function GuardCheckInPage() {
  await connection();
  await requirePermission("checkin:guard_assist");
  const initialData = await getGuardConsoleData();
  return <GuardCheckInConsole initialData={initialData} />;
}
