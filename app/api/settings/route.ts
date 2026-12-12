import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/api-auth";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const updateSettingsSchema = z.object({
  association_name: z.string().trim().min(1).max(120),
  association_identifier: z.string().trim().min(1).max(40),
  display_timezone: z.string().trim().min(1).max(60),
  default_radius_meters: z.coerce.number().int().min(5).max(5000),
  storage_warning_percent: z.coerce.number().int().min(50).max(95),
  storage_critical_percent: z.coerce.number().int().min(60).max(99),
});

export async function PATCH(request: NextRequest) {
  const auth = await requireApiPermission("settings:manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid settings data." }, { status: 400 });
  }

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings values." },
      { status: 400 },
    );
  }

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    store.settings = {
      ...store.settings,
      ...parsed.data,
    };
    return NextResponse.json({ data: store.settings });
  }

  const supabase = await createServerSupabaseClient();
  const entries = Object.entries(parsed.data).map(([key, value]) => ({
    key,
    value,
  }));
  await supabase.from("settings").upsert(entries, { onConflict: "key" });

  return NextResponse.json({ data: parsed.data });
}
