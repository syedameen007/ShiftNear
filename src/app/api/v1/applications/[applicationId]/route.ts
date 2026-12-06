import { NextRequest, NextResponse } from "next/server";
import { canWithdrawApplication, firstScheduledStart } from "@/lib/applications/rules";
import { workerApplicationActionSchema } from "@/lib/applications/validation";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { getMongoClient } from "@/lib/mongodb/client";
import { createNotification } from "@/lib/notifications/service";
import type { MongoApplication, MongoAssignment, MongoJob } from "@/lib/mongodb/models";

type Context = { params: Promise<{ applicationId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class WithdrawalError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const { applicationId } = await params;
  if (!uuidPattern.test(applicationId)) return NextResponse.json({ error: "Application not found." }, { status: 404 });
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = workerApplicationActionSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: "Choose a valid application action." }, { status: 400 }));

  const session = (await getMongoClient()).startSession();
  try {
    const result = await session.withTransaction(async () => {
      const now = new Date();
      const applications = context.db.collection<MongoApplication>("applications");
      const application = await applications.findOne({ _id: applicationId, worker_id: context.user.id }, { session });
      if (!application) throw new WithdrawalError("Application not found.", 404);
      const job = await context.db.collection<MongoJob>("jobs").findOne({ _id: application.job_id }, { session });
      if (!job) throw new WithdrawalError("The vacancy linked to this application is unavailable.", 409);
      if (!canWithdrawApplication(application.status, job.schedules, now)) {
        throw new WithdrawalError(application.status === "SELECTED"
          ? "A selected worker can withdraw only before the first scheduled shift starts."
          : `A ${application.status.toLowerCase()} application cannot be withdrawn.`, 409);
      }

      let reopened = false;
      if (application.status === "SELECTED") {
        const selected = job.workers_selected_count ?? 0;
        if (selected < 1) throw new WithdrawalError("The selected worker counter is inconsistent. Contact support.", 409);
        const firstStart = firstScheduledStart(job.schedules);
        reopened = Boolean(job.status === "FILLED" && job.capacity_filled_at && job.application_deadline > now && job.vacancy_expires_at > now && firstStart && now < firstStart);
        const filter = {
          _id: job._id,
          $expr: {
            $and: [
              { $eq: [{ $ifNull: ["$workers_selected_count", 0] }, selected] },
              { $gt: [{ $ifNull: ["$workers_selected_count", 0] }, 0] },
            ],
          },
        };
        const jobUpdate = reopened
          ? { $inc: { workers_selected_count: -1 }, $set: { status: "ACTIVE" as const, updated_at: now }, $unset: { capacity_filled_at: "" as const } }
          : { $inc: { workers_selected_count: -1 }, $set: { updated_at: now } };
        const changedJob = await context.db.collection<MongoJob>("jobs").updateOne(filter, jobUpdate, { session });
        if (changedJob.modifiedCount !== 1) throw new WithdrawalError("The selected worker counter changed. Refresh and try again.", 409);
        const changedAssignment = await context.db.collection<MongoAssignment>("assignments").updateOne({
          application_id: application.id,
          worker_id: context.user.id,
          status: "SELECTED",
        }, { $set: { status: "WITHDRAWN", withdrawn_at: now, updated_at: now } }, { session });
        if (changedAssignment.modifiedCount !== 1) throw new WithdrawalError("The selected assignment could not be updated. Contact support.", 409);
      }

      const changedApplication = await applications.updateOne({
        _id: applicationId,
        worker_id: context.user.id,
        status: application.status,
      }, { $set: { status: "WITHDRAWN", withdrawn_at: now, updated_at: now } }, { session });
      if (changedApplication.modifiedCount !== 1) throw new WithdrawalError("This application changed. Refresh and try again.", 409);
      return { status: "WITHDRAWN" as const, job_reopened: reopened, employer_id: job.owner_id, job_title: job.title };
    });
    if (!result) throw new Error("Withdrawal transaction completed without an action result.");
    await createNotification(context.db, {
      userId: result.employer_id,
      type: "APPLICATION_WITHDRAWN",
      title: `Application withdrawn: ${result.job_title}`,
      body: result.job_reopened
        ? "A selected worker withdrew before the shift started, and your vacancy was reopened."
        : "An applicant withdrew their application.",
      actionUrl: `/employer/jobs`,
    }).catch(() => undefined);
    return context.client.finish(NextResponse.json({ ok: true, status: result.status, job_reopened: result.job_reopened }));
  } catch (error) {
    if (error instanceof WithdrawalError) return context.client.finish(NextResponse.json({ error: error.message }, { status: error.status }));
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas could not withdraw this application. Please try again." }, { status: 503 }));
  } finally {
    await session.endSession();
  }
}
