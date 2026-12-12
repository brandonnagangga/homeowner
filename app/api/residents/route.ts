import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { ServiceError } from "@/services/property.service";
import {
  createResident,
  listResidents,
  renderQrDataUrl,
} from "@/services/resident.service";
import { createResidentSchema } from "@/validations/resident";

export async function GET(request: NextRequest) {
  const auth = await requireApiPermission("residents:read_basic");
  if (!auth.ok) return auth.response;

  try {
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const status = request.nextUrl.searchParams.get("status") ?? undefined;
    const buildingId =
      request.nextUrl.searchParams.get("buildingId") ?? undefined;
    const residents = await listResidents({ search, status, buildingId });

    // Strip sensitive PII for non-admin staff roles
    const sanitized =
      auth.context.profile.role === "admin"
        ? residents
        : residents.map((r) => ({
            ...r,
            date_of_birth: null,
            mobile_number: null,
            email: null,
            company_name: null,
            position: null,
            work_address: null,
          }));

    return NextResponse.json({ data: sanitized });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to load residents." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("residents:manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid resident information." },
      { status: 400 },
    );
  }

  const parsed = createResidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid resident data." },
      { status: 400 },
    );
  }

  try {
    const result = await createResident(
      parsed.data,
      auth.context.profile.email,
    );
    const qrDataUrl = await renderQrDataUrl(result.qrToken);
    return NextResponse.json(
      {
        data: result.resident,
        qrPass: {
          rawToken: result.qrToken,
          qrDataUrl,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to register resident." },
      { status: 500 },
    );
  }
}
