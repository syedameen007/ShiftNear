import { NextRequest, NextResponse } from "next/server";
import { employerApplicationActionSchema } from "@/lib/applications/validation";
import { firstScheduledStart, nextApplicationStatus } from "@/lib/applications/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createNotification } from "@/lib/notifications/service";
import type { Application, Job, JobSchedule } from "@/types/database";

type Context = { params: Promise<{ jobId: string; applicationId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, { params }: Context) {
  const { jobId, applicationId } = await params;
  if (!uuidPattern.test(jobId) || !uuidPattern.test(applicationId)) {
    return NextResponse.json({ error: "Applicant record not found." }, { status: 404 });
  }
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = employerApplicationActionSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Choose shortlist, select or reject." }, { status: 400 }));
  }

  try {
    const now = new Date();
    const nowIso = now.toISOString();

    const [{ data: jobRow }, { data: scheduleRows }, { data: appRow }] = await Promise.all([
      context.db.from("jobs").select("*").eq("id", jobId).eq("owner_id", context.user.id).maybeSingle(),
      context.db.from("job_schedules").select("*").eq("job_id", jobId),
      context.db
        .from("applications")
        .select("*")
        .eq("id", applicationId)
        .eq("job_id", jobId)
        .eq("employer_id", context.user.id)
        .maybeSingle(),
    ]);

    const job = jobRow as Job | null;
    const schedules = (scheduleRows ?? []) as JobSchedule[];
    const application = appRow as (Application & { worker_id: string }) | null;

    if (!job) return context.client.finish(NextResponse.json({ error: "Vacancy not found." }, { status: 404 }));
    if (!application) {
      return context.client.finish(NextResponse.json({ error: "Applicant record not found." }, { status: 404 }));
    }

    const nextStatus = nextApplicationStatus(application.status, parsed.data.action);
    if (!nextStatus) {
      const actionLabel =
        parsed.data.action === "shortlist" ? "shortlisted" : parsed.data.action === "select" ? "selected" : "rejected";
      return context.client.finish(
        NextResponse.json({ error: `A ${application.status.toLowerCase()} application cannot be ${actionLabel}.` }, { status: 409 }),
      );
    }

    const selected = job.workers_selected_count ?? 0;
    let newJobStatus = job.status;

    if (parsed.data.action === "select") {
      if (job.status !== "ACTIVE" || new Date(job.vacancy_expires_at) <= now) {
        return context.client.finish(
          NextResponse.json({ error: "This vacancy is no longer open for selection." }, { status: 409 }),
        );
      }
      const firstStart = firstScheduledStart(schedules);
      if (firstStart && now >= firstStart) {
        return context.client.finish(
          NextResponse.json({ error: "The first scheduled shift has already started." }, { status: 409 }),
        );
      }
      if (selected >= job.workers_needed) {
        return context.client.finish(
          NextResponse.json({ error: "All worker positions for this vacancy are filled." }, { status: 409 }),
        );
      }

      const fillsCapacity = selected + 1 >= job.workers_needed;
      newJobStatus = fillsCapacity ? "FILLED" : job.status;

      const { data: updatedJob, error: jobUpdErr } = await context.db
        .from("jobs")
        .update({
          workers_selected_count: selected + 1,
          ...(fillsCapacity ? { status: "FILLED", capacity_filled_at: nowIso } : { capacity_filled_at: null }),
        })
        .eq("id", jobId)
        .eq("owner_id", context.user.id)
        .eq("status", "ACTIVE")
        .eq("workers_selected_count", selected)
        .select("id");

      if (jobUpdErr) throw jobUpdErr;
      if (!updatedJob || updatedJob.length === 0) {
        return context.client.finish(
          NextResponse.json({ error: "The last position was just assigned. Refresh the applicants list." }, { status: 409 }),
        );
      }

      const { data: createdAssign, error: assignErr } = await context.db
        .from("assignments")
        .insert({
          job_id: jobId,
          application_id: application.id,
          worker_id: application.worker_id,
          employer_id: context.user.id,
          job_title_snapshot: job.title,
          business_name_snapshot: job.business_name_snapshot,
          worker_name_snapshot: application.worker_snapshot.full_name,
          locality_snapshot: job.locality,
          agreed_pay_amount: job.pay_amount,
          payment_unit: job.payment_unit,
          is_negotiable: job.is_negotiable,
          status: "SELECTED",
          selected_at: nowIso,
        })
        .select("id")
        .single();
      if (assignErr) throw assignErr;

      await context.db.from("assignment_events").insert({
        assignment_id: (createdAssign as { id: string }).id,
        job_id: jobId,
        actor_id: context.user.id,
        actor_role: "employer",
        event_type: "ASSIGNMENT_CREATED",
        from_status: null,
        to_status: "SELECTED",
        note: "Worker selected for vacancy.",
      });
    }

    const applicationUpdate: Record<string, unknown> = { status: nextStatus };
    if (parsed.data.action === "shortlist") applicationUpdate.shortlisted_at = nowIso;
    if (parsed.data.action === "select") applicationUpdate.selected_at = nowIso;
    if (parsed.data.action === "reject") applicationUpdate.rejected_at = nowIso;

    const { data: changedApp, error: appUpdErr } = await context.db
      .from("applications")
      .update(applicationUpdate)
      .eq("id", applicationId)
      .eq("job_id", jobId)
      .eq("employer_id", context.user.id)
      .eq("status", application.status)
      .select("id");
    if (appUpdErr) throw appUpdErr;
    if (!changedApp || changedApp.length === 0) {
      return context.client.finish(
        NextResponse.json({ error: "This application changed. Refresh the applicants list." }, { status: 409 }),
      );
    }

    const notifMap = {
      shortlist: {
        type: "APPLICATION_SHORTLISTED" as const,
        title: `Shortlisted for ${job.title}`,
        body: "The employer shortlisted your application. Stay tuned or send a message.",
        actionUrl: "/applications",
      },
      select: {
        type: "APPLICATION_SELECTED" as const,
        title: `Selected for ${job.title}`,
        body: "You have been selected! Please confirm your availability on your Assignments page.",
        actionUrl: "/assignments",
      },
      reject: {
        type: "APPLICATION_REJECTED" as const,
        title: `Update on ${job.title}`,
        body: "This role moved forward with other applicants. Browse more nearby shifts.",
        actionUrl: "/jobs",
      },
    }[parsed.data.action];

    await createNotification(context.db, {
      userId: application.worker_id,
      ...notifMap,
    }).catch(() => undefined);

    return context.client.finish(
      NextResponse.json({
        ok: true,
        status: nextStatus,
        workers_selected_count: selected + (parsed.data.action === "select" ? 1 : 0),
        workers_needed: job.workers_needed,
        job_status: newJobStatus,
      }),
    );
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase could not update this application. Please try again." }, { status: 503 }),
    );
  }
}
