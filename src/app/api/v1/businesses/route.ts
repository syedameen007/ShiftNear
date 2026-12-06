import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoBusiness } from "@/lib/mongodb/models";

const businessSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(240),
  locality: z.string().trim().min(2).max(80),
  description: z.string().trim().max(1000).nullable().optional(),
  safeMeetingPoint: z.string().trim().max(240).nullable().optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  try {
    const businesses = await context.db.collection<MongoBusiness>("businesses").find({ owner_id: context.user.id }).toArray();
    return context.client.finish(NextResponse.json({ businesses: serializeMongo(businesses) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load businesses." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = businessSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check business details." }, { status: 400 }));
  }
  try {
    const now = new Date().toISOString();
    const id = randomUUID();
    const doc = await context.db.collection<MongoBusiness>("businesses").findOneAndUpdate(
      { owner_id: context.user.id },
      {
        $setOnInsert: {
          _id: id,
          id,
          owner_id: context.user.id,
          verification_status: "UNVERIFIED",
          verification_notes: null,
          verified_at: null,
          created_at: now,
        },
        $set: {
          name: parsed.data.name,
          category: parsed.data.category,
          address: parsed.data.address,
          locality: parsed.data.locality,
          city: "Bengaluru",
          description: parsed.data.description ?? null,
          safe_meeting_point: parsed.data.safeMeetingPoint ?? null,
          updated_at: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    return context.client.finish(NextResponse.json({ business: serializeMongo(doc) }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not save business profile." }, { status: 503 }));
  }
}
