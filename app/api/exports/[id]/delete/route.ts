import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { deleteExportedBatchLogs } from "@/services/logbook.service";
import { ServiceError } from "@/services/property.service";
import { uuidSchema } from "@/validations/common";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("logs:delete_exported");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid export batch identifier." },
      { status: 400 },
    );
  }

  try {
    const result = await deleteExportedBatchLogs(
      id,
      auth.context.profile.email,
    );
    return NextResponse.json({ data: result });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to delete exported logs." },
      { status: 500 },
    );
  }
}
