import { z } from "zod";

const slugField = z
  .string()
  .trim()
  .min(1, "Slug is required.")
  .regex(/^[a-z0-9][a-z0-9-]*$/, "Use lowercase letters, numbers, and hyphens.");

export const createTenantSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  slug: slugField,
  status: z.enum(["active", "inactive"]),
  adminUsername: z.string().trim().min(1, "Admin username is required."),
  adminEmail: z.string().trim().email("Valid admin email is required."),
  adminPassword: z.string().min(8, "Admin password must be at least 8 characters."),
  adminDisplayName: z.string().trim().min(1, "Admin display name is required."),
});

export const editTenantSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  slug: slugField,
  status: z.enum(["active", "inactive"]),
});
