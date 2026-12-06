import type { AssignmentStatus, UserRole, WorkerReliabilityStats } from "@/types/database";

export type AssignmentAction = "confirm" | "check_in" | "complete" | "cancel" | "no_show" | "dispute";

export function nextAssignmentStatus(
  current: AssignmentStatus,
  action: AssignmentAction,
  actorRole: UserRole,
): AssignmentStatus | null {
  if (action === "confirm" && actorRole === "worker" && (current === "SELECTED" || current === "OFFERED")) {
    return "CONFIRMED";
  }
  if (action === "check_in" && (actorRole === "employer" || actorRole === "worker") && (current === "CONFIRMED" || current === "SELECTED")) {
    return "CHECKED_IN";
  }
  if (action === "complete" && actorRole === "employer" && (current === "CHECKED_IN" || current === "CONFIRMED" || current === "SELECTED")) {
    return "COMPLETED";
  }
  if (action === "no_show" && actorRole === "employer" && (current === "CONFIRMED" || current === "SELECTED")) {
    return "NO_SHOW";
  }
  if (action === "cancel" && (current === "SELECTED" || current === "OFFERED" || current === "CONFIRMED")) {
    return "CANCELLED";
  }
  if (action === "dispute" && (current === "CHECKED_IN" || current === "COMPLETED" || current === "NO_SHOW")) {
    return "DISPUTED";
  }
  return null;
}

export function computeReliabilityScore(stats: {
  completedAssignments: number;
  noShows: number;
  cancellations: number;
  disputes: number;
  averageRating: number | null;
}): WorkerReliabilityStats {
  const base = 100;
  const penalty = stats.noShows * 18 + stats.cancellations * 6 + stats.disputes * 10;
  const bonus = Math.min(10, stats.completedAssignments * 2);
  const rawScore = Math.max(0, Math.min(100, base - penalty + bonus));

  return {
    completed_assignments: stats.completedAssignments,
    no_shows: stats.noShows,
    cancellations: stats.cancellations,
    disputes: stats.disputes,
    average_rating: stats.averageRating,
    review_count: 0,
    score: rawScore,
  };
}
