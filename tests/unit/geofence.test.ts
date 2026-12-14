import { describe, expect, it } from "vitest";
import { checkPresenceLocation } from "@/lib/geofence";
import { filterOccupants, residentAccountType, type Occupant } from "@/lib/occupancy";

const now = 1_800_000_000_000;
const station = { latitude: 0, longitude: 0 };
const position = (meters: number) => ({
  latitude: (meters / 6_371_000) * (180 / Math.PI),
  longitude: 0,
  accuracyMeters: 10,
  timestampMs: now,
});

describe("100-meter presence boundary", () => {
  it.each([[50, "within"], [100, "within"], [100.001, "outside"]] as const)(
    "checks %s m against the server reference",
    (meters, status) => {
      expect(checkPresenceLocation(position(meters), station, now)).toMatchObject({ status, distanceMeters: meters });
    },
  );

  it("blocks missing, inaccurate, stale, future, and unconfigured readings", () => {
    expect(checkPresenceLocation(null, station, now).status).toBe("unavailable");
    expect(checkPresenceLocation({ ...position(50), accuracyMeters: 51 }, station, now).status).toBe("inaccurate");
    expect(checkPresenceLocation({ ...position(50), timestampMs: now - 30_001 }, station, now).status).toBe("stale");
    expect(checkPresenceLocation({ ...position(50), timestampMs: now + 10_000 }, station, now).status).toBe("stale");
    expect(checkPresenceLocation(position(50), null, now).status).toBe("unconfigured");
  });
});

it("filters active occupants by name, ID, type, building, and unit", () => {
  const base = { checkInAt: "2026-12-15T00:00:00Z", checkInMethod: "Guard assisted" };
  const rows: Occupant[] = [
    { ...base, id: "1", personCode: "R001", fullName: "Ana Cruz", accountType: residentAccountType("Registered Owner"), buildingNo: "2", unitNo: "101" },
    { ...base, id: "2", personCode: "R002", fullName: "Ben Cruz", accountType: residentAccountType("Sibling"), buildingNo: "1", unitNo: "101" },
    { ...base, id: "3", personCode: "G001", fullName: "Maria Santos", accountType: "Guest", buildingNo: "2", unitNo: "102" },
  ];
  const empty = { search: "", type: "", building: "", unit: "" };
  expect(filterOccupants(rows, { ...empty, search: "ana" })).toEqual([rows[0]]);
  expect(filterOccupants(rows, { ...empty, search: "r002" })).toEqual([rows[1]]);
  expect(filterOccupants(rows, { ...empty, building: "2", unit: "101" })).toEqual([rows[0]]);
  for (const row of rows) expect(filterOccupants(rows, { ...empty, type: row.accountType })).toEqual([row]);
});
