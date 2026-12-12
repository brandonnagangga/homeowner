import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  createBuilding,
  listBuildings,
  ServiceError,
} from "@/services/property.service";
import { createBuildingSchema } from "@/validations/property";

export async function GET(request: NextRequest) {
  const auth = await requireApiPermission("properties:manage");
  if (!auth.ok) return auth.response;

  try {
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const status = request.nextUrl.searchParams.get("status") ?? undefined;
    const buildings = await listBuildings({ search, status });
    return NextResponse.json({ data: buildings });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to load buildings." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("properties:manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid building information." },
      { status: 400 },
    );
  }

  const parsed = createBuildingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid building data." },
      { status: 400 },
    );
  }

  try {
    const building = await createBuilding(parsed.data);
    return NextResponse.json({ data: building }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to create building." },
      { status: 500 },
    );
  }
}
