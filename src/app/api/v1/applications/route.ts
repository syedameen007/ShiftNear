import { NextRequest, NextResponse } from "next/server";
import { applyToJobSchema } from "@/lib/applications/validation";
import { canWithdrawApplication, makeWorkerApplicationSnapshot } from "@/lib/applications/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createNotification } from "@/lib/notifications/service";
import type { Application, Job, JobSchedule, WorkerProfile } from "@/types/database";

const pageSize = 20;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function applicationView(application: Application) {
  return {
    id: application.id,
    job_id: application.job_id,
    status: application.status,
    worker_snapshot: application.worker_snapshot,
    applied_at: application.applied_at,
    updated_at: application.updated_at,
    shortlisted_at: application.shortlisted_at,
    selected_at: application.selected_at,
    rejected_at: application.rejected_at,
    withdrawn_at: application.withdrawn_at,
  };
}

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;

  const jobId = request.nextUrl.searchParams.get("jobId");
  if (jobId !== null && !uuidPattern.test(jobId)) {
    return context.client.finish(NextResponse.json({ error: "Choose a valid vacancy." }, { status: 400 }));
  }

  try {
    if (jobId) {
      const { data: applicationRow, error: appErr } = await context.db
        .from("applications")
        .select("*")
        .eq("job_id", jobId)
        .eq("worker_id", context.user.id)
        .maybeSingle();
      if (appErr) throw appErr;

      const application = applicationRow as Application | null;
      if (!application) return context.client.finish(NextResponse.json({ application: null }));

      const { data: schedules } = await context.db
        .from("job_schedules")
        .select("*")
        .eq("job_id", jobId);

      return context.client.finish(
        NextResponse.json({
          application: {
            ...applicationView(application),
            can_withdraw: canWithdrawApplication(
              application.status,
              (schedules ?? []) as JobSchedule[],
              new Date(),
            ),
          },
        }),
      );
    }

    const rawPage = Number(request.nextUrl.searchParams.get("page") ?? "1");
    const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 10_000 ? rawPage : 1;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data: appRows, count, error } = await context.db
      .from("applications")
      .select("*", { count: "exact" })
      .eq("worker_id", context.user.id)
      .order("applied_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (error) throw error;
    const ownApplications = (appRows ?? []) as (Application & { business_name_snapshot: string })[];
    const total = count ?? 0;

    const jobIds = [...new Set(ownApplications.map((application) => application.job_id))];
    const [{ data: jobRows }, { data: scheduleRows }] = jobIds.length
      ? await Promise.all([
          context.db.from("jobs").select("*").in("id", jobIds),
          context.db.from("job_schedules").select("*").in("job_id", jobIds),
        ])
      : [{ data: [] }, { data: [] }];

    const jobById = new Map(((jobRows ?? []) as Job[]).map((job) => [job.id, job]));
    const schedulesByJob = new Map<string, JobSchedule[]>();
    for (const s of (scheduleRows ?? []) as JobSchedule[]) {
      const list = schedulesByJob.get(s.job_id) ?? [];
      list.push(s);
      schedulesByJob.set(s.job_id, list);
    }

    const items = ownApplications.map((application) => {
      const job = jobById.get(application.job_id);
      const schedules = schedulesByJob.get(application.job_id) ?? [];
      return {
        ...applicationView(application),
        can_withdraw: Boolean(job && canWithdrawApplication(application.status, schedules, new Date())),
        job: job
          ? {
              id: job.id,
              title: job.title,
              business_name: application.business_name_snapshot,
              status: job.status,
              locality: job.locality,
              city: job.city,
              job_type: job.job_type,
              pay_amount: job.pay_amount,
              payment_unit: job.payment_unit,
              payment_frequency: job.payment_frequency,
              is_negotiable: job.is_negotiable,
              workers_needed: job.workers_needed,
              workers_selected_count: job.workers_selected_count ?? 0,
              vacancy_expires_at: job.vacancy_expires_at,
            }
          : null,
      };
    });

    return context.client.finish(NextResponse.json({ applications: items, page, pageSize, total }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase is unavailable. Applications could not be loaded." }, { status: 503 }),
    );
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = applyToJobSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Choose a valid vacancy." }, { status: 400 }),
    );
  }
  if (!context.profile.full_name) {
    return context.client.finish(NextResponse.json({ error: "Add your name to your profile before applying." }, { status: 409 }));
  }

  try {
    const nowIso = new Date().toISOString();
    const { data: jobRow, error: jobErr } = await context.db
      .from("jobs")
      .select("*")
      .eq("id", parsed.data.jobId)
      .eq("status", "ACTIVE")
      .gt("application_deadline", nowIso)
      .gt("vacancy_expires_at", nowIso)
      .maybeSingle();

    if (jobErr) throw jobErr;
    const job = jobRow as Job | null;
    if (!job || (job.workers_selected_count ?? 0) >= job.workers_needed) {
      return context.client.finish(
        NextResponse.json({ error: "This vacancy is no longer accepting applications." }, { status: 409 }),
      );
    }

    const { data: workerRow, error: workerErr } = await context.db
      .from("worker_profiles")
      .select("*")
      .eq("id", context.user.id)
      .maybeSingle();
    if (workerErr) throw workerErr;
    const worker = workerRow as WorkerProfile | null;
    if (!worker) {
      return context.client.finish(
        NextResponse.json({ error: "Complete your worker profile before applying." }, { status: 409 }),
      );
    }

    const snapshot = {
      ...makeWorkerApplicationSnapshot(context.profile as typeof context.profile & { full_name: string }, worker),
      reliability_score: worker.reliability?.score ?? 100,
      completed_assignments: worker.reliability?.completed_assignments ?? 0,
    };

    const { data: created, error: insertErr } = await context.db
      .from("applications")
      .insert({
        job_id: job.id,
        worker_id: context.user.id,
        employer_id: job.owner_id,
        business_name_snapshot: job.business_name_snapshot,
        status: "APPLIED",
        worker_snapshot: snapshot,
      })
      .select("*")
      .single();

    if (insertErr) {
      if (insertErr.code === "23505") {
        return context.client.finish(
          NextResponse.json({ error: "You have already applied to this vacancy." }, { status: 409 }),
        );
      }
      throw insertErr;
    }

    await context.db
      .from("jobs")
      .update({ applications_count: (job.applications_count ?? 0) + 1 })
      .eq("id", job.id);

    await Promise.all([
      createNotification(context.db, {
        userId: job.owner_id,
        type: "APPLICATION_SUBMITTED",
        title: `New applicant for ${job.title}`,
        body: `${context.profile.full_name} applied to your vacancy.`,
        actionUrl: `/employer/jobs/${parsed.data.jobId}/applicants`,
      }),
      createNotification(context.db, {
        userId: context.user.id,
        type: "APPLICATION_SUBMITTED",
        title: `Application sent: ${job.title}`,
        body: "Your profile snapshot has been shared securely with the employer.",
        actionUrl: "/applications",
      }),
    ]).catch(() => undefined);

    return context.client.finish(NextResponse.json({ application: applicationView(created as Application) }, { status: 201 }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase could not save your application. Please try again." }, { status: 503 }),
    );
  }
}
