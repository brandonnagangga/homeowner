import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { listCurrentOccupants } from "@/services/occupancy.service";

export async function GET() {
  const auth = await requireApiPermission("occupancy:read");
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ data: await listCurrentOccupants() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Cannot load the occupant list. Try again." }, { status: 503 });
  }
}
