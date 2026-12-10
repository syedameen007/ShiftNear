import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import type { Application, Job } from "@/types/database";

type Context = { params: Promise<{ jobId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pageSize = 20;

export async function GET(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;

  try {
    const { data: jobRow, error: jobErr } = await context.db
      .from("jobs")
      .select("*")
      .eq("id", jobId)
      .eq("owner_id", context.user.id)
      .maybeSingle();
    if (jobErr) throw jobErr;
    const job = jobRow as Job | null;
    if (!job) return context.client.finish(NextResponse.json({ error: "Vacancy not found." }, { status: 404 }));

    const rawPage = Number(request.nextUrl.searchParams.get("page") ?? "1");
    const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 10_000 ? rawPage : 1;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data: appRows, count, error: appErr } = await context.db
      .from("applications")
      .select("*", { count: "exact" })
      .eq("job_id", jobId)
      .eq("employer_id", context.user.id)
      .order("applied_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (appErr) throw appErr;
    const applications = (appRows ?? []) as Application[];
    const total = count ?? 0;

    return context.client.finish(
      NextResponse.json({
        job: {
          id: job.id,
          title: job.title,
          status: job.status,
          workers_needed: job.workers_needed,
          applications_count: job.applications_count ?? total,
          workers_selected_count: job.workers_selected_count ?? 0,
          vacancy_expires_at: job.vacancy_expires_at,
        },
        applications: applications.map((application) => ({
          id: application.id,
          status: application.status,
          worker_snapshot: application.worker_snapshot,
          applied_at: application.applied_at,
          updated_at: application.updated_at,
          shortlisted_at: application.shortlisted_at,
          selected_at: application.selected_at,
          rejected_at: application.rejected_at,
          withdrawn_at: application.withdrawn_at,
        })),
        page,
        pageSize,
        total,
      }),
    );
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase is unavailable. Applicants could not be loaded." }, { status: 503 }),
    );
  }
}
