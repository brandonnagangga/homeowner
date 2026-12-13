import { z } from "zod";
import {
  optionalPhoneDigitsSchema,
  optionalTextSchema,
  requiredTextSchema,
  uuidSchema,
} from "./common";

export const recordStatusSchema = z.enum(["active", "inactive", "archived"]);

export const createBuildingSchema = z.object({
  buildingNo: requiredTextSchema("Building No.", 40),
  buildingName: optionalTextSchema(120),
  description: optionalTextSchema(500),
});

export const updateBuildingSchema = z.object({
  buildingNo: requiredTextSchema("Building No.", 40).optional(),
  buildingName: optionalTextSchema(120),
  description: optionalTextSchema(500),
  status: recordStatusSchema.optional(),
});

export const createUnitSchema = z.object({
  buildingId: uuidSchema,
  unitNo: requiredTextSchema("Unit No.", 40),
});

export const updateUnitSchema = z.object({
  buildingId: uuidSchema.optional(),
  unitNo: requiredTextSchema("Unit No.", 40).optional(),
  status: recordStatusSchema.optional(),
});

export const createHomeownerSchema = z.object({
  lastName: requiredTextSchema("Last Name", 80),
  firstName: requiredTextSchema("First Name", 80),
  middleName: optionalTextSchema(80),
  suffix: optionalTextSchema(20),
  mobileNumber: optionalPhoneDigitsSchema("Mobile Number"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(120)
    .optional()
    .or(z.literal("")),
});

export const updateHomeownerSchema = z.object({
  lastName: requiredTextSchema("Last Name", 80).optional(),
  firstName: requiredTextSchema("First Name", 80).optional(),
  middleName: optionalTextSchema(80),
  suffix: optionalTextSchema(20),
  mobileNumber: optionalPhoneDigitsSchema("Mobile Number"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(120)
    .optional()
    .or(z.literal("")),
  status: recordStatusSchema.optional(),
});

export const assignUnitOwnerSchema = z.object({
  unitId: uuidSchema,
  homeownerId: uuidSchema,
  ownershipStartDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional(),
});

export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type UpdateBuildingInput = z.infer<typeof updateBuildingSchema>;
export type CreateUnitInput = z.infer<typeof createUnitSchema>;
export type UpdateUnitInput = z.infer<typeof updateUnitSchema>;
export type CreateHomeownerInput = z.infer<typeof createHomeownerSchema>;
export type UpdateHomeownerInput = z.infer<typeof updateHomeownerSchema>;
export type AssignUnitOwnerInput = z.infer<typeof assignUnitOwnerSchema>;
