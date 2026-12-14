import type { PresenceLocation } from "./geofence";

export function readPresenceLocation(): Promise<PresenceLocation | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);

  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      position => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyMeters: position.coords.accuracy,
        timestampMs: position.timestamp,
      }),
      () => resolve(null),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10_000 },
    );
  });
}

let deviceId: string | undefined;

export function presenceDeviceId(): string {
  if (deviceId) return deviceId;
  deviceId = crypto.randomUUID();
  try {
    const key = "presence-device-id";
    const stored = localStorage.getItem(key);
    if (stored && /^[0-9a-f-]{36}$/i.test(stored)) deviceId = stored;
    else localStorage.setItem(key, deviceId);
  } catch {
    // Use the same identifier until this tab closes when storage is blocked.
  }
  return deviceId;
}
