import { z } from "zod";
import { optionalTextSchema, uuidSchema } from "./common";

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

export const registerHomeownerSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, "Email address is required.")
      .email("Enter a valid email address.")
      .max(160, "Email address must not exceed 160 characters."),
    password: z
      .string()
      .min(8, "Password must contain at least 8 characters.")
      .max(128, "Password must not exceed 128 characters."),
    confirmPassword: z.string(),
    acceptPrivacy: z
      .boolean()
      .refine((val) => val === true, {
        message: "Accept the privacy notice to create an account.",
      }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const verifyEmailOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Enter a valid email address."),
  token: z
    .string()
    .trim()
    .regex(/^\d{6,8}$/, "Enter the verification code sent to your email."),
});

export const resendOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Enter a valid email address."),
});

export const recoverPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Enter a valid email address."),
});

export const resetPasswordSchema = z
  .object({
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
export type RegisterHomeownerInput = z.infer<typeof registerHomeownerSchema>;
export type VerifyEmailOtpInput = z.infer<typeof verifyEmailOtpSchema>;
export type ResendOtpInput = z.infer<typeof resendOtpSchema>;
export type RecoverPasswordInput = z.infer<typeof recoverPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ReviewRegistrationInput = z.infer<typeof reviewRegistrationSchema>;
