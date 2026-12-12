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
