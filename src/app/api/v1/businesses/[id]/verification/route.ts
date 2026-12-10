import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import type { Business } from "@/types/database";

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
    const { data: business, error: bizErr } = await context.db
      .from("businesses")
      .select("*")
      .eq("id", id)
      .eq("owner_id", context.user.id)
      .maybeSingle();
    if (bizErr) throw bizErr;
    if (!business) return context.client.finish(NextResponse.json({ error: "Business not found." }, { status: 404 }));

    const { data: submissions, error: subErr } = await context.db
      .from("business_verifications")
      .select("*")
      .eq("business_id", id)
      .eq("owner_id", context.user.id)
      .order("submitted_at", { ascending: false })
      .limit(10);
    if (subErr) throw subErr;

    return context.client.finish(
      NextResponse.json({ business, submissions: submissions ?? [] }),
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
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check verification details." }, { status: 400 }),
    );
  }

  try {
    const { data: businessRow, error: bizErr } = await context.db
      .from("businesses")
      .select("*")
      .eq("id", id)
      .eq("owner_id", context.user.id)
      .maybeSingle();
    if (bizErr) throw bizErr;

    const business = businessRow as Business | null;
    if (!business) return context.client.finish(NextResponse.json({ error: "Business not found." }, { status: 404 }));

    if (business.verification_status === "SUSPENDED") {
      return context.client.finish(
        NextResponse.json({ error: "Suspended businesses cannot submit verification." }, { status: 403 }),
      );
    }

    const [{ data: submission, error: insErr }, { error: updErr }] = await Promise.all([
      context.db
        .from("business_verifications")
        .insert({
          business_id: business.id,
          owner_id: context.user.id,
          status: "PENDING",
          registration_type: parsed.data.registrationType,
          registration_number: parsed.data.registrationNumber,
          representative_name: parsed.data.representativeName,
          document_reference: parsed.data.documentReference ?? null,
          notes: parsed.data.notes ?? null,
        })
        .select("*")
        .single(),
      context.db
        .from("businesses")
        .update({ verification_status: "PENDING", verification_notes: null })
        .eq("id", business.id),
    ]);
    if (insErr) throw insErr;
    if (updErr) throw updErr;

    return context.client.finish(NextResponse.json({ submission }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not submit business verification." }, { status: 503 }));
  }
}
