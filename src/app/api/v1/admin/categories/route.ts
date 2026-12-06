import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoJobCategory } from "@/lib/mongodb/models";

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(4).max(240),
  icon: z.string().trim().min(1).max(40).default("Briefcase"),
  displayOrder: z.number().int().min(1).max(999).default(50),
});

const patchCategorySchema = z.object({
  categoryId: z.string().uuid(),
  isActive: z.boolean(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  try {
    const categories = await context.db
      .collection<MongoJobCategory>("job_categories")
      .find({})
      .sort({ display_order: 1 })
      .toArray();
    return context.client.finish(NextResponse.json({ categories: serializeMongo(categories) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load categories." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = createCategorySchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid category." }, { status: 400 }));

  try {
    const now = new Date().toISOString();
    const id = randomUUID();
    const category: MongoJobCategory = {
      _id: id,
      id,
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description,
      icon: parsed.data.icon,
      is_active: true,
      display_order: parsed.data.displayOrder,
      created_at: now,
      updated_at: now,
    };
    await context.db.collection<MongoJobCategory>("job_categories").insertOne(category);
    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: "CATEGORY_CREATED",
      resourceType: "job_category",
      resourceId: id,
    });
    return context.client.finish(NextResponse.json({ category: serializeMongo(category) }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not create category (slug may already exist)." }, { status: 409 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = patchCategorySchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: "Invalid category update." }, { status: 400 }));

  try {
    const updated = await context.db.collection<MongoJobCategory>("job_categories").findOneAndUpdate(
      { _id: parsed.data.categoryId },
      { $set: { is_active: parsed.data.isActive, updated_at: new Date().toISOString() } },
      { returnDocument: "after" },
    );
    if (!updated) return context.client.finish(NextResponse.json({ error: "Category not found." }, { status: 404 }));
    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: parsed.data.isActive ? "CATEGORY_ENABLED" : "CATEGORY_DISABLED",
      resourceType: "job_category",
      resourceId: parsed.data.categoryId,
    });
    return context.client.finish(NextResponse.json({ category: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update category." }, { status: 503 }));
  }
}
