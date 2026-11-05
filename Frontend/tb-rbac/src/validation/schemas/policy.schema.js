import { z } from "zod";

export const createPolicySchema = z.object({
  name: z.string().trim().min(1, "Policy name is required."),
  description: z.string(),
  product: z.string().trim().min(1, "Product is required."),
  resource: z.string().trim().min(1, "Resource is required."),
  action: z.string().trim().min(1, "Action is required."),
  control: z.string(),
  decision: z.string(),
});
