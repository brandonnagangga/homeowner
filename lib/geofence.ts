import { calculateHaversineDistanceMeters, type Coordinates, type LocationReading } from "./geo";

export const PRESENCE_RADIUS_METERS = 100;
export const MAX_LOCATION_ACCURACY_METERS = 50;
export const MAX_LOCATION_AGE_MS = 30_000;

export const LOCATION_MESSAGES = {
  within: "You are within the allowed location.",
  outside: "You are outside the 100-meter check-in and check-out area. Move closer to the tagged location.",
  unavailable: "We cannot detect your location. Enable location access and try again.",
  inaccurate: "Your location is not accurate enough. Move to an open area and try again.",
  stale: "Your location reading is too old. Try again.",
  unconfigured: "The check-in and check-out location is not available. Contact the administrator.",
} as const;

export interface PresenceLocation extends Coordinates {
  accuracyMeters: number;
  timestampMs: number;
}

export type GeofenceResult =
  | { status: "within"; distanceMeters: number; reading: PresenceLocation }
  | { status: Exclude<keyof typeof LOCATION_MESSAGES, "within">; distanceMeters: number | null };

function validCoordinates(value: Coordinates): boolean {
  return Number.isFinite(value.latitude) && Math.abs(value.latitude) <= 90
    && Number.isFinite(value.longitude) && Math.abs(value.longitude) <= 180;
}

export function checkPresenceLocation(
  reading: LocationReading | null | undefined,
  reference: Coordinates | null | undefined,
  nowMs = Date.now(),
): GeofenceResult {
  if (!reference || !validCoordinates(reference)) {
    return { status: "unconfigured", distanceMeters: null };
  }
  if (!reading || !validCoordinates(reading)) {
    return { status: "unavailable", distanceMeters: null };
  }
  const { accuracyMeters, timestampMs } = reading;
  if (typeof timestampMs !== "number" || !Number.isFinite(timestampMs)
    || nowMs - timestampMs > MAX_LOCATION_AGE_MS || timestampMs - nowMs > 5_000) {
    return { status: "stale", distanceMeters: null };
  }
  if (typeof accuracyMeters !== "number" || !Number.isFinite(accuracyMeters)
    || accuracyMeters <= 0 || accuracyMeters > MAX_LOCATION_ACCURACY_METERS) {
    return { status: "inaccurate", distanceMeters: null };
  }
  const distanceMeters = Math.round(calculateHaversineDistanceMeters(reading, reference) * 1e6) / 1e6;
  if (!Number.isFinite(distanceMeters)) return { status: "unavailable", distanceMeters: null };
  if (distanceMeters > PRESENCE_RADIUS_METERS) {
    return { status: "outside", distanceMeters };
  }

  return { status: "within", distanceMeters, reading: { ...reading, accuracyMeters, timestampMs } };
}
