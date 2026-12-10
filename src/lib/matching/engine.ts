import type { SupabaseClient } from "@supabase/supabase-js";
import type { Job, JobRequirements, JobSchedule, WorkerAvailability, WorkerProfile } from "@/types/database";
import { createNotification } from "@/lib/notifications/service";

export type MatchExplanation = {
  workerId: string;
  score: number;
  reasons: string[];
};

export function scoreWorkerForJob(
  job: Pick<Job, "locality" | "category_id"> & {
    requirements?: (Pick<JobRequirements, "required_skills"> & Record<string, unknown>) | null;
    schedules?: Array<Pick<JobSchedule, "kind">>;
  },
  worker: Pick<WorkerProfile, "id" | "preferred_localities" | "preferred_categories" | "skills">,
  availability: Array<Pick<WorkerAvailability, "kind" | "date" | "day_of_week" | "is_available">>,
): MatchExplanation {
  let score = 0;
  const reasons: string[] = [];

  const normalizedJobLocality = job.locality.trim().toLowerCase();
  if (worker.preferred_localities.some((loc) => loc.trim().toLowerCase() === normalizedJobLocality)) {
    score += 40;
    reasons.push(`Matches preferred area (${job.locality})`);
  }

  if (worker.preferred_categories?.includes(job.category_id)) {
    score += 25;
    reasons.push("Matches preferred job category");
  }

  const requiredSkills = new Set(
    (job.requirements?.required_skills ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean),
  );
  const matchedSkills = worker.skills.filter((s) => requiredSkills.has(s.trim().toLowerCase()));
  if (matchedSkills.length > 0) {
    score += Math.min(25, matchedSkills.length * 10);
    reasons.push(`Matches skills: ${matchedSkills.slice(0, 3).join(", ")}`);
  }

  const hasAvailableSlot = availability.some((slot) => slot.is_available);
  if (hasAvailableSlot) {
    score += 10;
    reasons.push("Active availability on calendar");
  }

  return { workerId: worker.id, score, reasons };
}

export async function notifyMatchingWorkersForJob(
  db: SupabaseClient,
  job: Job & { requirements?: JobRequirements | null; schedules?: JobSchedule[] },
  maxNotifications = 50,
): Promise<number> {
  if (job.status !== "ACTIVE") return 0;

  const { data: workers } = await db
    .from("worker_profiles")
    .select("*")
    .overlaps("preferred_localities", [job.locality, "Other Bengaluru area"])
    .limit(200);

  const workerList = (workers ?? []) as WorkerProfile[];
  if (workerList.length === 0) return 0;

  const workerIds = workerList.map((w) => w.id);
  const { data: availabilities } = await db
    .from("worker_availability")
    .select("*")
    .in("worker_id", workerIds);

  const availByWorker = new Map<string, WorkerAvailability[]>();
  for (const item of (availabilities ?? []) as WorkerAvailability[]) {
    const list = availByWorker.get(item.worker_id) ?? [];
    list.push(item);
    availByWorker.set(item.worker_id, list);
  }

  const ranked = workerList
    .map((worker) => scoreWorkerForJob(job, worker, availByWorker.get(worker.id) ?? []))
    .filter((match) => match.score >= 40)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxNotifications);

  let sent = 0;
  for (const match of ranked) {
    const res = await createNotification(db, {
      userId: match.workerId,
      type: "MATCHING_JOB",
      title: `New nearby role: ${job.title}`,
      body: `${job.business_name_snapshot} in ${job.locality}. ${match.reasons.join(" · ")}.`,
      actionUrl: `/jobs/${job.id}`,
      metadata: { jobId: job.id, matchScore: match.score, reasons: match.reasons },
      dedupeKey: `match:${job.id}:${match.workerId}`,
    });
    if (res.created) sent += 1;
  }

  return sent;
}
