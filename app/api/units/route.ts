import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  createUnit,
  listUnits,
  ServiceError,
} from "@/services/property.service";
import { createUnitSchema } from "@/validations/property";

export async function GET(request: NextRequest) {
  const auth = await requireApiPermission("properties:manage");
  if (!auth.ok) return auth.response;

  try {
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const buildingId =
      request.nextUrl.searchParams.get("buildingId") ?? undefined;
    const status = request.nextUrl.searchParams.get("status") ?? undefined;
    const units = await listUnits({ search, buildingId, status });
    return NextResponse.json({ data: units });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to load units." },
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
      { error: "Enter valid unit information." },
      { status: 400 },
    );
  }

  const parsed = createUnitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid unit data." },
      { status: 400 },
    );
  }

  try {
    const unit = await createUnit(parsed.data);
    return NextResponse.json({ data: unit }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to create unit." },
      { status: 500 },
    );
  }
}
