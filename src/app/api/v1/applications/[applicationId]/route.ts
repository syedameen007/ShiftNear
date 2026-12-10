import { NextRequest, NextResponse } from "next/server";
import { canWithdrawApplication, firstScheduledStart } from "@/lib/applications/rules";
import { workerApplicationActionSchema } from "@/lib/applications/validation";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createNotification } from "@/lib/notifications/service";
import type { Application, Job, JobSchedule } from "@/types/database";

type Context = { params: Promise<{ applicationId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, { params }: Context) {
  const { applicationId } = await params;
  if (!uuidPattern.test(applicationId)) return NextResponse.json({ error: "Application not found." }, { status: 404 });
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = workerApplicationActionSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Choose a valid application action." }, { status: 400 }));
  }

  try {
    const now = new Date();
    const nowIso = now.toISOString();

    const { data: appRow, error: appErr } = await context.db
      .from("applications")
      .select("*")
      .eq("id", applicationId)
      .eq("worker_id", context.user.id)
      .maybeSingle();
    if (appErr) throw appErr;
    const application = appRow as Application | null;
    if (!application) return context.client.finish(NextResponse.json({ error: "Application not found." }, { status: 404 }));

    const [{ data: jobRow }, { data: scheduleRows }] = await Promise.all([
      context.db.from("jobs").select("*").eq("id", application.job_id).maybeSingle(),
      context.db.from("job_schedules").select("*").eq("job_id", application.job_id),
    ]);
    const job = jobRow as Job | null;
    const schedules = (scheduleRows ?? []) as JobSchedule[];

    if (!job) {
      return context.client.finish(
        NextResponse.json({ error: "The vacancy linked to this application is unavailable." }, { status: 409 }),
      );
    }

    if (!canWithdrawApplication(application.status, schedules, now)) {
      return context.client.finish(
        NextResponse.json(
          {
            error:
              application.status === "SELECTED"
                ? "A selected worker can withdraw only before the first scheduled shift starts."
                : `A ${application.status.toLowerCase()} application cannot be withdrawn.`,
          },
          { status: 409 },
        ),
      );
    }

    let reopened = false;
    if (application.status === "SELECTED") {
      const selected = job.workers_selected_count ?? 0;
      if (selected < 1) {
        return context.client.finish(
          NextResponse.json({ error: "The selected worker counter is inconsistent. Contact support." }, { status: 409 }),
        );
      }

      const firstStart = firstScheduledStart(schedules);
      reopened = Boolean(
        job.status === "FILLED" &&
          job.capacity_filled_at &&
          new Date(job.application_deadline) > now &&
          new Date(job.vacancy_expires_at) > now &&
          firstStart &&
          now < firstStart,
      );

      const { data: updatedJobs, error: jobUpdErr } = await context.db
        .from("jobs")
        .update({
          workers_selected_count: selected - 1,
          ...(reopened ? { status: "ACTIVE", capacity_filled_at: null } : {}),
        })
        .eq("id", job.id)
        .eq("workers_selected_count", selected)
        .select("id");

      if (jobUpdErr) throw jobUpdErr;
      if (!updatedJobs || updatedJobs.length === 0) {
        return context.client.finish(
          NextResponse.json({ error: "The selected worker counter changed. Refresh and try again." }, { status: 409 }),
        );
      }

      const { data: updatedAssign, error: assignErr } = await context.db
        .from("assignments")
        .update({ status: "WITHDRAWN", withdrawn_at: nowIso })
        .eq("application_id", application.id)
        .eq("worker_id", context.user.id)
        .eq("status", "SELECTED")
        .select("id");
      if (assignErr) throw assignErr;
      if (!updatedAssign || updatedAssign.length === 0) {
        return context.client.finish(
          NextResponse.json({ error: "The selected assignment could not be updated. Contact support." }, { status: 409 }),
        );
      }
    }

    const { data: updatedApp, error: appUpdErr } = await context.db
      .from("applications")
      .update({ status: "WITHDRAWN", withdrawn_at: nowIso })
      .eq("id", applicationId)
      .eq("worker_id", context.user.id)
      .eq("status", application.status)
      .select("id");
    if (appUpdErr) throw appUpdErr;
    if (!updatedApp || updatedApp.length === 0) {
      return context.client.finish(
        NextResponse.json({ error: "This application changed. Refresh and try again." }, { status: 409 }),
      );
    }

    await createNotification(context.db, {
      userId: job.owner_id,
      type: "APPLICATION_WITHDRAWN",
      title: `Application withdrawn: ${job.title}`,
      body: reopened
        ? "A selected worker withdrew before the shift started, and your vacancy was reopened."
        : "An applicant withdrew their application.",
      actionUrl: `/employer/jobs`,
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ ok: true, status: "WITHDRAWN", job_reopened: reopened }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase could not withdraw this application. Please try again." }, { status: 503 }),
    );
  }
}
