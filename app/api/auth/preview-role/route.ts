import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSetupPreviewAllowed } from "@/lib/auth";

const previewRoleSchema = z.object({
  role: z.enum(["admin", "homeowner"]),
});

export async function POST(request: NextRequest) {
  if (!isSetupPreviewAllowed()) {
    return NextResponse.json(
      { error: "Preview role switching is disabled." },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = previewRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, role: parsed.data.role });
  response.cookies.set("preview_role", parsed.data.role, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
  return response;
}
