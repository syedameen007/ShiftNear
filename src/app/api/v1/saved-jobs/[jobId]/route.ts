import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import type { MongoSavedJob } from "@/lib/mongodb/models";

type Context = { params: Promise<{ jobId: string }> };
export async function DELETE(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  try {
    await context.db.collection<MongoSavedJob>("saved_jobs").deleteOne({ user_id: context.user.id, job_id: jobId });
    return context.client.finish(NextResponse.json({ saved: false }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas could not remove this saved vacancy." }, { status: 503 }));
  }
}
