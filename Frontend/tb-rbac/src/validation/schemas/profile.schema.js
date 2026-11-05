import { z } from "zod";

const idList = z.array(z.union([z.string(), z.number()])).optional();

export const createProfileSchema = z.object({
  name: z.string().trim().min(1, "Profile name is required."),
  description: z.string().optional(),
  productId: z.union([z.string(), z.literal(""), z.null()]).optional(),
  roleIds: idList,
  userIds: idList,
});

export const editProfileSchema = z.object({
  name: z.string().trim().min(1, "Profile name is required."),
  description: z.string().optional(),
  productId: z.union([z.string(), z.literal(""), z.null()]).optional(),
  roleIds: z.array(z.union([z.string(), z.number()])),
  userIds: z.array(z.union([z.string(), z.number()])),
});
