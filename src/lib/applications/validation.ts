import { z } from "zod";

const uuid = z.string().uuid();

export const applyToJobSchema = z.object({ jobId: uuid });

export const employerApplicationActionSchema = z.object({
  action: z.enum(["shortlist", "select", "reject"]),
});

export const workerApplicationActionSchema = z.object({
  action: z.literal("withdraw"),
});
