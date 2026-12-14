import type { LocationAvailability } from "@/types";

const EARTH_RADIUS_METERS = 6_371_000;

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface LocationReading extends Coordinates {
  accuracyMeters?: number | null;
  timestampMs?: number;
}

export interface DistanceMonitorResult {
  availability: LocationAvailability;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  distanceKm: number | null;
  formattedDistance: string;
}

export function calculateHaversineDistanceMeters(
  a: Coordinates,
  b: Coordinates,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);

  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  const boundedH = Math.max(0, Math.min(1, h));
  const c = 2 * Math.atan2(Math.sqrt(boundedH), Math.sqrt(1 - boundedH));
  return EARTH_RADIUS_METERS * c;
}

export function calculateHaversineDistanceKm(
  a: Coordinates,
  b: Coordinates,
): number {
  return calculateHaversineDistanceMeters(a, b) / 1000;
}

export function formatDistanceKm(distanceKm: number | null | undefined): string {
  if (distanceKm === null || distanceKm === undefined || Number.isNaN(distanceKm)) {
    return "Location unavailable";
  }
  return `${distanceKm.toFixed(2)} km`;
}

/**
 * Non-restrictive location monitoring:
 * Calculates Haversine distance in kilometers from the reference location.
 * Never rejects a transaction based on distance. If coordinates are unavailable,
 * records location as unavailable and distance as null (never a false value).
 */
export function evaluateReferenceDistance(
  reading: LocationReading | null | undefined,
  referenceLocation: Coordinates | null | undefined,
): DistanceMonitorResult {
  if (
    !reading ||
    typeof reading.latitude !== "number" ||
    typeof reading.longitude !== "number" ||
    Number.isNaN(reading.latitude) ||
    Number.isNaN(reading.longitude)
  ) {
    return {
      availability: "unavailable",
      latitude: null,
      longitude: null,
      accuracyMeters: null,
      distanceKm: null,
      formattedDistance: "Location unavailable",
    };
  }

  const distanceKm = referenceLocation
    ? calculateHaversineDistanceKm(reading, referenceLocation)
    : null;

  return {
    availability: "available",
    latitude: reading.latitude,
    longitude: reading.longitude,
    accuracyMeters:
      typeof reading.accuracyMeters === "number" &&
      !Number.isNaN(reading.accuracyMeters)
        ? reading.accuracyMeters
        : null,
    distanceKm,
    formattedDistance: formatDistanceKm(distanceKm),
  };
}
