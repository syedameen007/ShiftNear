import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { employerApplicationActionSchema } from "@/lib/applications/validation";
import { firstScheduledStart, nextApplicationStatus } from "@/lib/applications/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { getMongoClient } from "@/lib/mongodb/client";
import { createNotification } from "@/lib/notifications/service";
import type { MongoApplication, MongoAssignment, MongoAssignmentEvent, MongoJob } from "@/lib/mongodb/models";
import type { Filter } from "mongodb";

type Context = { params: Promise<{ jobId: string; applicationId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class ApplicationActionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const { jobId, applicationId } = await params;
  if (!uuidPattern.test(jobId) || !uuidPattern.test(applicationId)) {
    return NextResponse.json({ error: "Applicant record not found." }, { status: 404 });
  }
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = employerApplicationActionSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Choose shortlist, select or reject." }, { status: 400 }));
  }

  const session = (await getMongoClient()).startSession();
  let workerIdToNotify = "";
  let jobTitleToNotify = "";
  try {
    const result = await session.withTransaction(async () => {
      const now = new Date();
      const jobs = context.db.collection<MongoJob>("jobs");
      const applications = context.db.collection<MongoApplication>("applications");
      const job = await jobs.findOne({ _id: jobId, owner_id: context.user.id }, { session });
      if (!job) throw new ApplicationActionError("Vacancy not found.", 404);
      const application = await applications.findOne(
        { _id: applicationId, job_id: jobId, employer_id: context.user.id },
        { session },
      );
      if (!application) throw new ApplicationActionError("Applicant record not found.", 404);
      workerIdToNotify = application.worker_id;
      jobTitleToNotify = job.title;

      const nextStatus = nextApplicationStatus(application.status, parsed.data.action);
      if (!nextStatus) {
        const actionLabel =
          parsed.data.action === "shortlist" ? "shortlisted" : parsed.data.action === "select" ? "selected" : "rejected";
        throw new ApplicationActionError(`A ${application.status.toLowerCase()} application cannot be ${actionLabel}.`, 409);
      }

      if (parsed.data.action === "select") {
        if (job.status !== "ACTIVE" || job.vacancy_expires_at <= now) {
          throw new ApplicationActionError("This vacancy is no longer open for selection.", 409);
        }
        const firstStart = firstScheduledStart(job.schedules);
        if (firstStart && now >= firstStart) {
          throw new ApplicationActionError("The first scheduled shift has already started.", 409);
        }
        const selected = job.workers_selected_count ?? 0;
        if (selected >= job.workers_needed) {
          throw new ApplicationActionError("All worker positions for this vacancy are filled.", 409);
        }
        const fillsCapacity = selected + 1 >= job.workers_needed;
        const jobFilter: Filter<MongoJob> = {
          _id: jobId,
          owner_id: context.user.id,
          status: "ACTIVE",
          vacancy_expires_at: { $gt: now },
          $expr: {
            $and: [
              { $eq: [{ $ifNull: ["$workers_selected_count", 0] }, selected] },
              { $lt: [{ $ifNull: ["$workers_selected_count", 0] }, "$workers_needed"] },
            ],
          },
        };
        const update = fillsCapacity
          ? { $inc: { workers_selected_count: 1 }, $set: { status: "FILLED" as const, capacity_filled_at: now, updated_at: now } }
          : { $inc: { workers_selected_count: 1 }, $set: { updated_at: now }, $unset: { capacity_filled_at: "" as const } };
        const capacityUpdate = await jobs.updateOne(jobFilter, update, { session });
        if (capacityUpdate.modifiedCount !== 1) {
          throw new ApplicationActionError("The last position was just assigned. Refresh the applicants list.", 409);
        }
        const assignmentId = randomUUID();
        await context.db.collection<MongoAssignment>("assignments").insertOne(
          {
            _id: assignmentId,
            id: assignmentId,
            job_id: jobId,
            application_id: application.id,
            worker_id: application.worker_id,
            employer_id: context.user.id,
            job_title_snapshot: job.title,
            business_name_snapshot: job.business_name_snapshot,
            worker_name_snapshot: application.worker_snapshot.full_name,
            locality_snapshot: job.locality,
            agreed_pay_amount: job.pay_amount,
            payment_unit: job.payment_unit,
            is_negotiable: job.is_negotiable,
            status: "SELECTED",
            selected_at: now,
            withdrawn_at: null,
            created_at: now,
            updated_at: now,
          },
          { session },
        );
        const eventId = randomUUID();
        await context.db.collection<MongoAssignmentEvent>("assignment_events").insertOne(
          {
            _id: eventId,
            id: eventId,
            assignment_id: assignmentId,
            job_id: jobId,
            actor_id: context.user.id,
            actor_role: "employer",
            event_type: "ASSIGNMENT_CREATED",
            from_status: null,
            to_status: "SELECTED",
            note: "Worker selected for vacancy.",
            created_at: now,
          },
          { session },
        );
      }

      const applicationUpdate: Record<string, unknown> = { status: nextStatus, updated_at: now };
      if (parsed.data.action === "shortlist") applicationUpdate.shortlisted_at = now;
      if (parsed.data.action === "select") applicationUpdate.selected_at = now;
      if (parsed.data.action === "reject") applicationUpdate.rejected_at = now;
      const changed = await applications.updateOne(
        {
          _id: applicationId,
          job_id: jobId,
          employer_id: context.user.id,
          status: application.status,
        },
        { $set: applicationUpdate },
        { session },
      );
      if (changed.modifiedCount !== 1) {
        throw new ApplicationActionError("This application changed. Refresh the applicants list.", 409);
      }

      return {
        status: nextStatus,
        workers_selected_count: (job.workers_selected_count ?? 0) + (parsed.data.action === "select" ? 1 : 0),
        workers_needed: job.workers_needed,
        job_status:
          parsed.data.action === "select" && (job.workers_selected_count ?? 0) + 1 >= job.workers_needed
            ? "FILLED"
            : job.status,
      };
    });
    if (!result) throw new Error("Application transaction completed without an action result.");

    if (workerIdToNotify) {
      const notifMap = {
        shortlist: {
          type: "APPLICATION_SHORTLISTED" as const,
          title: `Shortlisted for ${jobTitleToNotify}`,
          body: "The employer shortlisted your application. Stay tuned or send a message.",
          actionUrl: "/applications",
        },
        select: {
          type: "APPLICATION_SELECTED" as const,
          title: `Selected for ${jobTitleToNotify}`,
          body: "You have been selected! Please confirm your availability on your Assignments page.",
          actionUrl: "/assignments",
        },
        reject: {
          type: "APPLICATION_REJECTED" as const,
          title: `Update on ${jobTitleToNotify}`,
          body: "This role moved forward with other applicants. Browse more nearby shifts.",
          actionUrl: "/jobs",
        },
      }[parsed.data.action];

      await createNotification(context.db, {
        userId: workerIdToNotify,
        ...notifMap,
      }).catch(() => undefined);
    }

    return context.client.finish(NextResponse.json({ ok: true, ...result }));
  } catch (error) {
    if (error instanceof ApplicationActionError) {
      return context.client.finish(NextResponse.json({ error: error.message }, { status: error.status }));
    }
    return context.client.finish(
      NextResponse.json({ error: "MongoDB Atlas could not update this application. Please try again." }, { status: 503 }),
    );
  } finally {
    await session.endSession();
  }
}
