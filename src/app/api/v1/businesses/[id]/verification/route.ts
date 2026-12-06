import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoBusiness, MongoBusinessVerification } from "@/lib/mongodb/models";

type Context = { params: Promise<{ id: string }> };

const submitVerificationSchema = z.object({
  registrationType: z.enum(["GSTIN", "UDYAM", "SHOP_ESTABLISHMENT", "FSSAI", "INDIVIDUAL_ID", "OTHER"]),
  registrationNumber: z.string().trim().min(3).max(60),
  representativeName: z.string().trim().min(2).max(100),
  documentReference: z.string().trim().min(3).max(240).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export async function GET(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;

  try {
    const business = await context.db.collection<MongoBusiness>("businesses").findOne({ _id: id, owner_id: context.user.id });
    if (!business) return context.client.finish(NextResponse.json({ error: "Business not found." }, { status: 404 }));

    const submissions = await context.db
      .collection<MongoBusinessVerification>("business_verifications")
      .find({ business_id: id, owner_id: context.user.id })
      .sort({ submitted_at: -1 })
      .limit(10)
      .toArray();

    return context.client.finish(
      NextResponse.json({ business: serializeMongo(business), submissions: serializeMongo(submissions) }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load verification history." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;

  const parsed = submitVerificationSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check verification details." }, { status: 400 }));
  }

  try {
    const business = await context.db.collection<MongoBusiness>("businesses").findOne({ _id: id, owner_id: context.user.id });
    if (!business) return context.client.finish(NextResponse.json({ error: "Business not found." }, { status: 404 }));

    if (business.verification_status === "SUSPENDED") {
      return context.client.finish(NextResponse.json({ error: "Suspended businesses cannot submit verification." }, { status: 403 }));
    }

    const now = new Date();
    const submissionId = randomUUID();
    const submission: MongoBusinessVerification = {
      _id: submissionId,
      id: submissionId,
      business_id: business.id,
      owner_id: context.user.id,
      status: "PENDING",
      registration_type: parsed.data.registrationType,
      registration_number: parsed.data.registrationNumber,
      representative_name: parsed.data.representativeName,
      document_reference: parsed.data.documentReference ?? null,
      notes: parsed.data.notes ?? null,
      admin_notes: null,
      reviewed_by: null,
      reviewed_at: null,
      submitted_at: now,
      created_at: now,
      updated_at: now,
    };

    await Promise.all([
      context.db.collection<MongoBusinessVerification>("business_verifications").insertOne(submission),
      context.db.collection<MongoBusiness>("businesses").updateOne(
        { _id: business.id },
        { $set: { verification_status: "PENDING", verification_notes: null, updated_at: now.toISOString() } },
      ),
    ]);

    return context.client.finish(NextResponse.json({ submission: serializeMongo(submission) }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not submit business verification." }, { status: 503 }));
  }
}
