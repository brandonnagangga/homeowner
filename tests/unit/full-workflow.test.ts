import { beforeEach, describe, expect, it } from "vitest";
import { PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import { getPreviewStore, resetPreviewStore } from "@/lib/dev-preview-store";
import {
  calculateHaversineDistanceKm,
  evaluateReferenceDistance,
  formatDistanceKm,
} from "@/lib/geo";
import {
  getGuardConsoleData,
  processGuardCheckInOrOut,
} from "@/services/checkin.service";
import { registerGuestVisit } from "@/services/guest.service";
import {
  addHomeownerPet,
  addHomeownerVehicle,
  createHomeownerHouseholdResident,
  ensurePreviewHomeownerSeed,
  processHomeownerSelfCheckInOut,
  registerHomeownerGuestVisit,
} from "@/services/homeowner-portal.service";
import { createLocation, updateLocation } from "@/services/location.service";
import { getHostPresence, listCurrentOccupants } from "@/services/occupancy.service";
import {
  deleteExportedBatchLogs,
  generateWeeklyExcelExport,
  getLogbookOverview,
  importHistoricalExcelWorkbook,
} from "@/services/logbook.service";
import {
  assignUnitOwner,
  createBuilding,
  createHomeowner,
  createUnit,
} from "@/services/property.service";
import { createResident } from "@/services/resident.service";
import {
  recoverPasswordSchema,
  registerHomeownerSchema,
  resetPasswordSchema,
  verifyEmailOtpSchema,
} from "@/validations/auth";

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  resetPreviewStore();
});

describe("Non-restrictive Haversine distance monitoring (km)", () => {
  it("calculates km distance near and far, and records null when unavailable", () => {
    const ref = { latitude: 14.5995, longitude: 120.9842 };

    expect(calculateHaversineDistanceKm(ref, ref)).toBe(0);
    expect(formatDistanceKm(2.4)).toBe("2.40 km");
    expect(formatDistanceKm(null)).toBe("Location unavailable");

    const near = evaluateReferenceDistance(
      { latitude: 14.5996, longitude: 120.9842, accuracyMeters: 12 },
      ref,
    );
    expect(near.availability).toBe("available");
    expect(near.distanceKm).not.toBeNull();
    expect(near.distanceKm!).toBeLessThan(0.1);

    const far = evaluateReferenceDistance(
      { latitude: 14.621, longitude: 120.9842, accuracyMeters: 18 },
      ref,
    );
    expect(far.availability).toBe("available");
    expect(far.distanceKm!).toBeGreaterThan(2.0);
    expect(far.formattedDistance).toMatch(/^\d+\.\d{2} km$/);

    const unavailable = evaluateReferenceDistance(null, ref);
    expect(unavailable.availability).toBe("unavailable");
    expect(unavailable.distanceKm).toBeNull();
    expect(unavailable.formattedDistance).toBe("Location unavailable");
  });
});

describe("Direct homeowner registration, 6-digit OTP, and password recovery schemas", () => {
  it("validates direct registration without an invitation code and allows any valid email", () => {
    const ok = registerHomeownerSchema.safeParse({
      email: "resident@customdomain.org",
      password: "Password123!",
      confirmPassword: "Password123!",
      acceptPrivacy: true,
    });
    expect(ok.success).toBe(true);

    const noPrivacy = registerHomeownerSchema.safeParse({
      email: "resident@customdomain.org",
      password: "Password123!",
      confirmPassword: "Password123!",
      acceptPrivacy: false,
    });
    expect(noPrivacy.success).toBe(false);

    const mismatch = registerHomeownerSchema.safeParse({
      email: "resident@customdomain.org",
      password: "Password123!",
      confirmPassword: "DifferentPassword!",
      acceptPrivacy: true,
    });
    expect(mismatch.success).toBe(false);
  });

  it("validates 6-to-8 digit numeric email verification codes and password recovery", () => {
    expect(
      verifyEmailOtpSchema.safeParse({
        email: "resident@example.com",
        token: "123456",
      }).success,
    ).toBe(true);

    expect(
      verifyEmailOtpSchema.safeParse({
        email: "resident@example.com",
        token: "12345678",
      }).success,
    ).toBe(true);

    expect(
      verifyEmailOtpSchema.safeParse({
        email: "resident@example.com",
        token: "12345",
      }).success,
    ).toBe(false);

    expect(
      verifyEmailOtpSchema.safeParse({
        email: "resident@example.com",
        token: "12AB56",
      }).success,
    ).toBe(false);

    expect(
      recoverPasswordSchema.safeParse({ email: "resident@example.com" })
        .success,
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        password: "NewPassword123!",
        confirmPassword: "NewPassword123!",
      }).success,
    ).toBe(true);
  });
});

