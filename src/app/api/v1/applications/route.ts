import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { applyToJobSchema } from "@/lib/applications/validation";
import { canWithdrawApplication, makeWorkerApplicationSnapshot } from "@/lib/applications/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { getMongoClient } from "@/lib/mongodb/client";
import { createNotification } from "@/lib/notifications/service";
import type { MongoApplication, MongoJob, MongoWorkerProfile } from "@/lib/mongodb/models";

const pageSize = 20;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class ApplicationError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function errorCode(error: unknown): number | undefined {
  return error && typeof error === "object" && "code" in error && typeof error.code === "number" ? error.code : undefined;
}

function applicationView(application: MongoApplication) {
  return {
    id: application.id,
    job_id: application.job_id,
    status: application.status,
    worker_snapshot: application.worker_snapshot,
    applied_at: application.applied_at,
    updated_at: application.updated_at,
    shortlisted_at: application.shortlisted_at,
    selected_at: application.selected_at,
    rejected_at: application.rejected_at,
    withdrawn_at: application.withdrawn_at,
  };
}

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;

  const jobId = request.nextUrl.searchParams.get("jobId");
  if (jobId !== null && !uuidPattern.test(jobId)) return context.client.finish(NextResponse.json({ error: "Choose a valid vacancy." }, { status: 400 }));
  try {
    const applications = context.db.collection<MongoApplication>("applications");
    if (jobId) {
      const application = await applications.findOne({ job_id: jobId, worker_id: context.user.id });
      const job = application ? await context.db.collection<MongoJob>("jobs").findOne({ _id: jobId }) : null;
      return context.client.finish(NextResponse.json({ application: application ? {
        ...applicationView(application),
        can_withdraw: Boolean(job && canWithdrawApplication(application.status, job.schedules, new Date())),
      } : null }));
    }

    const rawPage = Number(request.nextUrl.searchParams.get("page") ?? "1");
    const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 10_000 ? rawPage : 1;
    const ownFilter = { worker_id: context.user.id };
    const [ownApplications, total] = await Promise.all([
      applications.find(ownFilter).sort({ applied_at: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
      applications.countDocuments(ownFilter),
    ]);
    const jobIds = [...new Set(ownApplications.map((application) => application.job_id))];
    const jobs = jobIds.length ? await context.db.collection<MongoJob>("jobs").find({ _id: { $in: jobIds } }).toArray() : [];
    const jobById = new Map(jobs.map((job) => [job._id, job]));
    const items = ownApplications.map((application) => {
      const job = jobById.get(application.job_id);
      return {
        ...applicationView(application),
        can_withdraw: Boolean(job && canWithdrawApplication(application.status, job.schedules, new Date())),
        job: job ? {
          id: job.id,
          title: job.title,
          business_name: application.business_name_snapshot,
          status: job.status,
          locality: job.locality,
          city: job.city,
          job_type: job.job_type,
          pay_amount: job.pay_amount,
          payment_unit: job.payment_unit,
          payment_frequency: job.payment_frequency,
          is_negotiable: job.is_negotiable,
          workers_needed: job.workers_needed,
          workers_selected_count: job.workers_selected_count ?? 0,
          vacancy_expires_at: job.vacancy_expires_at,
        } : null,
      };
    });
    return context.client.finish(NextResponse.json({ applications: items, page, pageSize, total }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas is unavailable. Applications could not be loaded." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = applyToJobSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Choose a valid vacancy." }, { status: 400 }));
  if (!context.profile.full_name) return context.client.finish(NextResponse.json({ error: "Add your name to your profile before applying." }, { status: 409 }));

  const session = (await getMongoClient()).startSession();
  let created: MongoApplication | null = null;
  let appliedJobTitle = "";
  let appliedEmployerId = "";
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const job = await context.db.collection<MongoJob>("jobs").findOne({
        _id: parsed.data.jobId,
        status: "ACTIVE",
        application_deadline: { $gt: now },
        vacancy_expires_at: { $gt: now },
        $expr: { $lt: [{ $ifNull: ["$workers_selected_count", 0] }, "$workers_needed"] },
      }, { session });
      if (!job) throw new ApplicationError("This vacancy is no longer accepting applications.", 409);
      appliedJobTitle = job.title;
      appliedEmployerId = job.owner_id;

      const worker = await context.db.collection<MongoWorkerProfile>("worker_profiles").findOne({ _id: context.user.id }, { session });
      if (!worker) throw new ApplicationError("Complete your worker profile before applying.", 409);

      const applicationId = randomUUID();
      created = {
        _id: applicationId,
        id: applicationId,
        job_id: job._id,
        worker_id: context.user.id,
        employer_id: job.owner_id,
        business_name_snapshot: job.business_name_snapshot,
        status: "APPLIED",
        worker_snapshot: {
          ...makeWorkerApplicationSnapshot(context.profile as typeof context.profile & { full_name: string }, worker),
          reliability_score: worker.reliability?.score ?? 100,
          completed_assignments: worker.reliability?.completed_assignments ?? 0,
        },
        applied_at: now,
        updated_at: now,
        shortlisted_at: null,
        selected_at: null,
        rejected_at: null,
        withdrawn_at: null,
      };
      await context.db.collection<MongoApplication>("applications").insertOne(created, { session });

      const counterUpdate = await context.db.collection<MongoJob>("jobs").updateOne({
        _id: job._id,
        status: "ACTIVE",
        application_deadline: { $gt: now },
        vacancy_expires_at: { $gt: now },
        $expr: { $lt: [{ $ifNull: ["$workers_selected_count", 0] }, "$workers_needed"] },
      }, { $inc: { applications_count: 1 }, $set: { updated_at: now } }, { session });
      if (counterUpdate.modifiedCount !== 1) throw new ApplicationError("This vacancy just closed to new applications.", 409);
    });
    if (!created) throw new Error("Application transaction completed without creating a record.");
    await Promise.all([
      createNotification(context.db, {
        userId: appliedEmployerId,
        type: "APPLICATION_SUBMITTED",
        title: `New applicant for ${appliedJobTitle}`,
        body: `${context.profile.full_name} applied to your vacancy.`,
        actionUrl: `/employer/jobs/${parsed.data.jobId}/applicants`,
      }),
      createNotification(context.db, {
        userId: context.user.id,
        type: "APPLICATION_SUBMITTED",
        title: `Application sent: ${appliedJobTitle}`,
        body: "Your profile snapshot has been shared securely with the employer.",
        actionUrl: "/applications",
      }),
    ]).catch(() => undefined);
    return context.client.finish(NextResponse.json({ application: applicationView(created) }, { status: 201 }));
  } catch (error) {
    if (error instanceof ApplicationError) return context.client.finish(NextResponse.json({ error: error.message }, { status: error.status }));
    if (errorCode(error) === 11000) return context.client.finish(NextResponse.json({ error: "You have already applied to this vacancy." }, { status: 409 }));
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas could not save your application. Please try again." }, { status: 503 }));
  } finally {
    await session.endSession();
  }
}
