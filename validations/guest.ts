import { z } from "zod";
import {
  optionalPhoneDigitsSchema,
  optionalTextSchema,
  requiredTextSchema,
  uuidSchema,
} from "./common";

export const visitPurposeSchema = z.enum([
  "Family Visit",
  "Personal Visit",
  "Delivery",
  "Service or Maintenance",
  "Other",
]);

export const registerGuestVisitSchema = z.object({
  existingGuestId: uuidSchema.optional().or(z.literal("")),
  firstName: requiredTextSchema("Guest First Name", 80),
  middleName: optionalTextSchema(80),
  lastName: requiredTextSchema("Guest Last Name", 80),
  suffix: optionalTextSchema(20),
  mobileNumber: optionalPhoneDigitsSchema("Contact Number"),
  hostResidentId: uuidSchema,
  purposeOfVisit: visitPurposeSchema,
  purposeNotes: optionalTextSchema(250),
  expectedVisitDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format."),
  validityHours: z.coerce.number().int().min(1).max(72).default(12),
});

export type RegisterGuestVisitInput = z.infer<typeof registerGuestVisitSchema>;

export const MAX_ACCOMPANYING_GUESTS = 5;

export const accompanyingGuestsSchema = z
  .array(registerGuestVisitSchema.pick({ firstName: true, lastName: true, mobileNumber: true }))
  .min(1, "Add at least one guest.")
  .max(MAX_ACCOMPANYING_GUESTS, `You can add up to ${MAX_ACCOMPANYING_GUESTS} guests at a time.`);

export type AccompanyingGuest = z.infer<typeof accompanyingGuestsSchema>[number];
