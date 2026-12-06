import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import type { MongoApplication, MongoJob } from "@/lib/mongodb/models";

type Context = { params: Promise<{ jobId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pageSize = 20;

export async function GET(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  try {
    const job = await context.db.collection<MongoJob>("jobs").findOne({ _id: jobId, owner_id: context.user.id });
    if (!job) return context.client.finish(NextResponse.json({ error: "Vacancy not found." }, { status: 404 }));
    const rawPage = Number(request.nextUrl.searchParams.get("page") ?? "1");
    const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 10_000 ? rawPage : 1;
    const applicantFilter = { job_id: jobId, employer_id: context.user.id };
    const [applications, total] = await Promise.all([
      context.db.collection<MongoApplication>("applications").find(applicantFilter).sort({ applied_at: 1, _id: 1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
      context.db.collection<MongoApplication>("applications").countDocuments(applicantFilter),
    ]);
    return context.client.finish(NextResponse.json({
      job: {
        id: job.id, title: job.title, status: job.status, workers_needed: job.workers_needed,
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
    }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas is unavailable. Applicants could not be loaded." }, { status: 503 }));
  }
}
