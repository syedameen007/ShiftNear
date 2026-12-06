import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { canTransitionJobStatus } from "@/lib/jobs/validation";
import { notifyMatchingWorkersForJob } from "@/lib/matching/engine";
import type { JobStatus } from "@/types/database";
import type { MongoJob } from "@/lib/mongodb/models";

type Context = { params: Promise<{ jobId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const resultingStatus: Record<string, JobStatus> = {
  publish: "ACTIVE",
  pause: "PAUSED",
  reactivate: "ACTIVE",
  fill: "FILLED",
  cancel: "CANCELLED",
};
const actionWord: Record<string, string> = {
  publish: "published",
  pause: "paused",
  reactivate: "reactivated",
  fill: "marked as filled",
  cancel: "cancelled",
};

export async function POST(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const body = (await readJson(request)) as { action?: unknown } | null;
  const action = typeof body?.action === "string" ? body.action : "";
  if (!(action in resultingStatus)) {
    return context.client.finish(NextResponse.json({ error: "Choose a valid vacancy action." }, { status: 400 }));
  }

  try {
    const jobs = context.db.collection<MongoJob>("jobs");
    const current = await jobs.findOne({ _id: jobId, owner_id: context.user.id });
    if (!current) return context.client.finish(NextResponse.json({ error: "Vacancy not found." }, { status: 404 }));
    if (!canTransitionJobStatus(current.status, action)) {
      return context.client.finish(
        NextResponse.json({ error: `A ${current.status.toLowerCase()} vacancy cannot be ${actionWord[action]}.` }, { status: 409 }),
      );
    }
    const now = new Date();
    if ((action === "publish" || action === "reactivate") && (current.application_deadline <= now || current.vacancy_expires_at <= now)) {
      return context.client.finish(
        NextResponse.json({ error: "This vacancy has passed its application deadline or closing date." }, { status: 409 }),
      );
    }
    const status = resultingStatus[action];
    await jobs.updateOne(
      { _id: jobId, owner_id: context.user.id },
      {
        $set: {
          status,
          ...(status === "ACTIVE"
            ? {
                published_at: current.published_at ?? now,
                last_confirmed_at: now,
                reminder_cycle_started_at: now,
                reminder_stage: 0,
              }
            : {}),
          updated_at: now,
        },
      },
    );

    if (status === "ACTIVE") {
      const updated = await jobs.findOne({ _id: jobId });
      if (updated) {
        await notifyMatchingWorkersForJob(context.db, updated).catch(() => 0);
      }
    }

    return context.client.finish(NextResponse.json({ status }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "MongoDB Atlas could not update this vacancy. Please try again." }, { status: 503 }),
    );
  }
}
