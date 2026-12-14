import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/api-auth";
import { buildBrandedReportWorkbook } from "@/lib/excel-branding";

const exportReportSchema = z.object({
  title: z.string().trim().min(1).max(120),
  subtitle: z.string().trim().max(200).default("Valley View Township Portal"),
  sheetName: z.string().trim().min(1).max(31).default("Report"),
  fileName: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]+$/, "Invalid filename.")
    .max(120)
    .default("valley-view-report.xlsx"),
  headers: z.array(z.string().trim().min(1).max(80)).min(1).max(30),
  rows: z
    .array(
      z.array(z.union([z.string(), z.number(), z.null(), z.undefined()])).max(30),
    )
    .max(5000),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("reports:view");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = exportReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid report export parameters." },
      { status: 400 },
    );
  }

  const buffer = await buildBrandedReportWorkbook({
    title: parsed.data.title,
    subtitle: parsed.data.subtitle,
    sheetName: parsed.data.sheetName,
    headers: parsed.data.headers,
    rows: parsed.data.rows,
  });

  const safeName = parsed.data.fileName.endsWith(".xlsx")
    ? parsed.data.fileName
    : `${parsed.data.fileName}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "no-store",
    },
  });
}
