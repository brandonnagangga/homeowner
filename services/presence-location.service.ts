import { checkPresenceLocation, LOCATION_MESSAGES } from "@/lib/geofence";
import type { Coordinates, LocationReading } from "@/lib/geo";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ServiceError } from "@/services/property.service";

export class PresenceLocationError extends ServiceError {
  constructor(
    readonly reason: Exclude<keyof typeof LOCATION_MESSAGES, "within">,
    readonly distanceMeters: number | null,
  ) {
    super(LOCATION_MESSAGES[reason], reason === "unconfigured" ? 503 : 422);
  }
}

export function requirePresenceLocation(
  coordinates: LocationReading | null | undefined,
  location: Coordinates | null | undefined,
  now: Date,
) {
  const result = checkPresenceLocation(coordinates, location, now.getTime());
  if (result.status !== "within") throw new PresenceLocationError(result.status, result.distanceMeters);

  return {
    ...result.reading,
    availability: "available" as const,
    distanceMeters: result.distanceMeters,
    distanceKm: result.distanceMeters / 1000,
    formattedDistance: result.distanceMeters.toFixed(1) + " m",
  };
}

type PresenceOperation = "resident_in" | "resident_out" | "guest_in" | "guest_out" | "guest_new" | "resident_in_with_guests";

export async function commitPresence(
  actorId: string | undefined,
  operation: PresenceOperation,
  reading: ReturnType<typeof requirePresenceLocation>,
  locationId: string | null | undefined,
  deviceId: string | undefined,
  payload: Record<string, unknown>,
) {
  if (!actorId || !locationId) throw new ServiceError("Cannot verify the transaction. Sign in and try again.", 403);
  const supabase = createAdminSupabaseClient();
  const args = { p_actor: actorId, p_payload: { ...payload, evidence: { ...reading, locationId, deviceId } } };
  const { error } = operation === "resident_in_with_guests"
    ? await supabase.rpc("commit_homeowner_guest_check_in", args)
    : await supabase.rpc("commit_presence", { ...args, p_kind: operation });
  if (!error) return;
  if (error.code === "23505" && error.message === "This guest is already checked in.") {
    throw new ServiceError(error.message, 409);
  }
  if (error.code === "23505") throw new ServiceError("One or more selected people are already checked in.", 409);
  if (error.code === "P0001" && error.message === "Check-out was already recorded.") {
    throw new ServiceError(error.message, 409);
  }
  if (error.message === "This guest visit is already completed.") throw new ServiceError(error.message, 409);
  if (error.message === "This location does not allow this transaction.") throw new ServiceError(error.message, 422);
  if (error.code === "42501") throw new ServiceError("Access not allowed for this transaction.", 403);
  if (error.message === "The host presence changed. Review it and try again.") throw new ServiceError(error.message, 409);
  const locationError = Object.entries(LOCATION_MESSAGES).find(([, message]) => message === error.message);
  if (locationError && locationError[0] !== "within") {
    throw new PresenceLocationError(locationError[0] as Exclude<keyof typeof LOCATION_MESSAGES, "within">, null);
  }
  throw new ServiceError("Cannot record the transaction. Try again.", 503);
}
