import type { Db } from "mongodb";
import type { MongoJob, MongoWorkerAvailability, MongoWorkerProfile } from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";

export type MatchExplanation = {
  workerId: string;
  score: number;
  reasons: string[];
};

export function scoreWorkerForJob(
  job: Pick<MongoJob, "locality" | "category_id" | "requirements" | "schedules">,
  worker: Pick<MongoWorkerProfile, "id" | "preferred_localities" | "preferred_categories" | "skills">,
  availability: Array<Pick<MongoWorkerAvailability, "kind" | "date" | "day_of_week" | "is_available">>,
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

  const requiredSkills = new Set(job.requirements.required_skills.map((s) => s.trim().toLowerCase()).filter(Boolean));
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

export async function notifyMatchingWorkersForJob(db: Db, job: MongoJob, maxNotifications = 50): Promise<number> {
  if (job.status !== "ACTIVE") return 0;

  const workers = await db
    .collection<MongoWorkerProfile>("worker_profiles")
    .find({ preferred_localities: { $in: [job.locality, "Other Bengaluru area"] } })
    .limit(200)
    .toArray();

  if (workers.length === 0) return 0;

  const workerIds = workers.map((w) => w.id);
  const availabilities = await db
    .collection<MongoWorkerAvailability>("worker_availability")
    .find({ worker_id: { $in: workerIds } })
    .toArray();

  const availByWorker = new Map<string, MongoWorkerAvailability[]>();
  for (const item of availabilities) {
    const list = availByWorker.get(item.worker_id) ?? [];
    list.push(item);
    availByWorker.set(item.worker_id, list);
  }

  const ranked = workers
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
