import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import type { MongoJob } from "@/lib/mongodb/models";

type Context = { params: Promise<{ jobId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;

  try {
    const now = new Date();
    const res = await context.db.collection<MongoJob>("jobs").updateOne(
      { _id: jobId, owner_id: context.user.id, status: "ACTIVE" },
      {
        $set: {
          last_confirmed_at: now,
          reminder_cycle_started_at: now,
          reminder_stage: 0,
          updated_at: now,
        },
      },
    );
    if (res.matchedCount === 0) {
      return context.client.finish(NextResponse.json({ error: "Only active vacancies can be confirmed." }, { status: 409 }));
    }
    return context.client.finish(NextResponse.json({ ok: true, confirmedAt: now.toISOString() }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not confirm vacancy availability." }, { status: 503 }));
  }
}
