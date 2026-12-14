import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/api-auth";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/validations/common";

const updateAssetSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("vehicle"),
    assetId: uuidSchema,
    vehicleType: z.enum([
      "Car",
      "Motorcycle",
      "SUV / Van",
      "Bicycle / E-Bike",
      "Other",
    ]),
    plateNumber: z.string().trim().min(2, "Plate number is required.").max(32),
    makeModel: z.string().trim().max(80).optional().nullable(),
    color: z.string().trim().max(40).optional().nullable(),
  }),
  z.object({
    kind: z.literal("pet"),
    assetId: uuidSchema,
    petName: z.string().trim().min(1, "Pet name is required.").max(60),
    petType: z.enum(["Dog", "Cat", "Bird", "Other"]),
    breed: z.string().trim().max(60).optional().nullable(),
    color: z.string().trim().max(40).optional().nullable(),
    notes: z.string().trim().max(200).optional().nullable(),
  }),
]);

const deleteAssetSchema = z.object({
  kind: z.enum(["vehicle", "pet"]),
  assetId: uuidSchema,
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("properties:manage");
  if (!auth.ok) return auth.response;

  const { id: unitId } = await context.params;
  if (!uuidSchema.safeParse(unitId).success) {
    return NextResponse.json({ error: "Invalid unit ID." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateAssetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid asset data." },
      { status: 400 },
    );
  }

  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    if (parsed.data.kind === "vehicle") {
      const target = store.homeownerVehicles.find(
        (v) => v.id === parsed.data.assetId,
      );
      if (!target) {
        return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
      }
      target.vehicle_type = parsed.data.vehicleType;
      target.plate_number = parsed.data.plateNumber.toUpperCase();
      target.make_model = parsed.data.makeModel || null;
      target.color = parsed.data.color || null;
      store.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_email: auth.context.profile.email,
        action: "Vehicle Updated by Admin",
        entity_type: "homeowner_vehicle",
        entity_id: target.id,
        reason: `${target.vehicle_type} — ${target.plate_number}`,
        created_at: nowIso,
      });
      return NextResponse.json({ data: target });
    }

    const target = store.homeownerPets.find(
      (p) => p.id === parsed.data.assetId,
    );
    if (!target) {
      return NextResponse.json({ error: "Pet not found." }, { status: 404 });
    }
    target.pet_name = parsed.data.petName;
    target.pet_type = parsed.data.petType;
    target.breed = parsed.data.breed || null;
    target.color = parsed.data.color || null;
    target.notes = parsed.data.notes || null;
    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: auth.context.profile.email,
      action: "Pet Updated by Admin",
      entity_type: "homeowner_pet",
      entity_id: target.id,
      reason: `${target.pet_name} (${target.pet_type})`,
      created_at: nowIso,
    });
    return NextResponse.json({ data: target });
  }

  const supabase = await createServerSupabaseClient();
  if (parsed.data.kind === "vehicle") {
    const { data, error } = await supabase
      .from("homeowner_vehicles")
      .update({
        vehicle_type: parsed.data.vehicleType,
        plate_number: parsed.data.plateNumber.toUpperCase(),
        make_model: parsed.data.makeModel || null,
        color: parsed.data.color || null,
      })
      .eq("id", parsed.data.assetId)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { error: "Unable to update vehicle." },
        { status: error ? 500 : 404 },
      );
    }

    await supabase.from("audit_logs").insert({
      actor_email: auth.context.profile.email,
      action: "Vehicle Updated by Admin",
      entity_type: "homeowner_vehicle",
      entity_id: parsed.data.assetId,
      reason: `${parsed.data.vehicleType} — ${parsed.data.plateNumber.toUpperCase()}`,
    });

    return NextResponse.json({ data });
  }

  const { data, error } = await supabase
    .from("homeowner_pets")
    .update({
      pet_name: parsed.data.petName,
      pet_type: parsed.data.petType,
      breed: parsed.data.breed || null,
      color: parsed.data.color || null,
      notes: parsed.data.notes || null,
    })
    .eq("id", parsed.data.assetId)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: "Unable to update pet." },
      { status: error ? 500 : 404 },
    );
  }

  await supabase.from("audit_logs").insert({
    actor_email: auth.context.profile.email,
    action: "Pet Updated by Admin",
    entity_type: "homeowner_pet",
    entity_id: parsed.data.assetId,
    reason: `${parsed.data.petName} (${parsed.data.petType})`,
  });

  return NextResponse.json({ data });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("properties:manage");
  if (!auth.ok) return auth.response;

  const { id: unitId } = await context.params;
  if (!uuidSchema.safeParse(unitId).success) {
    return NextResponse.json({ error: "Invalid unit ID." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = deleteAssetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    if (parsed.data.kind === "vehicle") {
      const idx = store.homeownerVehicles.findIndex(
        (v) => v.id === parsed.data.assetId,
      );
      if (idx === -1) {
        return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
      }
      store.homeownerVehicles.splice(idx, 1);
      return NextResponse.json({ ok: true });
    }
    const idx = store.homeownerPets.findIndex(
      (p) => p.id === parsed.data.assetId,
    );
    if (idx === -1) {
      return NextResponse.json({ error: "Pet not found." }, { status: 404 });
    }
    store.homeownerPets.splice(idx, 1);
    return NextResponse.json({ ok: true });
  }

  const supabase = await createServerSupabaseClient();
  const table =
    parsed.data.kind === "vehicle" ? "homeowner_vehicles" : "homeowner_pets";
  const { error } = await supabase
    .from(table)
    .delete()
    .eq("id", parsed.data.assetId);

  if (error) {
    return NextResponse.json(
      { error: `Unable to delete ${parsed.data.kind}.` },
      { status: 500 },
    );
  }

  await supabase.from("audit_logs").insert({
    actor_email: auth.context.profile.email,
    action:
      parsed.data.kind === "vehicle"
        ? "Vehicle Removed by Admin"
        : "Pet Removed by Admin",
    entity_type: table,
    entity_id: parsed.data.assetId,
    reason: `Unit ${unitId}`,
  });

  return NextResponse.json({ ok: true });
}
