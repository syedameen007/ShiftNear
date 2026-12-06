import { z } from "zod";
import type { AssignmentStatus } from "@/types/database";

export const createReviewSchema = z.object({
  assignmentId: z.string().uuid(),
  punctuality: z.number().int().min(1).max(5),
  communication: z.number().int().min(1).max(5),
  conduct: z.number().int().min(1).max(5),
  completion: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).nullable().optional(),
});

export function isEligibleForReview(assignmentStatus: AssignmentStatus): boolean {
  return assignmentStatus === "COMPLETED";
}

export function computeOverallRating(r: {
  punctuality: number;
  communication: number;
  conduct: number;
  completion: number;
}): number {
  return Number(((r.punctuality + r.communication + r.conduct + r.completion) / 4).toFixed(2));
}
