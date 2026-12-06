import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoJob, MongoJobCategory, MongoSavedJob } from "@/lib/mongodb/models";

const saveSchema = z.object({ jobId: z.string().uuid() });

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  try {
    const saved = await context.db.collection<MongoSavedJob>("saved_jobs").find({ user_id: context.user.id }).sort({ created_at: -1 }).toArray();
    const ids = saved.map((item) => item.job_id);
    if (!ids.length) return context.client.finish(NextResponse.json({ jobs: [] }));
    const now = new Date();
    const jobs = await context.db.collection<MongoJob>("jobs").find({
      _id: { $in: ids }, status: "ACTIVE", application_deadline: { $gt: now }, vacancy_expires_at: { $gt: now },
    }).sort({ published_at: -1 }).toArray();
    if (!jobs.length) return context.client.finish(NextResponse.json({ jobs: [] }));
    const categoryIds = [...new Set(jobs.map((job) => job.category_id))];
    const categories = await context.db.collection<MongoJobCategory>("job_categories").find({ _id: { $in: categoryIds } }).toArray();
    const categoryName = new Map(categories.map((category) => [category._id, category.name]));
    const cards = jobs.map((job) => ({
      id: job.id, title: job.title, business_name: job.business_name_snapshot,
      employer_verified: job.employer_verified_snapshot, category_id: job.category_id,
      category_name: categoryName.get(job.category_id) ?? "Local work", job_type: job.job_type,
      workers_needed: job.workers_needed, address: job.address, locality: job.locality,
      pay_amount: job.pay_amount, payment_unit: job.payment_unit, payment_frequency: job.payment_frequency,
      is_negotiable: job.is_negotiable, has_food: job.has_food, has_accommodation: job.has_accommodation,
      application_deadline: job.application_deadline, vacancy_expires_at: job.vacancy_expires_at,
      published_at: job.published_at, distance_km: null,
    }));
    return context.client.finish(NextResponse.json({ jobs: serializeMongo(cards) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas is unavailable. Saved vacancies could not be loaded." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = saveSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: "Choose a valid vacancy to save." }, { status: 400 }));
  try {
    const now = new Date();
    const active = await context.db.collection<MongoJob>("jobs").findOne({
      _id: parsed.data.jobId, status: "ACTIVE", application_deadline: { $gt: now }, vacancy_expires_at: { $gt: now },
    }, { projection: { _id: 1 } });
    if (!active) return context.client.finish(NextResponse.json({ error: "Only active vacancies can be saved." }, { status: 409 }));
    try {
      await context.db.collection<MongoSavedJob>("saved_jobs").insertOne({ _id: randomUUID(), user_id: context.user.id, job_id: parsed.data.jobId, created_at: now });
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
    }
    return context.client.finish(NextResponse.json({ saved: true }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas could not save this vacancy." }, { status: 503 }));
  }
}
