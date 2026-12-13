import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { generateWeeklyExcelExport } from "@/services/logbook.service";
import { ServiceError } from "@/services/property.service";

const weeklyExportSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scope: z.enum(["resident", "guest", "both"]).default("both"),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("exports:manage");
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit(
    `export:${auth.context.profile.id}`,
    10,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many export requests. Wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid export dates." },
      { status: 400 },
    );
  }

  const parsed = weeklyExportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Select a valid start date and end date." },
      { status: 400 },
    );
  }

  if (parsed.data.endDate < parsed.data.startDate) {
    return NextResponse.json(
      { error: "End date must be on or after start date." },
      { status: 400 },
    );
  }

  try {
    const result = await generateWeeklyExcelExport({
      ...parsed.data,
      actorEmail: auth.context.profile.email,
    });

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${result.fileName}"`,
        "X-Export-Batch-Id": result.batchId,
        "X-Export-Code": result.exportCode,
        "X-Export-Resident-Count": String(result.residentCount),
        "X-Export-Guest-Count": String(result.guestCount),
      },
    });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to generate weekly export." },
      { status: 500 },
    );
  }
}
