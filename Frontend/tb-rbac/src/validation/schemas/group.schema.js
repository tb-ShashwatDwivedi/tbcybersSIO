import { z } from "zod";

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, "Group name is required."),
  description: z.string(),
  memberIds: z.array(z.union([z.string(), z.number()])).min(1, "Select at least one member."),
  roleIds: z.array(z.union([z.string(), z.number()])).min(1, "Select at least one role."),
});