describe("Homeowner group check-in/out, pets, transport snapshots, ownership isolation, and export/import", () => {
  it("supports group check-in, independent checkout, pets, transport snapshots, geofencing, and export/import", async () => {
    ensurePreviewHomeownerSeed();
    const store = getPreviewStore();
    const unitId = store.unitOwners.find(
      (uo) => uo.homeowner_id === PREVIEW_HOMEOWNER_ID && uo.is_current,
    )!.unit_id;

    // Add a second household resident, two pets, and a registered vehicle
    const spouse = await createHomeownerHouseholdResident({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      input: {
        unitId,
        relationshipToOwner: "Spouse",
        firstName: "Maria",
        lastName: "Dela Cruz",
        emergencyFirstName: "Juan",
        emergencyLastName: "Dela Cruz",
        emergencyContactNumber: "09171234567",
        emergencyRelationship: "Spouse",
      },
      actorEmail: "homeowner.preview@local.test",
    });

    const primary = store.residents.find(
      (r) => r.homeowner_id === PREVIEW_HOMEOWNER_ID && r.id !== spouse.id,
    )!;

    const maxPet = await addHomeownerPet({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      unitId,
      petName: "Max",
      petType: "Dog",
      breed: "Beagle",
    });
    await addHomeownerPet({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      unitId,
      petName: "Milo",
      petType: "Cat",
    });

    const vios = await addHomeownerVehicle({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      unitId,
      vehicleType: "Car",
      plateNumber: "ABC 1234",
      makeModel: "Toyota Vios",
      color: "Silver",
    });

    // 0. Location turned off / denied -> BLOCKED for homeowner self-service
    await expect(
      processHomeownerSelfCheckInOut({
        homeownerId: PREVIEW_HOMEOWNER_ID,
        residentIds: [primary.id],
        transportMode: "walking",
        action: "check_in",
        coordinates: null,
        actorEmail: "homeowner.preview@local.test",
      }),
    ).rejects.toThrow("We cannot detect your location.");

    // 1. Group Check-In: homeowner + spouse + Max (only selected pet) + Registered Vehicle
    //    With near GPS coordinates at reference location
    const groupIn = await processHomeownerSelfCheckInOut({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      residentIds: [primary.id, spouse.id],
      petIds: [maxPet.id],
      transportMode: "registered_vehicle",
      vehicleId: vios.id,
      action: "check_in",
      coordinates: { latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10, timestampMs: Date.now() },
      actorEmail: "homeowner.preview@local.test",
    });

    expect(groupIn.residentIds).toEqual([primary.id, spouse.id]);
    expect(groupIn.locationAvailability).toBe("available");
    expect(groupIn.isFarAway).toBe(false);
    expect(groupIn.groupId).toBeTruthy();

    // Verify SEPARATE logbook rows were created with shared check_in_group_id
    const primaryLog = store.residentLogs.find(
      (l) => l.resident_id === primary.id && l.entry_status === "checked_in",
    );
    const spouseLog = store.residentLogs.find(
      (l) => l.resident_id === spouse.id && l.entry_status === "checked_in",
    );
    expect(primaryLog).toBeDefined();
    expect(spouseLog).toBeDefined();
    expect(primaryLog!.id).not.toBe(spouseLog!.id);
    expect(primaryLog!.check_in_group_id).toBe(groupIn.groupId);
    expect(spouseLog!.check_in_group_id).toBe(groupIn.groupId);
    expect(primaryLog!.check_in_transport_mode).toBe("registered_vehicle");
    expect(primaryLog!.snapshot_check_in_vehicle_name).toBe("Toyota Vios");
    expect(primaryLog!.snapshot_check_in_plate_number).toBe("ABC 1234");
    const { residentLogs } = await getLogbookOverview();
    expect(residentLogs).toEqual(expect.arrayContaining([
      expect.objectContaining({ resident_id: primary.id, personType: "Homeowner" }),
      expect.objectContaining({ resident_id: spouse.id, personType: "Resident" }),
    ]));

    // Verify ONLY the selected pet (Max) was linked — not Milo
    const linkedPets = store.residentLogPets.filter(
      (lp) => lp.resident_log_id === primaryLog!.id,
    );
    expect(linkedPets).toHaveLength(1);
    expect(linkedPets[0].snapshot_pet_name).toBe("Max");

    // Edit the vehicle plate later — historical snapshot must NOT change
    const vehicleRow = store.homeownerVehicles.find((v) => v.id === vios.id)!;
    vehicleRow.plate_number = "XYZ 9999";
    expect(primaryLog!.snapshot_check_in_plate_number).toBe("ABC 1234");

    // Duplicate check-in must be prevented
    await expect(
      processHomeownerSelfCheckInOut({
        homeownerId: PREVIEW_HOMEOWNER_ID,
        residentIds: [primary.id],
        transportMode: "walking",
        action: "check_in",
        coordinates: { latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10, timestampMs: Date.now() },
        actorEmail: "homeowner.preview@local.test",
      }),
    ).rejects.toThrow("already checked in");

    // 2. Reject a checkout outside the site before recording the nearby checkout.
    //    Spouse must REMAIN checked in!
    await expect(processHomeownerSelfCheckInOut({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      residentIds: [primary.id],
      action: "check_out",
      coordinates: { latitude: 14.6085, longitude: 120.9842, accuracyMeters: 12, timestampMs: Date.now() },
      actorEmail: "homeowner.preview@local.test",
    })).rejects.toThrow("outside the 100-meter");
    expect(primaryLog!.entry_status).toBe("checked_in");
    const primaryOut = await processHomeownerSelfCheckInOut({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      residentIds: [primary.id],
      transportMode: "public_transport",
      action: "check_out",
      coordinates: { latitude: 14.59995, longitude: 120.9842, accuracyMeters: 12, timestampMs: Date.now() },
      actorEmail: "homeowner.preview@local.test",
    });
    expect(primaryOut.isFarAway).toBe(false);
    expect(primaryOut.locationAvailability).toBe("available");
    expect(primaryOut.distanceKm!).toBeCloseTo(0.05, 3);
    const recordedCheckOutKm = primaryOut.distanceKm!;

    // Confirm primary checked out with different transport mode, while spouse is STILL checked in
    expect(primaryLog!.entry_status).toBe("checked_out");
    expect(primaryLog!.check_out_transport_mode).toBe("public_transport");
    expect(primaryLog!.snapshot_check_in_plate_number).toBe("ABC 1234");
    expect(spouseLog!.entry_status).toBe("checked_in");

    // Spouse checks out separately via Walking (with GPS coordinates)
    await processHomeownerSelfCheckInOut({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      residentIds: [spouse.id],
      transportMode: "walking",
      action: "check_out",
      coordinates: { latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10, timestampMs: Date.now() },
      actorEmail: "homeowner.preview@local.test",
    });
    expect(spouseLog!.entry_status).toBe("checked_out");
    expect(spouseLog!.check_out_transport_mode).toBe("walking");

    // 3. Ownership isolation: another homeowner's unit cannot be accessed
    const otherBldg = await createBuilding({ buildingNo: "9" });
    const otherUnit = await createUnit({
      buildingId: otherBldg.id,
      unitNo: "999",
    });
    const otherOwner = await createHomeowner({
      firstName: "Other",
      lastName: "Owner",
    });
    await assignUnitOwner({
      unitId: otherUnit.id,
      homeownerId: otherOwner.id,
    });
    const { resident: otherResident } = await createResident(
      {
        relationshipToOwner: "Owner",
        firstName: "Other",
        lastName: "Owner",
        emergencyFirstName: "Ref",
        emergencyLastName: "Contact",
        emergencyContactNumber: "09179999999",
        emergencyRelationship: "Sibling",
        unitId: otherUnit.id,
        homeownerId: otherOwner.id,
      },
      "admin@local.test",
    );

    await expect(
      createHomeownerHouseholdResident({
        homeownerId: PREVIEW_HOMEOWNER_ID,
        input: {
          unitId: otherUnit.id,
          relationshipToOwner: "Spouse",
          firstName: "Unauthorized",
          lastName: "Member",
          emergencyFirstName: "Test",
          emergencyLastName: "Contact",
          emergencyContactNumber: "09170000000",
          emergencyRelationship: "Spouse",
        },
        actorEmail: "homeowner.preview@local.test",
      }),
    ).rejects.toThrow("Access not allowed.");

    await expect(
      registerHomeownerGuestVisit({
        homeownerId: PREVIEW_HOMEOWNER_ID,
        input: {
          firstName: "Blocked",
          lastName: "Guest",
          hostResidentId: otherResident.id,
          purposeOfVisit: "Personal Visit",
          expectedVisitDate: new Date().toISOString().slice(0, 10),
          validityHours: 6,
        },
        actorEmail: "homeowner.preview@local.test",
      }),
    ).rejects.toThrow("Access not allowed.");

    // 4. Weekly Excel Export -> Safe Deletion -> Change Reference Location -> Historical Import
    const today = new Date().toISOString().slice(0, 10);
    const exp = await generateWeeklyExcelExport({
      startDate: today,
      endDate: today,
      scope: "both",
      actorEmail: "admin@local.test",
    });
    expect(exp.residentCount).toBe(2);

    const del = await deleteExportedBatchLogs(exp.batchId, "admin@local.test");
    expect(del.deletedCount).toBe(2);

    // Move reference location to prove historical distance is NOT recalculated
    const newLoc = await createLocation(
      {
        name: "Moved Gate",
        latitude: 15.0,
        longitude: 121.5,
        allowedRadiusMeters: 50,
        allowedTransactionType: "both",
      },
      "admin@local.test",
    );
    await updateLocation(newLoc.id, { name: "Moved Gate 2" }, "admin@local.test");

    const imp = await importHistoricalExcelWorkbook({
      fileName: exp.fileName,
      buffer: exp.buffer,
      actorEmail: "admin@local.test",
    });
    expect(imp.importedCount).toBe(2);

    const overview = await getLogbookOverview();
    expect(overview.historicalResidentLogs).toHaveLength(2);
    expect(overview.historicalResidentLogs).toEqual(expect.arrayContaining([
      expect.objectContaining({ original_record_id: primaryLog!.id, personType: "Homeowner" }),
      expect.objectContaining({ original_record_id: spouseLog!.id, personType: "Resident" }),
    ]));
    const importedPrimary = overview.historicalResidentLogs.find(
      (h) => h.original_record_id === primaryLog!.id,
    )!;
    expect(importedPrimary.check_in_group_id).toBe(groupIn.groupId);
    expect(importedPrimary.check_in_transport_mode).toBe("registered_vehicle");
    expect(importedPrimary.check_in_vehicle_summary).toBe(
      "Toyota Vios — ABC 1234",
    );
    expect(importedPrimary.check_out_transport_mode).toBe("public_transport");
    expect(importedPrimary.accompanying_pets_summary).toContain("Max (Dog)");
    expect(importedPrimary.check_out_distance_km).toBeCloseTo(
      recordedCheckOutKm,
      4,
    );
  });

  it("records guard location and keeps residents, guests, and host presence separate", async () => {
    const b1 = await createBuilding({ buildingNo: "2" });
    const u1 = await createUnit({ buildingId: b1.id, unitNo: "101" });
    const owner = await createHomeowner({ firstName: "Ana", lastName: "Cruz" });
    await assignUnitOwner({ unitId: u1.id, homeownerId: owner.id });

    const { resident: ana } = await createResident(
      {
        relationshipToOwner: "Owner",
        firstName: "Ana",
        lastName: "Cruz",
        emergencyFirstName: "Ben",
        emergencyLastName: "Cruz",
        emergencyContactNumber: "09171112222",
        emergencyRelationship: "Brother",
        unitId: u1.id,
        homeownerId: owner.id,
      },
      "admin@local.test",
    );
    const { resident: ben } = await createResident(
      {
        relationshipToOwner: "Sibling",
        firstName: "Ben",
        lastName: "Cruz",
        emergencyFirstName: "Ana",
        emergencyLastName: "Cruz",
        emergencyContactNumber: "09171112223",
        emergencyRelationship: "Sister",
        unitId: u1.id,
        homeownerId: owner.id,
      },
      "admin@local.test",
    );

    const guard = {
      id: "00000000-0000-0000-0000-000000000001",
      email: "guard@local.test",
      fullName: "Guard Mario",
    };

    await createLocation({
      name: "Guard Station", latitude: 14.5995, longitude: 120.9842,
      allowedRadiusMeters: 100, allowedTransactionType: "both",
    }, guard.email);
    const reading = () => ({ latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10, timestampMs: Date.now() });
    expect((await getHostPresence(ana.id)).status).toBe("no_active");

    // Guard records a group check-in for Ana and Ben.
    const resIn = await processGuardCheckInOrOut(
      {
        subject: "resident",
        action: "check_in",
        residentId: ana.id,
        residentIds: [ana.id, ben.id],
        coordinates: reading(),
        transportMode: "other",
        transportOther: "Tricycle",
      },
      guard,
    );
    expect(resIn.recordingMethod).toBe("guard_assisted");
    expect(resIn.recordedByName).toBe("Guard Mario");
    expect(resIn.residentIds).toEqual([ana.id, ben.id]);
    expect(resIn.groupId).toBeTruthy();
    expect((await getHostPresence(ana.id)).status).toBe("inside");
    expect((await listCurrentOccupants()).map(row => row.fullName)).toEqual(expect.arrayContaining(["Ana Cruz", "Ben Cruz"]));

    // Duplicate resident check-in is blocked
    await expect(
      processGuardCheckInOrOut(
        {
          subject: "resident",
          action: "check_in",
          residentId: ana.id,
          coordinates: reading(),
        },
        guard,
      ),
    ).rejects.toThrow("This resident is already checked in.");

    // Guard checks out Ana alone; Ben stays checked in
    const resOut = await processGuardCheckInOrOut(
      {
        subject: "resident",
        action: "check_out",
        residentId: ana.id,
        coordinates: reading(),
        transportMode: "walking",
      },
      guard,
    );
    expect(resOut.action).toBe("check_out");
    expect(await getHostPresence(ana.id)).toMatchObject({ status: "checked_out", checkOutAt: resOut.recordedAt });
    expect((await listCurrentOccupants()).map(row => row.fullName)).not.toContain("Ana Cruz");

    // Guard registers & checks in a guest directly (auto-retrieves building & unit)
    const gIn = await processGuardCheckInOrOut(
      {
        subject: "guest_new_checkin",
        action: "check_in",
        firstName: "Carlo",
        lastName: "Reyes",
        hostResidentId: ana.id,
        purposeOfVisit: "Delivery",
        coordinates: reading(),
      },
      guard,
    );
    expect(gIn.personType).toBe("Guest");
    expect(gIn.buildingNo).toBe("2");
    expect(gIn.unitNo).toBe("101");
    expect(gIn.hostResidentName).toBe("Ana Cruz");

    // Guard searches active guest and checks them out
    const consoleData = await getGuardConsoleData();
    const activeVisit = consoleData.guestVisits.find(
      (v) => v.guestName === "Carlo Reyes" && v.entryStatus === "checked_in",
    );
    expect(activeVisit).toBeDefined();

    const gOut = await processGuardCheckInOrOut(
      {
        subject: "guest_existing",
        action: "check_out",
        guestVisitId: activeVisit!.visitId,
        coordinates: reading(),
      },
      guard,
    );
    expect(gOut.action).toBe("check_out");

    // Pre-registered guest visit can also be checked in by guard
    const { visit: preReg } = await registerGuestVisit(
      {
        firstName: "Elena",
        lastName: "Gomez",
        hostResidentId: ana.id,
        purposeOfVisit: "Family Visit",
        expectedVisitDate: new Date().toISOString().slice(0, 10),
        validityHours: 8,
      },
      "staff@local.test",
    );
    const preIn = await processGuardCheckInOrOut(
      {
        subject: "guest_existing",
        action: "check_in",
        guestVisitId: preReg.id,
        coordinates: reading(),
      },
      guard,
    );
    expect(preIn.personName).toBe("Elena Gomez");

    // Verify logbook recorded Guard-Assisted method, guard name, and NO guard GPS coordinates
    const overview = await getLogbookOverview();
    const anaLog = overview.residentLogs.find((l) => l.resident_id === ana.id);
    const benLog = overview.residentLogs.find((l) => l.resident_id === ben.id);
    expect(anaLog?.recording_method).toBe("guard_assisted");
    expect(anaLog?.recorded_by_name).toBe("Guard Mario");
    expect(anaLog?.check_in_group_id).toBe(benLog?.check_in_group_id);
    expect(anaLog?.check_in_latitude).toBeNull();
    expect(anaLog?.check_out_latitude).toBeNull();
    expect(anaLog?.check_in_location_availability).toBe("available");
    expect(anaLog?.check_out_recorded_by_name).toBe("Guard Mario");
    expect(anaLog?.entry_status).toBe("checked_out");
    expect(benLog?.entry_status).toBe("checked_in");
  });
});
