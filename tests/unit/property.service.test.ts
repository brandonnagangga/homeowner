import { beforeEach, describe, expect, it } from "vitest";
import { resetPreviewStore } from "@/lib/dev-preview-store";
import {
  assignUnitOwner,
  createBuilding,
  createHomeowner,
  createUnit,
  getUnitDetails,
  listBuildings,
  listHomeowners,
  listUnits,
  ServiceError,
  updateBuilding,
} from "@/services/property.service";
import {
  createBuildingSchema,
  createHomeownerSchema,
  createUnitSchema,
} from "@/validations/property";

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  resetPreviewStore();
});

describe("Phase 5 property & homeowner service", () => {
  it("creates buildings and rejects duplicate building numbers", async () => {
    const b1 = await createBuilding({
      buildingNo: "1",
      buildingName: "Mahogany Tower",
      description: "Main wing",
    });

    expect(b1.building_code).toBe("BLDG-0001");
    expect(b1.building_no).toBe("1");

    await expect(
      createBuilding({ buildingNo: "1", buildingName: "Duplicate" }),
    ).rejects.toThrow(ServiceError);

    const archived = await updateBuilding(b1.id, { status: "archived" });
    expect(archived.status).toBe("archived");

    const all = await listBuildings();
    expect(all).toHaveLength(1);
  });

  it("prevents duplicate unit numbers in the same building but allows them in different buildings", async () => {
    const b1 = await createBuilding({ buildingNo: "1" });
    const b2 = await createBuilding({ buildingNo: "2" });

    const u1 = await createUnit({ buildingId: b1.id, unitNo: "204" });
    expect(u1.unit_code).toBe("UNIT-0001");

    // Duplicate in same building must fail
    await expect(
      createUnit({ buildingId: b1.id, unitNo: "204" }),
    ).rejects.toThrow("Unit number already exists in this building.");

    // Same unit number in different building must succeed
    const u2 = await createUnit({ buildingId: b2.id, unitNo: "204" });
    expect(u2.building_id).toBe(b2.id);

    const units = await listUnits();
    expect(units).toHaveLength(2);
  });

  it("supports one homeowner owning multiple units and preserves ownership history on transfer", async () => {
    const b1 = await createBuilding({ buildingNo: "1" });
    const u1 = await createUnit({ buildingId: b1.id, unitNo: "101" });
    const u2 = await createUnit({ buildingId: b1.id, unitNo: "102" });

    const ownerA = await createHomeowner({
      lastName: "Dela Cruz",
      firstName: "Juan",
      middleName: "Santos",
      mobileNumber: "09171234567",
      email: "juan@example.com",
    });

    const ownerB = await createHomeowner({
      lastName: "Reyes",
      firstName: "Maria",
    });

    // Assign both units to Owner A
    await assignUnitOwner({
      unitId: u1.id,
      homeownerId: ownerA.id,
      ownershipStartDate: "2025-01-01",
    });
    await assignUnitOwner({
      unitId: u2.id,
      homeownerId: ownerA.id,
      ownershipStartDate: "2025-01-01",
    });

    let homeowners = await listHomeowners();
    const loadedA = homeowners.find((h) => h.id === ownerA.id);
    expect(loadedA?.units).toHaveLength(2);

    // Transfer Unit 101 to Owner B — must preserve Owner A in ownership history
    await assignUnitOwner({
      unitId: u1.id,
      homeownerId: ownerB.id,
      ownershipStartDate: "2026-06-01",
    });

    const details = await getUnitDetails(u1.id);
    expect(details?.currentOwner?.homeownerId).toBe(ownerB.id);
    expect(details?.ownershipHistory).toHaveLength(2);
    expect(details?.ownershipHistory.some((h) => h.homeownerId === ownerA.id && !h.isCurrent)).toBe(
      true,
    );

    homeowners = await listHomeowners();
    expect(homeowners.find((h) => h.id === ownerA.id)?.units).toHaveLength(1);
    expect(homeowners.find((h) => h.id === ownerB.id)?.units).toHaveLength(1);
  });

  it("validates property and homeowner Zod schemas", () => {
    expect(createBuildingSchema.safeParse({ buildingNo: "" }).success).toBe(false);
    expect(
      createUnitSchema.safeParse({ buildingId: "not-a-uuid", unitNo: "101" })
        .success,
    ).toBe(false);
    expect(
      createHomeownerSchema.safeParse({
        lastName: "Santos",
        firstName: "Ana",
        email: "invalid-email",
      }).success,
    ).toBe(false);
  });
});
