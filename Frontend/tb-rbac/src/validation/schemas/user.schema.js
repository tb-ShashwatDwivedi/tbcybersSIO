import { z } from "zod";

const statusEnum = z.enum(["active", "inactive"]);

const userFields = {
  displayName: z.string().trim().min(1, "Full name is required."),
  username: z.string().trim().min(1, "Username is required."),
  email: z
    .string()
    .trim()
    .min(1, "Email is required.")
    .email("Enter a valid email address."),
  password: z.string(),
  status: statusEnum,
  identitySource: z.string(),
  roleIds: z.array(z.union([z.string(), z.number()])).min(1, "Select at least one role."),
};

function passwordRules(data, ctx, { requireLocalPassword }) {
  if (requireLocalPassword && data.identitySource === "local" && !data.password.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["password"],
      message: "Password is required for Local DB users.",
    });
  }
  if (data.password.trim() && data.password.length < 8) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["password"],
      message: "Password must be at least 8 characters.",
    });
  }
}

export const createUserSchema = z
  .object(userFields)
  .superRefine((data, ctx) => passwordRules(data, ctx, { requireLocalPassword: true }));

export const editUserSchema = z
  .object(userFields)
  .superRefine((data, ctx) => passwordRules(data, ctx, { requireLocalPassword: false }));

export const manageUserAccessSchema = z.object({
  roleIds: z.array(z.union([z.string(), z.number()])).min(1, "Select at least one role."),
});
