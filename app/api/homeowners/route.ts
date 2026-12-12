import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  createHomeowner,
  listHomeowners,
  ServiceError,
} from "@/services/property.service";
import { createHomeownerSchema } from "@/validations/property";

export async function GET(request: NextRequest) {
  const auth = await requireApiPermission("homeowners:manage");
  if (!auth.ok) return auth.response;

  try {
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const status = request.nextUrl.searchParams.get("status") ?? undefined;
    const homeowners = await listHomeowners({ search, status });
    return NextResponse.json({ data: homeowners });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to load homeowners." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("homeowners:manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid homeowner information." },
      { status: 400 },
    );
  }

  const parsed = createHomeownerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid homeowner data." },
      { status: 400 },
    );
  }

  try {
    const homeowner = await createHomeowner(parsed.data);
    return NextResponse.json({ data: homeowner }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to register homeowner." },
      { status: 500 },
    );
  }
}
