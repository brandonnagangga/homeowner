import { z } from "zod";

export const uuidSchema = z.string().uuid("Enter a valid record identifier.");

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const requiredTextSchema = (label: string, maxLength = 150) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(maxLength, `${label} must not exceed ${maxLength} characters.`);

export const optionalTextSchema = (maxLength = 150) =>
  z
    .string()
    .trim()
    .max(maxLength, `Value must not exceed ${maxLength} characters.`)
    .optional()
    .or(z.literal(""));

export const requiredPhoneDigitsSchema = (label = "Contact Number") =>
  z
    .string()
    .trim()
    .regex(/^\d{7,15}$/, `${label} must contain numbers only (7 to 15 digits).`);

export const optionalPhoneDigitsSchema = (label = "Contact Number") =>
  z
    .string()
    .trim()
    .regex(/^\d{7,15}$/, `${label} must contain numbers only (7 to 15 digits).`)
    .optional()
    .or(z.literal(""));
