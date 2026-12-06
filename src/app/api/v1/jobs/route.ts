import { randomUUID } from "node:crypto";
import type { Sort } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createJobRequestSchema, searchJobsQuerySchema, toUtcFromBengaluruLocal } from "@/lib/jobs/validation";
import { getMongoDatabase, isMongoConfigured, serializeMongo } from "@/lib/mongodb/client";
import { buildGeoNearStage, buildJobSearchFilter, distanceKm } from "@/lib/mongodb/job-search";
import { buildRequirementsDocument, buildScheduleDocuments } from "@/lib/mongodb/jobs";
import type { MongoBusiness, MongoJob, MongoJobCategory, MongoJobSchedule } from "@/lib/mongodb/models";
import type { JobSchedule } from "@/types/database";

function apiSchedule(schedule: MongoJobSchedule): JobSchedule {
  return serializeMongo(schedule) as unknown as JobSchedule;
}

export async function GET(request: NextRequest) {
  const parsed = searchJobsQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your search filters." }, { status: 400 });
  if (!isMongoConfigured()) return NextResponse.json({ error: "MongoDB Atlas is not configured." }, { status: 503 });
  const filters = parsed.data;
  try {
    const db = await getMongoDatabase();
    const collection = db.collection<MongoJob>("jobs");
    const baseFilter = buildJobSearchFilter(filters);
    const offset = (filters.page - 1) * 20;
    let jobs: Array<MongoJob & { distance_meters?: number }>;
    let total: number;

    if (filters.sort === "nearest" && filters.latitude !== undefined && filters.longitude !== undefined) {
      const geoFilter = buildJobSearchFilter(filters, new Date(), false);
      const [aggregate] = await collection.aggregate<{ jobs: Array<MongoJob & { distance_meters: number }>; total: Array<{ count: number }> }>([
        { $geoNear: buildGeoNearStage(filters, geoFilter) },
        { $sort: { distance_meters: 1, published_at: -1, _id: 1 } },
        { $facet: { jobs: [{ $skip: offset }, { $limit: 20 }], total: [{ $count: "count" }] } },
      ]).toArray();
      jobs = aggregate?.jobs ?? [];
      total = aggregate?.total[0]?.count ?? 0;
    } else {
      const sort: Sort = filters.sort === "pay" ? { pay_amount: -1, published_at: -1, _id: 1 } : { published_at: -1, _id: 1 };
      [total, jobs] = await Promise.all([
        collection.countDocuments(baseFilter),
        collection.find(baseFilter).sort(sort).skip(offset).limit(20).toArray(),
      ]);
    }

    const categoryIds = [...new Set(jobs.map((job) => job.category_id))];
    const categories = categoryIds.length
      ? await db.collection<MongoJobCategory>("job_categories").find({ _id: { $in: categoryIds }, is_active: true }).toArray()
      : [];
    const categoryById = new Map(categories.map((category) => [category._id, category]));
    const results = jobs.flatMap((job) => {
      const category = categoryById.get(job.category_id);
      if (!category) return [];
      const fields: Record<string, unknown> = { ...job };
      delete fields.owner_id; delete fields.business_id; delete fields._id; delete fields.location; delete fields.requirements; delete fields.schedules;
      delete fields.applications_count; delete fields.capacity_filled_at;
      const rawSchedules = job.schedules;
      const distance = job.distance_meters !== undefined
        ? job.distance_meters / 1000
        : filters.latitude !== undefined && filters.longitude !== undefined
          ? distanceKm(filters.latitude, filters.longitude, job.latitude, job.longitude)
          : null;
      return [serializeMongo({
        ...fields,
        business_name: job.business_name_snapshot,
        employer_verified: job.employer_verified_snapshot,
        category_name: category.name,
        category_slug: category.slug,
        schedules: rawSchedules.map(apiSchedule),
        distance_km: distance,
        total_count: total,
      })];
    });
    return NextResponse.json({ jobs: results, total, page: filters.page, pageSize: 20 });
  } catch {
    return NextResponse.json({ error: "MongoDB Atlas is unavailable. Jobs could not be loaded." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = createJobRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the vacancy details." }, { status: 400 }));

  const db = context.db;
  try {
    const [business, category] = await Promise.all([
      db.collection<MongoBusiness>("businesses").findOne({ owner_id: context.user.id }),
      db.collection<MongoJobCategory>("job_categories").findOne({ _id: parsed.data.job.categoryId, is_active: true }),
    ]);
    if (!business) return context.client.finish(NextResponse.json({ error: "Complete your employer business profile before posting a vacancy." }, { status: 409 }));
    if (!category) return context.client.finish(NextResponse.json({ error: "Choose an active job category." }, { status: 400 }));

    const jobId = randomUUID();
    const now = new Date();
    const input = parsed.data.job;
    const schedules = buildScheduleDocuments(jobId, input.schedules, now);
    const requirements = buildRequirementsDocument(jobId, input.requirements, now);
    const document: MongoJob = {
      _id: jobId,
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
      ...(input.latitude !== null && input.longitude !== null ? { location: { type: "Point", coordinates: [input.longitude, input.latitude] } as const } : {}),
      pay_amount: input.payAmount,
      payment_unit: input.paymentUnit,
      payment_frequency: input.paymentFrequency,
      is_negotiable: input.isNegotiable,
      has_food: input.hasFood,
      has_accommodation: input.hasAccommodation,
      application_deadline: new Date(toUtcFromBengaluruLocal(input.applicationDeadline)),
      vacancy_expires_at: new Date(toUtcFromBengaluruLocal(input.vacancyExpiresAt)),
      published_at: null,
      last_confirmed_at: null,
      created_at: now,
      updated_at: now,
      schedules,
      requirements,
    };
    await db.collection<MongoJob>("jobs").insertOne(document);
    return context.client.finish(NextResponse.json({ jobId, status: "DRAFT" }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas could not save this vacancy. Please try again." }, { status: 503 }));
  }
}
