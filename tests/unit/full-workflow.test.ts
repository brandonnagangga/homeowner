import { beforeEach, describe, expect, it } from "vitest";
import { PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import { resetPreviewStore } from "@/lib/dev-preview-store";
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
  createHomeownerHouseholdResident,
  ensurePreviewHomeownerSeed,
  processHomeownerSelfCheckInOut,
  registerHomeownerGuestVisit,
} from "@/services/homeowner-portal.service";
import {
  consumeInvitationCode,
  createHomeownerInvitation,
  verifyInvitationCode,
} from "@/services/invitation.service";
import { createLocation, updateLocation } from "@/services/location.service";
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
import { registerHomeownerAccount } from "@/services/registration.service";
import { createResident } from "@/services/resident.service";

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

    // Near reference location
    const near = evaluateReferenceDistance(
      { latitude: 14.5996, longitude: 120.9842, accuracyMeters: 12 },
      ref,
    );
    expect(near.availability).toBe("available");
    expect(near.distanceKm).not.toBeNull();
    expect(near.distanceKm!).toBeLessThan(0.1);

    // Far from reference location (still allowed!)
    const far = evaluateReferenceDistance(
      { latitude: 14.621, longitude: 120.9842, accuracyMeters: 18 },
      ref,
    );
    expect(far.availability).toBe("available");
    expect(far.distanceKm!).toBeGreaterThan(2.0);
    expect(far.formattedDistance).toMatch(/^\d+\.\d{2} km$/);

    // Unavailable location (no false distance!)
    const unavailable = evaluateReferenceDistance(null, ref);
    expect(unavailable.availability).toBe("unavailable");
    expect(unavailable.distanceKm).toBeNull();
    expect(unavailable.formattedDistance).toBe("Location unavailable");
  });
});

describe("Invitation-based instant homeowner account creation", () => {
  it("enforces single-use invitation codes and creates approved accounts ready for setup", async () => {
    const b1 = await createBuilding({ buildingNo: "1" });
    const u1 = await createUnit({ buildingId: b1.id, unitNo: "305" });

    const invite = await createHomeownerInvitation({
      firstName: "Maria",
      lastName: "Santos",
      buildingNo: "1",
      unitNo: "305",
      unitId: u1.id,
      actorEmail: "admin@local.test",
    });

    const verified = await verifyInvitationCode(invite.invitation_code);
    expect(verified.homeownerFullName).toBe("Maria Santos");
    expect(verified.buildingNo).toBe("1");
    expect(verified.unitNo).toBe("305");

    const reg = await registerHomeownerAccount({
      invitationCode: invite.invitation_code,
      firstName: "Maria",
      lastName: "Santos",
      email: "maria@example.com",
      requestedBuildingNo: "1",
      requestedUnitNo: "305",
      password: "securepassword123",
      confirmPassword: "securepassword123",
    });
    expect(reg.approvalStatus).toBe("approved");
    expect(reg.onboardingCompleted).toBe(false);
    expect(reg.homeownerId).toBeTruthy();

    await consumeInvitationCode(invite.invitation_code, "maria@example.com");

    // Reusing the same invitation code must fail
    await expect(verifyInvitationCode(invite.invitation_code)).rejects.toThrow(
      "This invitation code has already been used.",
    );
  });
});

