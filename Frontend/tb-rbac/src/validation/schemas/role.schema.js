import { z } from "zod";

const roleFormFields = {
  name: z.string().trim().min(1, "Role name is required."),
  description: z.string(),
  status: z.enum(["active", "inactive"]),
  productId: z.string().trim().min(1, "Product is required."),
  permissionIds: z
    .array(z.union([z.string(), z.number()]))
    .min(1, "Select at least one permission."),
};

export const createRoleSchema = z.object(roleFormFields);
export const editRoleSchema = z.object(roleFormFields);
