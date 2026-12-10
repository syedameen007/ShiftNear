import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import type { Job, JobCategory } from "@/types/database";

const saveSchema = z.object({ jobId: z.string().uuid() });

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;

  try {
    const { data: savedRows, error: savedErr } = await context.db
      .from("saved_jobs")
      .select("job_id")
      .eq("user_id", context.user.id)
      .order("created_at", { ascending: false });
    if (savedErr) throw savedErr;

    const ids = (savedRows ?? []).map((item: { job_id: string }) => item.job_id);
    if (!ids.length) return context.client.finish(NextResponse.json({ jobs: [] }));

    const nowIso = new Date().toISOString();
    const { data: jobRows, error: jobsErr } = await context.db
      .from("jobs")
      .select("*")
      .in("id", ids)
      .eq("status", "ACTIVE")
      .gt("application_deadline", nowIso)
      .gt("vacancy_expires_at", nowIso)
      .order("published_at", { ascending: false });
    if (jobsErr) throw jobsErr;

    const jobs = (jobRows ?? []) as Job[];
    if (!jobs.length) return context.client.finish(NextResponse.json({ jobs: [] }));

    const categoryIds = [...new Set(jobs.map((job) => job.category_id))];
    const { data: catRows } = await context.db
      .from("job_categories")
      .select("id, name")
      .in("id", categoryIds);

    const categoryName = new Map(
      ((catRows ?? []) as Pick<JobCategory, "id" | "name">[]).map((category) => [category.id, category.name]),
    );

    const cards = jobs.map((job) => ({
      id: job.id,
      title: job.title,
      business_name: job.business_name_snapshot,
      employer_verified: job.employer_verified_snapshot,
      category_id: job.category_id,
      category_name: categoryName.get(job.category_id) ?? "Local work",
      job_type: job.job_type,
      workers_needed: job.workers_needed,
      address: job.address,
      locality: job.locality,
      pay_amount: job.pay_amount,
      payment_unit: job.payment_unit,
      payment_frequency: job.payment_frequency,
      is_negotiable: job.is_negotiable,
      has_food: job.has_food,
      has_accommodation: job.has_accommodation,
      application_deadline: job.application_deadline,
      vacancy_expires_at: job.vacancy_expires_at,
      published_at: job.published_at,
      distance_km: null,
    }));

    return context.client.finish(NextResponse.json({ jobs: cards }));
  } catch {
    return context.client.finish(
      NextResponse.json({ error: "Supabase is unavailable. Saved vacancies could not be loaded." }, { status: 503 }),
    );
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = saveSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Choose a valid vacancy to save." }, { status: 400 }));
  }

  try {
    const nowIso = new Date().toISOString();
    const { data: active, error: jobErr } = await context.db
      .from("jobs")
      .select("id")
      .eq("id", parsed.data.jobId)
      .eq("status", "ACTIVE")
      .gt("application_deadline", nowIso)
      .gt("vacancy_expires_at", nowIso)
      .maybeSingle();

    if (jobErr) throw jobErr;
    if (!active) {
      return context.client.finish(NextResponse.json({ error: "Only active vacancies can be saved." }, { status: 409 }));
    }

    const { error: insertErr } = await context.db
      .from("saved_jobs")
      .upsert({ user_id: context.user.id, job_id: parsed.data.jobId }, { onConflict: "user_id,job_id", ignoreDuplicates: true });
    if (insertErr) throw insertErr;

    return context.client.finish(NextResponse.json({ saved: true }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Supabase could not save this vacancy." }, { status: 503 }));
  }
}
