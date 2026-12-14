import { z } from "zod";
import { PRESENCE_RADIUS_METERS } from "@/lib/geofence";
import {
  optionalPhoneDigitsSchema,
  optionalTextSchema,
  requiredTextSchema,
  uuidSchema,
} from "./common";
import { visitPurposeSchema } from "./guest";

export const transactionTypeSchema = z.enum(["check_in", "check_out", "both"]);

export const createLocationSchema = z.object({
  name: requiredTextSchema("Location Name", 120),
  description: optionalTextSchema(250),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  allowedRadiusMeters: z.coerce.number().int().min(5).max(5000).default(PRESENCE_RADIUS_METERS),
  allowedTransactionType: transactionTypeSchema.default("both"),
});

export const updateLocationSchema = createLocationSchema.partial().extend({
  status: z.enum(["active", "inactive"]).optional(),
});

const guardCoordinatesSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracyMeters: z.number().positive().optional().nullable(),
    timestampMs: z.number().int().positive().optional(),
  })
  .nullable()
  .optional();

const hostStatusSchema = z.enum(["inside", "checked_out", "no_active", "not_inside"]);

export const guardCheckInOutSchema = z
  .discriminatedUnion("subject", [
    z.object({
      subject: z.literal("resident"),
      action: z.enum(["check_in", "check_out"]),
      residentId: uuidSchema,
      residentIds: z.array(uuidSchema).min(1).max(20).optional(),
      petIds: z.array(uuidSchema).max(20).optional(),
      transportMode: z
        .enum(["registered_vehicle", "public_transport", "walking", "other"])
        .optional(),
      transportOther: optionalTextSchema(100),
      vehicleId: uuidSchema.nullable().optional(),
      coordinates: guardCoordinatesSchema,
      deviceId: z.string().uuid().optional(),
      reason: optionalTextSchema(200),
    }),
    z.object({
      subject: z.literal("guest_existing"),
      action: z.enum(["check_in", "check_out"]),
      guestVisitId: uuidSchema,
      reviewedHostStatus: hostStatusSchema.optional(),
      coordinates: guardCoordinatesSchema,
      deviceId: z.string().uuid().optional(),
      reason: optionalTextSchema(200),
    }),
    z.object({
      subject: z.literal("guest_new_checkin"),
      action: z.literal("check_in"),
      firstName: requiredTextSchema("First Name", 80),
      middleName: optionalTextSchema(80),
      lastName: requiredTextSchema("Last Name", 80),
      suffix: optionalTextSchema(20),
      mobileNumber: optionalPhoneDigitsSchema("Contact Number"),
      hostResidentId: uuidSchema,
      purposeOfVisit: visitPurposeSchema,
      purposeNotes: optionalTextSchema(250),
      coordinates: guardCoordinatesSchema,
      deviceId: z.string().uuid().optional(),
      knownGuestCode: optionalTextSchema(40),
      reviewedHostStatus: hostStatusSchema.optional(),
      reason: optionalTextSchema(200),
    }),
  ])
  .superRefine((val, ctx) => {
    if (val.subject === "resident") {
      if (val.transportMode === "registered_vehicle" && !val.vehicleId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Select a registered vehicle.",
          path: ["vehicleId"],
        });
      }
      if (val.transportMode === "other" && !val.transportOther?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Specify the mode of transport.",
          path: ["transportOther"],
        });
      }
    }
  });

export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type GuardCheckInOutInput = z.infer<typeof guardCheckInOutSchema>;
