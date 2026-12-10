import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";

type Context = { params: Promise<{ jobId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;

  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await context.db
      .from("jobs")
      .update({
        last_confirmed_at: nowIso,
        reminder_cycle_started_at: nowIso,
        reminder_stage: 0,
      })
      .eq("id", jobId)
      .eq("owner_id", context.user.id)
      .eq("status", "ACTIVE")
      .select("id");

    if (error) throw error;
    if (!data || data.length === 0) {
      return context.client.finish(NextResponse.json({ error: "Only active vacancies can be confirmed." }, { status: 409 }));
    }
    return context.client.finish(NextResponse.json({ ok: true, confirmedAt: nowIso }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not confirm vacancy availability." }, { status: 503 }));
  }
}
