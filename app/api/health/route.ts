import { NextResponse } from "next/server";
import { checkSystemHealth } from "@/services/health.service";

export async function GET() {
  const health = await checkSystemHealth();
  const statusCode = health.status === "ok" ? 200 : 503;

  return NextResponse.json(health, { status: statusCode });
}
