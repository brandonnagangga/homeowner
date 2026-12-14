import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import {
  getPreviewStore,
  type PreviewLocationRow,
} from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { PRESENCE_RADIUS_METERS } from "@/lib/geofence";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ServiceError } from "@/services/property.service";
import type {
  CreateLocationInput,
  UpdateLocationInput,
} from "@/validations/location";

export type LocationRecord = PreviewLocationRow;

function isPreviewModeActive(): boolean {
  return !isSupabaseConfigured() && isSetupPreviewAllowed();
}

function makeCode(seq?: number): string {
  if (typeof seq === "number") {
    return `LOC-${String(seq).padStart(4, "0")}`;
  }
  return `LOC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function listLocations(): Promise<LocationRecord[]> {
  if (isPreviewModeActive()) {
    return [...getPreviewStore().locations].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("locations")
    .select("*")
    .order("name");
  if (error) throw new ServiceError("Unable to load locations.", 500);
  return (data ?? []) as LocationRecord[];
}

export async function createLocation(
  input: CreateLocationInput,
  actorEmail: string,
): Promise<LocationRecord> {
  const now = new Date().toISOString();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    store.sequences.location += 1;
    const row: LocationRecord = {
      id: crypto.randomUUID(),
      location_code: makeCode(store.sequences.location),
      name: input.name,
      description: input.description || null,
      latitude: input.latitude,
      longitude: input.longitude,
      allowed_radius_meters: PRESENCE_RADIUS_METERS,
      allowed_transaction_type: input.allowedTransactionType,
      status: "active",
      created_at: now,
      updated_at: now,
    };
    store.locations.push(row);
    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "Location Updates",
      entity_type: "location",
      entity_id: row.location_code,
      reason: `Added location ${row.name}`,
      created_at: now,
    });
    return row;
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("locations")
    .insert({
      location_code: makeCode(),
      name: input.name,
      description: input.description || null,
      latitude: input.latitude,
      longitude: input.longitude,
      allowed_radius_meters: PRESENCE_RADIUS_METERS,
      allowed_transaction_type: input.allowedTransactionType,
      status: "active",
    })
    .select("*")
    .single<LocationRecord>();

  if (error || !data) throw new ServiceError("Unable to create location.", 500);
  return data;
}

export async function updateLocation(
  id: string,
  input: UpdateLocationInput,
  actorEmail: string,
): Promise<LocationRecord> {
  const now = new Date().toISOString();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const target = store.locations.find((l) => l.id === id);
    if (!target) throw new ServiceError("Location not found.", 404);

    if (input.name !== undefined) target.name = input.name;
    if (input.description !== undefined) {
      target.description = input.description || null;
    }
    if (input.latitude !== undefined) target.latitude = input.latitude;
    if (input.longitude !== undefined) target.longitude = input.longitude;
    if (input.allowedRadiusMeters !== undefined) {
      target.allowed_radius_meters = PRESENCE_RADIUS_METERS;
    }
    if (input.allowedTransactionType !== undefined) {
      target.allowed_transaction_type = input.allowedTransactionType;
    }
    if (input.status !== undefined) target.status = input.status;
    target.updated_at = now;

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "Location Updates",
      entity_type: "location",
      entity_id: target.location_code,
      reason: `Updated location ${target.name}`,
      created_at: now,
    });

    return { ...target };
  }

  const supabase = await createServerSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name;
  if (input.description !== undefined) payload.description = input.description || null;
  if (input.latitude !== undefined) payload.latitude = input.latitude;
  if (input.longitude !== undefined) payload.longitude = input.longitude;
  if (input.allowedRadiusMeters !== undefined) {
    payload.allowed_radius_meters = PRESENCE_RADIUS_METERS;
  }
  if (input.allowedTransactionType !== undefined) {
    payload.allowed_transaction_type = input.allowedTransactionType;
  }
  if (input.status !== undefined) payload.status = input.status;

  const { data, error } = await supabase
    .from("locations")
    .update(payload)
    .eq("id", id)
    .select("*")
    .maybeSingle<LocationRecord>();

  if (error) throw new ServiceError("Unable to update location.", 500);
  if (!data) throw new ServiceError("Location not found.", 404);
  return data;
}
