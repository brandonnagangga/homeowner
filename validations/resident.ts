import { z } from "zod";
import { optionalTextSchema, requiredTextSchema, uuidSchema } from "./common";
import { recordStatusSchema } from "./property";

export const createResidentSchema = z.object({
  // Tab 1 — Beneficiary Information
  relationshipToOwner: requiredTextSchema("Relationship to the Owner", 80),
  lastName: requiredTextSchema("Last Name", 80),
  firstName: requiredTextSchema("First Name", 80),
  middleName: optionalTextSchema(80),
  suffix: optionalTextSchema(20),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional()
    .or(z.literal("")),
  gender: optionalTextSchema(30),
  civilStatus: optionalTextSchema(30),
  mobileNumber: optionalTextSchema(30),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(120)
    .optional()
    .or(z.literal("")),
  companyName: optionalTextSchema(120),
  position: optionalTextSchema(100),
  workAddress: optionalTextSchema(250),

  // Tab 2 — Emergency Contact
  emergencyLastName: requiredTextSchema("Emergency Contact Last Name", 80),
  emergencyFirstName: requiredTextSchema("Emergency Contact First Name", 80),
  emergencyMiddleName: optionalTextSchema(80),
  emergencySuffix: optionalTextSchema(20),
  emergencyContactNumber: requiredTextSchema("Emergency Contact Number", 30),
  emergencyRelationship: requiredTextSchema("Emergency Contact Relationship", 60),

  // Tab 3 — Property Information
  unitId: uuidSchema,
  homeownerId: uuidSchema,
  dateAccomplished: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional()
    .or(z.literal("")),
});

export const updateResidentSchema = createResidentSchema.partial().extend({
  status: recordStatusSchema.optional(),
});

export const replaceQrPassSchema = z.object({
  reason: requiredTextSchema("Replacement Reason", 200),
});

export type CreateResidentInput = z.infer<typeof createResidentSchema>;
export type UpdateResidentInput = z.infer<typeof updateResidentSchema>;
export type ReplaceQrPassInput = z.infer<typeof replaceQrPassSchema>;
