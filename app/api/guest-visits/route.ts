import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  listGuestVisits,
  registerGuestVisit,
} from "@/services/guest.service";
import { ServiceError } from "@/services/property.service";
import { registerGuestVisitSchema } from "@/validations/guest";

export async function GET(request: NextRequest) {
  const auth = await requireApiPermission("guests:manage");
  if (!auth.ok) return auth.response;

  try {
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const status = request.nextUrl.searchParams.get("status") ?? undefined;
    const visits = await listGuestVisits({ search, status });
    return NextResponse.json({ data: visits });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to load guest visits." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("guests:manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid guest visit information." },
      { status: 400 },
    );
  }

  const parsed = registerGuestVisitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid guest visit data." },
      { status: 400 },
    );
  }

  try {
    const result = await registerGuestVisit(
      parsed.data,
      auth.context.profile.email,
    );
    return NextResponse.json(
      { data: result.visit, qrCard: result.qrCard },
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
      { error: "Unable to register guest visit." },
      { status: 500 },
    );
  }
}
