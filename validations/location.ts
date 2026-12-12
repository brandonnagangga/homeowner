import { z } from "zod";
import { optionalTextSchema, requiredTextSchema, uuidSchema } from "./common";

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

export const checkInOutSchema = z.object({
  action: z.enum(["check_in", "check_out"]),
  locationId: uuidSchema,
  mode: z.enum(["staff_scanner_qr", "staff_manual", "self_service_qr_gps"]),
  qrToken: z.string().trim().optional(),
  manualResidentId: uuidSchema.optional(),
  manualGuestVisitId: uuidSchema.optional(),
  manualReason: optionalTextSchema(200),
  coordinates: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracyMeters: z.number().positive(),
      timestampMs: z.number().int().positive(),
    })
    .optional(),
});

export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type CheckInOutInput = z.infer<typeof checkInOutSchema>;
