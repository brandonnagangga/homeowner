import { connection } from "next/server";
import { GuardCheckInConsole } from "@/features/guard-checkin/guard-checkin-console";
import { getGuardConsoleData } from "@/services/checkin.service";

export default async function GuardCheckInPage() {
  await connection();
  const initialData = await getGuardConsoleData();
  return <GuardCheckInConsole initialData={initialData} />;
}
