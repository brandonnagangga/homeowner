import { z } from "zod";
import {
  optionalPhoneDigitsSchema,
  optionalTextSchema,
  requiredTextSchema,
  uuidSchema,
} from "./common";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must contain at least 8 characters.")
    .max(128, "Password must not exceed 128 characters."),
  turnstileToken: z.string().trim().max(2048).optional(),
});

export const recoverPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Enter a valid email address."),
});

export const registerHomeownerSchema = z
  .object({
    invitationCode: requiredTextSchema("Invitation Code", 40),
    firstName: requiredTextSchema("First Name", 80),
    lastName: requiredTextSchema("Last Name", 80),
    email: z
      .string()
      .trim()
      .min(1, "Email address is required.")
      .email("Enter a valid email address."),
    mobileNumber: optionalPhoneDigitsSchema("Mobile Number"),
    requestedBuildingNo: requiredTextSchema("Building No.", 40),
    requestedUnitNo: requiredTextSchema("Unit No.", 40),
    password: z
      .string()
      .min(8, "Password must contain at least 8 characters.")
      .max(128, "Password must not exceed 128 characters."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const reviewRegistrationSchema = z.object({
  action: z.enum(["approve", "reject"]),
  unitId: uuidSchema.optional(),
  reason: optionalTextSchema(200),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RecoverPasswordInput = z.infer<typeof recoverPasswordSchema>;
export type RegisterHomeownerInput = z.infer<typeof registerHomeownerSchema>;
export type ReviewRegistrationInput = z.infer<typeof reviewRegistrationSchema>;
