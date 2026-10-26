import { z } from "zod";

const idList = z
  .array(z.union([z.string(), z.number()]))
  .min(1, "Select at least one item.");

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, "Group name is required."),
  description: z.string(),
  memberIds: idList,
  roleIds: idList,
});

export const editGroupSchema = z.object({
  name: z.string().trim().min(1, "Group name is required."),
  description: z.string(),
  memberIds: idList,
  roleIds: idList,
  isEnabled: z.boolean(),
});
