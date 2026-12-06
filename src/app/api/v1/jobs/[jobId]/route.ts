import { NextRequest, NextResponse } from "next/server";
import { createRouteClient } from "@/lib/supabase/route";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createJobRequestSchema, toUtcFromBengaluruLocal } from "@/lib/jobs/validation";
import { buildRequirementsDocument, buildScheduleDocuments } from "@/lib/mongodb/jobs";
import { getMongoDatabase, isMongoConfigured, serializeMongo } from "@/lib/mongodb/client";
import type { MongoBusiness, MongoJob, MongoJobCategory } from "@/lib/mongodb/models";

type Context = { params: Promise<{ jobId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  if (!isMongoConfigured()) return NextResponse.json({ error: "MongoDB Atlas is not configured." }, { status: 503 });
  const auth = createRouteClient(request);
  const { data: { user } = { user: null } } = auth ? await auth.supabase.auth.getUser() : { data: { user: null } };
  try {
    const db = await getMongoDatabase();
    const now = new Date();
    const visibility: Record<string, unknown>[] = [{ status: "ACTIVE", application_deadline: { $gt: now }, vacancy_expires_at: { $gt: now } }];
    if (user) visibility.push({ owner_id: user.id });
    const job = await db.collection<MongoJob>("jobs").findOne({ _id: jobId, $or: visibility });
    if (!job) return auth?.finish(NextResponse.json({ error: "Vacancy not found." }, { status: 404 })) ?? NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
    const category = await db.collection<MongoJobCategory>("job_categories").findOne({ _id: job.category_id });
    const publicJob: Record<string, unknown> = { ...job };
    delete publicJob._id; delete publicJob.owner_id; delete publicJob.business_id;
    delete publicJob.location; delete publicJob.schedules; delete publicJob.requirements;
    delete publicJob.applications_count; delete publicJob.capacity_filled_at;
    const response = NextResponse.json({ job: serializeMongo(publicJob), category: category ? serializeMongo({ id: category.id, name: category.name, slug: category.slug, icon: category.icon }) : null, schedules: serializeMongo(job.schedules), requirements: serializeMongo(job.requirements) });
    return auth?.finish(response) ?? response;
  } catch {
    return auth?.finish(NextResponse.json({ error: "MongoDB Atlas is unavailable. Vacancy details could not be loaded." }, { status: 503 })) ?? NextResponse.json({ error: "MongoDB Atlas is unavailable. Vacancy details could not be loaded." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const { jobId } = await params;
  if (!uuidPattern.test(jobId)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404 });
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = createJobRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the vacancy details." }, { status: 400 }));

  try {
    const jobs = context.db.collection<MongoJob>("jobs");
    const current = await jobs.findOne({ _id: jobId, owner_id: context.user.id, status: { $in: ["DRAFT", "ACTIVE", "PAUSED"] } });
    if (!current) return context.client.finish(NextResponse.json({ error: "This vacancy cannot be edited." }, { status: 404 }));
    const [business, category] = await Promise.all([
      context.db.collection<MongoBusiness>("businesses").findOne({ owner_id: context.user.id }),
      context.db.collection<MongoJobCategory>("job_categories").findOne({ _id: parsed.data.job.categoryId, is_active: true }),
    ]);
    if (!business) return context.client.finish(NextResponse.json({ error: "Your employer business profile could not be found." }, { status: 409 }));
    if (!category) return context.client.finish(NextResponse.json({ error: "Choose an active job category." }, { status: 400 }));

    const input = parsed.data.job;
    const now = new Date();
    const selectedCount = current.workers_selected_count ?? 0;
    if (input.workersNeeded < selectedCount) return context.client.finish(NextResponse.json({ error: `Workers needed cannot be reduced below the ${selectedCount} worker${selectedCount === 1 ? "" : "s"} already selected.` }, { status: 409 }));
    const capacityReached = selectedCount > 0 && input.workersNeeded === selectedCount;
    const set: Partial<MongoJob> = {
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
      application_deadline: new Date(toUtcFromBengaluruLocal(input.applicationDeadline)),
      vacancy_expires_at: new Date(toUtcFromBengaluruLocal(input.vacancyExpiresAt)),
      schedules: buildScheduleDocuments(jobId, input.schedules, now),
      requirements: buildRequirementsDocument(jobId, input.requirements, now),
      updated_at: now,
      ...(capacityReached ? { status: "FILLED" as const, capacity_filled_at: now } : { capacity_filled_at: null }),
      ...(current.status === "ACTIVE" ? { last_confirmed_at: now } : {}),
    };
    const update = input.latitude !== null && input.longitude !== null
      ? { $set: { ...set, location: { type: "Point" as const, coordinates: [input.longitude, input.latitude] as [number, number] } } }
      : { $set: set, $unset: { location: "" as const } };
    await jobs.updateOne({ _id: jobId, owner_id: context.user.id }, update);
    return context.client.finish(NextResponse.json({ ok: true }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas could not save these changes. Please try again." }, { status: 503 }));
  }
}