describe("Homeowner self-service check-in/out, ownership isolation, and distance preservation", () => {
  it("blocks self-service when location is off, reports far-away distance from set location, isolates ownership, and preserves historical km distances", async () => {
    ensurePreviewHomeownerSeed();

    // Location turned off / denied -> BLOCKED for self-service check-in
    await expect(
      processHomeownerSelfCheckInOut({
        homeownerId: PREVIEW_HOMEOWNER_ID,
        action: "check_in",
        coordinates: null,
        actorEmail: "homeowner.preview@local.test",
      }),
    ).rejects.toThrow("Turn on location access to check in or check out.");

    // Check-in far away (2+ km) -> ALLOWED with far-away message
    const farIn = await processHomeownerSelfCheckInOut({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      action: "check_in",
      coordinates: { latitude: 14.621, longitude: 120.9842, accuracyMeters: 15 },
      actorEmail: "homeowner.preview@local.test",
    });
    expect(farIn.message).toContain("Check-in successful.");
    expect(farIn.isFarAway).toBe(true);
    expect(farIn.distanceSummary).toContain("far away from");
    expect(farIn.distanceKm!).toBeGreaterThan(2.0);
    const recordedCheckInKm = farIn.distanceKm!;

    // Duplicate check-in must be prevented
    await expect(
      processHomeownerSelfCheckInOut({
        homeownerId: PREVIEW_HOMEOWNER_ID,
        action: "check_in",
        coordinates: { latitude: 14.621, longitude: 120.9842, accuracyMeters: 15 },
        actorEmail: "homeowner.preview@local.test",
      }),
    ).rejects.toThrow("You have already checked in.");

    // Location turned off / denied -> BLOCKED for self-service check-out too
    await expect(
      processHomeownerSelfCheckInOut({
        homeownerId: PREVIEW_HOMEOWNER_ID,
        action: "check_out",
        coordinates: null,
        actorEmail: "homeowner.preview@local.test",
      }),
    ).rejects.toThrow("Turn on location access to check in or check out.");

    // Check-out ~1 km away from reference location -> ALLOWED and reports far away from set location
    const farOut = await processHomeownerSelfCheckInOut({
      homeownerId: PREVIEW_HOMEOWNER_ID,
      action: "check_out",
      coordinates: { latitude: 14.6085, longitude: 120.9842, accuracyMeters: 12 },
      actorEmail: "homeowner.preview@local.test",
    });
    expect(farOut.message).toContain("Check-out successful.");
    expect(farOut.isFarAway).toBe(true);
    expect(farOut.distanceSummary).toMatch(/^\d+\.\d{2} km far away from /);
    expect(farOut.locationAvailability).toBe("available");
    expect(farOut.distanceKm!).toBeCloseTo(1.0, 1);
    const recordedCheckOutKm = farOut.distanceKm!;

    // Ownership isolation: another homeowner's unit cannot be accessed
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

    // Weekly Excel Export -> Safe Deletion -> Change Reference Location -> Historical Import
    const today = new Date().toISOString().slice(0, 10);
    const exp = await generateWeeklyExcelExport({
      startDate: today,
      endDate: today,
      scope: "both",
      actorEmail: "admin@local.test",
    });
    expect(exp.residentCount).toBe(1);

    const del = await deleteExportedBatchLogs(exp.batchId, "admin@local.test");
    expect(del.deletedCount).toBe(1);

    // Move the reference location far away to prove historical distance is NOT recalculated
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
    expect(imp.importedCount).toBe(1);

    const overview = await getLogbookOverview();
    expect(overview.historicalResidentLogs).toHaveLength(1);
    expect(overview.historicalResidentLogs[0].check_in_distance_km).toBeCloseTo(
      recordedCheckInKm,
      4,
    );
    expect(overview.historicalResidentLogs[0].check_out_distance_km).toBeCloseTo(
      recordedCheckOutKm,
      4,
    );
    expect(
      overview.historicalResidentLogs[0].check_out_location_availability,
    ).toBe("available");
  });

  it("supports guard-assisted resident and guest check-in/out without QR codes or guard GPS", async () => {
    const b1 = await createBuilding({ buildingNo: "2" });
    const u1 = await createUnit({ buildingId: b1.id, unitNo: "101" });
    const owner = await createHomeowner({ firstName: "Ana", lastName: "Cruz" });
    await assignUnitOwner({ unitId: u1.id, homeownerId: owner.id });

    const { resident } = await createResident(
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

    const guard = {
      id: "00000000-0000-0000-0000-000000000001",
      email: "guard@local.test",
      fullName: "Guard Mario",
    };

    const guardCoords = {
      latitude: 14.5995,
      longitude: 120.9842,
      accuracyMeters: 10,
      timestampMs: Date.now(),
    };

    // Guard checks in a resident without a phone (requires guard device location)
    const resIn = await processGuardCheckInOrOut(
      {
        subject: "resident",
        action: "check_in",
        residentId: resident.id,
        coordinates: guardCoords,
      },
      guard,
    );
    expect(resIn.recordingMethod).toBe("guard_assisted");
    expect(resIn.recordedByName).toBe("Guard Mario");
    expect(resIn.buildingNo).toBe("2");
    expect(resIn.unitNo).toBe("101");

    // Duplicate resident check-in is blocked
    await expect(
      processGuardCheckInOrOut(
        {
          subject: "resident",
          action: "check_in",
          residentId: resident.id,
          coordinates: guardCoords,
        },
        guard,
      ),
    ).rejects.toThrow("This resident is already checked in.");

    // Guard checks out the resident
    const resOut = await processGuardCheckInOrOut(
      {
        subject: "resident",
        action: "check_out",
        residentId: resident.id,
        coordinates: guardCoords,
      },
      guard,
    );
    expect(resOut.action).toBe("check_out");

    // Guard registers & checks in a guest directly (auto-retrieves building & unit)
    const gIn = await processGuardCheckInOrOut(
      {
        subject: "guest_new_checkin",
        action: "check_in",
        firstName: "Carlo",
        lastName: "Reyes",
        hostResidentId: resident.id,
        purposeOfVisit: "Delivery",
        coordinates: guardCoords,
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
        coordinates: guardCoords,
      },
      guard,
    );
    expect(gOut.action).toBe("check_out");

    // Pre-registered guest visit can also be checked in by guard
    const { visit: preReg } = await registerGuestVisit(
      {
        firstName: "Elena",
        lastName: "Gomez",
        hostResidentId: resident.id,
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
        coordinates: guardCoords,
      },
      guard,
    );
    expect(preIn.personName).toBe("Elena Gomez");

    // Verify logbook recorded Guard-Assisted method, guard name, and recorded location/distance
    const overview = await getLogbookOverview();
    const resLog = overview.residentLogs.find(
      (l) => l.resident_id === resident.id,
    );
    expect(resLog?.recording_method).toBe("guard_assisted");
    expect(resLog?.recorded_by_name).toBe("Guard Mario");
    expect(resLog?.check_in_latitude).toBeCloseTo(14.5995, 4);
    expect(resLog?.check_out_latitude).toBeCloseTo(14.5995, 4);
    expect(resLog?.check_in_location_availability).toBe("available");
    expect(resLog?.check_out_location_availability).toBe("available");
  });
});
