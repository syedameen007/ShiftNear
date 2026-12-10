import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";

type Context = { params: Promise<{ jobId: string }> };

export async function DELETE(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;

  try {
    const { error } = await context.db
      .from("saved_jobs")
      .delete()
      .eq("user_id", context.user.id)
      .eq("job_id", jobId);
    if (error) throw error;
    return context.client.finish(NextResponse.json({ saved: false }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase could not remove this saved vacancy." }, { status: 503 }),
    );
  }
}
