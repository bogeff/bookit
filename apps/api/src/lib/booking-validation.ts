import { z } from "zod";

export const customerNameSchema = z
  .string()
  .min(1)
  .max(30)
  .regex(/^[\p{L}\s]+$/u, "Name must contain only letters and spaces")
  .refine((s) => s.trim().length > 0, "Name cannot be only whitespace");

export const customerPhoneSchema = z
  .string()
  .regex(/^07\d{7}$/, "Phone must be exactly 9 digits and start with 07");
