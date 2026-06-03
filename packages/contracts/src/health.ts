import { z } from "zod";

/** Response shape for the api liveness endpoint. */
export const HealthSchema = z.object({
  status: z.literal("ok"),
  service: z.string(),
  version: z.string(),
  uptimeSeconds: z.number().nonnegative(),
});

export type Health = z.infer<typeof HealthSchema>;
