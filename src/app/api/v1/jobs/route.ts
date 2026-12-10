import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createJobRequestSchema, searchJobsQuerySchema, toUtcFromBengaluruLocal } from "@/lib/jobs/validation";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { buildRequirementsRow, buildScheduleRows } from "@/lib/supabase/jobs";
import type { Business, JobCategory, SearchJobResult } from "@/types/database";

export async function GET(request: NextRequest) {
  const parsed = searchJobsQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your search filters." }, { status: 400 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const filters = parsed.data;
  const offset = (filters.page - 1) * 20;

  try {
    const db = createAdminClient();
    const { data, error } = await db.rpc("search_active_jobs", {
      p_query: filters.q ?? null,
      p_category_id: filters.categoryId ?? null,
      p_locality: filters.locality ?? null,
      p_job_type: filters.jobType ?? null,
      p_min_pay: filters.minPay ?? null,
      p_max_pay: filters.maxPay ?? null,
      p_start_date: filters.startDate ?? null,
      p_verified_only: filters.verifiedOnly === "true",
      p_urgent_only: filters.urgentOnly === "true",
      p_food: filters.food === "true",
      p_accommodation: filters.accommodation === "true",
      p_latitude: filters.latitude ?? null,
      p_longitude: filters.longitude ?? null,
      p_radius_km: filters.radiusKm ?? null,
      p_sort: filters.sort ?? "newest",
      p_limit: 20,
      p_offset: offset,
    });

    if (error) throw error;
    const rows = (data ?? []) as SearchJobResult[];
    const total = rows[0]?.total_count ? Number(rows[0].total_count) : 0;
    return NextResponse.json({ jobs: rows, total, page: filters.page, pageSize: 20 });
  } catch {
    return NextResponse.json({ error: "Supabase is unavailable. Jobs could not be loaded." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = createJobRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the vacancy details." }, { status: 400 }),
    );
  }

  const db = context.db;
  try {
    const [{ data: businessRow }, { data: categoryRow }] = await Promise.all([
      db.from("businesses").select("*").eq("owner_id", context.user.id).maybeSingle(),
      db.from("job_categories").select("*").eq("id", parsed.data.job.categoryId).eq("is_active", true).maybeSingle(),
    ]);

    const business = businessRow as Business | null;
    const category = categoryRow as JobCategory | null;

    if (!business) {
      return context.client.finish(
        NextResponse.json({ error: "Complete your employer business profile before posting a vacancy." }, { status: 409 }),
      );
    }
    if (!category) {
      return context.client.finish(NextResponse.json({ error: "Choose an active job category." }, { status: 400 }));
    }

    const jobId = randomUUID();
    const input = parsed.data.job;
    const { error: insertErr } = await db.from("jobs").insert({
      id: jobId,
      owner_id: context.user.id,
      business_id: business.id,
      business_name_snapshot: business.name,
      employer_verified_snapshot: business.verification_status === "VERIFIED",
      category_id: category.id,
      title: input.title,
      description: input.description,
      job_type: input.jobType,
      status: "DRAFT",
      workers_needed: input.workersNeeded,
      applications_count: 0,
      workers_selected_count: 0,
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
      published_at: null,
      last_confirmed_at: null,
    });
    if (insertErr) throw insertErr;

    const scheduleRows = buildScheduleRows(jobId, input.schedules);
    const reqRow = buildRequirementsRow(jobId, input.requirements);

    const [{ error: schedErr }, { error: reqErr }] = await Promise.all([
      db.from("job_schedules").insert(scheduleRows),
      db.from("job_requirements").insert(reqRow),
    ]);
    if (schedErr) throw schedErr;
    if (reqErr) throw reqErr;

    return context.client.finish(NextResponse.json({ jobId, status: "DRAFT" }, { status: 201 }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase could not save this vacancy. Please try again." }, { status: 503 }),
    );
  }
}
