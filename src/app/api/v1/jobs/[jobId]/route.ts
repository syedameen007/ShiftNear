import { NextRequest, NextResponse } from "next/server";
import { createRouteClient } from "@/lib/supabase/route";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createJobRequestSchema, toUtcFromBengaluruLocal } from "@/lib/jobs/validation";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { buildRequirementsRow, buildScheduleRows } from "@/lib/supabase/jobs";
import type { Business, Job, JobCategory } from "@/types/database";

type Context = { params: Promise<{ jobId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });

  const auth = createRouteClient(request);
  const { data: { user } = { user: null } } = auth ? await auth.supabase.auth.getUser() : { data: { user: null } };

  try {
    const db = createAdminClient();
    const { data: jobRow, error } = await db.from("jobs").select("*").eq("id", jobId).maybeSingle();
    if (error) throw error;

    const job = jobRow as Job | null;
    const now = new Date();
    const isPublicActive =
      job &&
      job.status === "ACTIVE" &&
      new Date(job.application_deadline) > now &&
      new Date(job.vacancy_expires_at) > now;
    const isOwner = Boolean(job && user && job.owner_id === user.id);

    if (!job || (!isPublicActive && !isOwner)) {
      const notFoundRes = NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
      return auth?.finish(notFoundRes) ?? notFoundRes;
    }

    const [{ data: category }, { data: schedules }, { data: requirements }] = await Promise.all([
      db.from("job_categories").select("id, name, slug, icon").eq("id", job.category_id).maybeSingle(),
      db.from("job_schedules").select("*").eq("job_id", job.id),
      db.from("job_requirements").select("*").eq("job_id", job.id).maybeSingle(),
    ]);

    const publicJob: Record<string, unknown> = { ...job };
    delete publicJob.owner_id;
    delete publicJob.business_id;
    delete publicJob.location;
    delete publicJob.applications_count;
    delete publicJob.capacity_filled_at;

    const response = NextResponse.json({
      job: publicJob,
      category: category ?? null,
      schedules: schedules ?? [],
      requirements: requirements ?? null,
    });
    return auth?.finish(response) ?? response;
  } catch {
    const errRes = NextResponse.json({ error: "Supabase is unavailable. Vacancy details could not be loaded." }, { status: 503 });
    return auth?.finish(errRes) ?? errRes;
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = createJobRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the vacancy details." }, { status: 400 }),
    );
  }

  try {
    const { data: currentRow, error: jobErr } = await context.db
      .from("jobs")
      .select("*")
      .eq("id", jobId)
      .eq("owner_id", context.user.id)
      .in("status", ["DRAFT", "ACTIVE", "PAUSED"])
      .maybeSingle();

    if (jobErr) throw jobErr;
    const current = currentRow as Job | null;
    if (!current) return context.client.finish(NextResponse.json({ error: "This vacancy cannot be edited." }, { status: 404 }));

    const [{ data: businessRow }, { data: categoryRow }] = await Promise.all([
      context.db.from("businesses").select("*").eq("owner_id", context.user.id).maybeSingle(),
      context.db.from("job_categories").select("*").eq("id", parsed.data.job.categoryId).eq("is_active", true).maybeSingle(),
    ]);

    const business = businessRow as Business | null;
    const category = categoryRow as JobCategory | null;

    if (!business) {
      return context.client.finish(NextResponse.json({ error: "Your employer business profile could not be found." }, { status: 409 }));
    }
    if (!category) {
      return context.client.finish(NextResponse.json({ error: "Choose an active job category." }, { status: 400 }));
    }

    const input = parsed.data.job;
    const nowIso = new Date().toISOString();
    const selectedCount = current.workers_selected_count ?? 0;
    if (input.workersNeeded < selectedCount) {
      return context.client.finish(
        NextResponse.json(
          {
            error: `Workers needed cannot be reduced below the ${selectedCount} worker${selectedCount === 1 ? "" : "s"} already selected.`,
          },
          { status: 409 },
        ),
      );
    }

    const capacityReached = selectedCount > 0 && input.workersNeeded === selectedCount;
    const { error: updateErr } = await context.db
      .from("jobs")
      .update({
        business_name_snapshot: business.name,
        category_id: category.id,
        title: input.title,
        description: input.description,
        job_type: input.jobType,
        workers_needed: input.workersNeeded,
        address: input.address,
        locality: input.locality,
        city: business.city,
        latitude: input.latitude,
        longitude: input.longitude,
        pay_amount: input.payAmount,
        payment_unit: input.paymentUnit,
        payment_frequency: input.paymentFrequency,
        is_negotiable: input.isNegotiable,
        has_food: input.hasFood,
        has_accommodation: input.hasAccommodation,
        application_deadline: toUtcFromBengaluruLocal(input.applicationDeadline),
        vacancy_expires_at: toUtcFromBengaluruLocal(input.vacancyExpiresAt),
        ...(capacityReached ? { status: "FILLED", capacity_filled_at: nowIso } : { capacity_filled_at: null }),
        ...(current.status === "ACTIVE" ? { last_confirmed_at: nowIso } : {}),
      })
      .eq("id", jobId)
      .eq("owner_id", context.user.id);

    if (updateErr) throw updateErr;

    await context.db.from("job_schedules").delete().eq("job_id", jobId);
    const scheduleRows = buildScheduleRows(jobId, input.schedules);
    const reqRow = buildRequirementsRow(jobId, input.requirements);

    const [{ error: schedErr }, { error: reqErr }] = await Promise.all([
      context.db.from("job_schedules").insert(scheduleRows),
      context.db.from("job_requirements").upsert(reqRow, { onConflict: "job_id" }),
    ]);
    if (schedErr) throw schedErr;
    if (reqErr) throw reqErr;

    return context.client.finish(NextResponse.json({ ok: true }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase could not save these changes. Please try again." }, { status: 503 }),
    );
  }
}
