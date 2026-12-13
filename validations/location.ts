import { z } from "zod";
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
  allowedRadiusMeters: z.coerce.number().int().min(5).max(5000).default(50),
  allowedTransactionType: transactionTypeSchema.default("both"),
});

export const updateLocationSchema = createLocationSchema.partial().extend({
  status: z.enum(["active", "inactive"]).optional(),
});

const guardCoordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().positive().optional().nullable(),
  timestampMs: z.number().int().positive().optional(),
});

export const guardCheckInOutSchema = z.discriminatedUnion("subject", [
  z.object({
    subject: z.literal("resident"),
    action: z.enum(["check_in", "check_out"]),
    residentId: uuidSchema,
    coordinates: guardCoordinatesSchema,
    reason: optionalTextSchema(200),
  }),
  z.object({
    subject: z.literal("guest_existing"),
    action: z.enum(["check_in", "check_out"]),
    guestVisitId: uuidSchema,
    coordinates: guardCoordinatesSchema,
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
    reason: optionalTextSchema(200),
  }),
]);

export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type GuardCheckInOutInput = z.infer<typeof guardCheckInOutSchema>;
