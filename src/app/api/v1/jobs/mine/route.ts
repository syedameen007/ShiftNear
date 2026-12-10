import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;

  try {
    const nowIso = new Date().toISOString();
    await context.db
      .from("jobs")
      .update({ status: "EXPIRED" })
      .eq("owner_id", context.user.id)
      .in("status", ["ACTIVE", "PAUSED"])
      .or(`application_deadline.lte.${nowIso},vacancy_expires_at.lte.${nowIso}`);

    const { data, error } = await context.db
      .from("jobs")
      .select("*")
      .eq("owner_id", context.user.id)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return context.client.finish(NextResponse.json({ jobs: data ?? [] }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase is unavailable. Your vacancies could not be loaded." }, { status: 503 }),
    );
  }
}
