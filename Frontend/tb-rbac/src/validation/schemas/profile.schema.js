import { z } from "zod";

export const createProfileSchema = z.object({
  name: z.string().trim().min(1, "Profile name is required."),
  description: z.string().trim().min(1, "Description is required."),
});
