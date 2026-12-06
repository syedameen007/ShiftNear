import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoApplication, MongoBlockedUser, MongoConversation, MongoJob, MongoProfile } from "@/lib/mongodb/models";

const createConversationSchema = z.object({
  jobId: z.string().uuid(),
  applicationId: z.string().uuid().optional(),
  workerId: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    const filter =
      context.profile.role === "worker"
        ? { worker_id: context.user.id }
        : context.profile.role === "employer"
          ? { employer_id: context.user.id }
          : {};
    const conversations = await context.db
      .collection<MongoConversation>("conversations")
      .find(filter)
      .sort({ last_message_at: -1, updated_at: -1 })
      .limit(50)
      .toArray();
    return context.client.finish(NextResponse.json({ conversations: serializeMongo(conversations) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load conversations." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const parsed = createConversationSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Choose a valid job or application." }, { status: 400 }));
  }

  try {
    const job = await context.db.collection<MongoJob>("jobs").findOne({ _id: parsed.data.jobId });
    if (!job) return context.client.finish(NextResponse.json({ error: "Vacancy not found." }, { status: 404 }));

    let workerId = context.user.id;
    let employerId = job.owner_id;
    let application: MongoApplication | null = null;

    if (context.profile.role === "worker") {
      application = await context.db
        .collection<MongoApplication>("applications")
        .findOne({ job_id: job.id, worker_id: context.user.id });
      if (!application) {
        return context.client.finish(
          NextResponse.json({ error: "Apply to this vacancy before messaging the employer." }, { status: 403 }),
        );
      }
      workerId = context.user.id;
      employerId = job.owner_id;
    } else if (context.profile.role === "employer") {
      if (job.owner_id !== context.user.id) {
        return context.client.finish(NextResponse.json({ error: "You can only message applicants for your own vacancies." }, { status: 403 }));
      }
      if (parsed.data.applicationId) {
        application = await context.db
          .collection<MongoApplication>("applications")
          .findOne({ _id: parsed.data.applicationId, job_id: job.id, employer_id: context.user.id });
      } else if (parsed.data.workerId) {
        application = await context.db
          .collection<MongoApplication>("applications")
          .findOne({ job_id: job.id, worker_id: parsed.data.workerId, employer_id: context.user.id });
      }
      if (!application) {
        return context.client.finish(NextResponse.json({ error: "Applicant record not found for this vacancy." }, { status: 404 }));
      }
      workerId = application.worker_id;
    } else {
      return context.client.finish(NextResponse.json({ error: "Only workers and employers can start job chats." }, { status: 403 }));
    }

    const block = await context.db.collection<MongoBlockedUser>("blocked_users").findOne({
      $or: [
        { blocker_id: workerId, blocked_id: employerId },
        { blocker_id: employerId, blocked_id: workerId },
      ],
    });
    if (block) {
      return context.client.finish(NextResponse.json({ error: "Messaging is unavailable because one party has blocked the other." }, { status: 403 }));
    }

    const workerProfile = await context.db.collection<MongoProfile>("profiles").findOne({ _id: workerId });
    const now = new Date();
    const id = randomUUID();
    const conversation = await context.db.collection<MongoConversation>("conversations").findOneAndUpdate(
      { job_id: job.id, worker_id: workerId, employer_id: employerId },
      {
        $setOnInsert: {
          _id: id,
          id,
          job_id: job.id,
          application_id: application?.id ?? null,
          worker_id: workerId,
          employer_id: employerId,
          job_title_snapshot: job.title,
          business_name_snapshot: job.business_name_snapshot,
          worker_name_snapshot: workerProfile?.full_name || application?.worker_snapshot.full_name || "Worker",
          last_message_preview: null,
          last_message_at: null,
          worker_unread_count: 0,
          employer_unread_count: 0,
          created_at: now,
          updated_at: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );

    return context.client.finish(NextResponse.json({ conversation: serializeMongo(conversation) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not open conversation." }, { status: 503 }));
  }
}
