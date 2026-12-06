import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { calculateAge, employerOnboardingSchema, workerOnboardingSchema } from "@/lib/validations/onboarding";
import { createRouteClient } from "@/lib/supabase/route";
import { getMongoClient, getMongoDatabase, withoutMongoId } from "@/lib/mongodb/client";
import type { MongoBusiness, MongoEmployerProfile, MongoProfile, MongoWorkerProfile } from "@/lib/mongodb/models";

export async function GET(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ error: "Phone sign-in is not configured." }, { status: 503 });
  const { data: { user }, error: authError } = await client.supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  try {
    const db = await getMongoDatabase();
    const profile = await db.collection<MongoProfile>("profiles").findOne({ _id: user.id });
    if (!profile) return client.finish(NextResponse.json({ error: "Your profile is not ready yet." }, { status: 404 }));
    let details: unknown = null;
    if (profile.role === "worker") {
      const worker = await db.collection<MongoWorkerProfile>("worker_profiles").findOne({ _id: user.id });
      details = worker ? withoutMongoId(worker) : null;
    } else if (profile.role === "employer") {
      const business = await db.collection<MongoBusiness>("businesses").findOne({ owner_id: user.id });
      details = business ? withoutMongoId(business) : null;
    }
    return client.finish(NextResponse.json({ profile: withoutMongoId(profile), details }));
  } catch {
    return client.finish(NextResponse.json({ error: "MongoDB Atlas is unavailable. Your profile could not be loaded." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ error: "Phone sign-in is not configured." }, { status: 503 });
  const { data: { user }, error: authError } = await client.supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  try {
    const db = await getMongoDatabase();
    const profiles = db.collection<MongoProfile>("profiles");
    const profile = await profiles.findOne({ _id: user.id });
    if (!profile) return client.finish(NextResponse.json({ error: "Your profile is not ready yet." }, { status: 404 }));
    const mongoClient = await getMongoClient();
    const session = mongoClient.startSession();
    const now = new Date().toISOString();
    try {
      if (profile.role === "worker") {
        const parsed = workerOnboardingSchema.safeParse(body);
        if (!parsed.success) return client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 }));
        if (calculateAge(parsed.data.dateOfBirth) < 18) return client.finish(NextResponse.json({ error: "Workers must be at least 18 years old." }, { status: 400 }));
        await session.withTransaction(async () => {
          await profiles.updateOne({ _id: user.id }, { $set: { full_name: parsed.data.fullName, onboarding_completed_at: now, updated_at: now } }, { session });
          await db.collection<MongoWorkerProfile>("worker_profiles").updateOne({ _id: user.id }, { $set: { date_of_birth: parsed.data.dateOfBirth, preferred_localities: [parsed.data.locality], skills: parsed.data.skills, updated_at: now } }, { session, upsert: true });
        });
      } else if (profile.role === "employer") {
        const parsed = employerOnboardingSchema.safeParse(body);
        if (!parsed.success) return client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 }));
        const businessId = randomUUID();
        await session.withTransaction(async () => {
          await profiles.updateOne({ _id: user.id }, { $set: { full_name: parsed.data.fullName, onboarding_completed_at: now, updated_at: now } }, { session });
          await db.collection<MongoEmployerProfile>("employer_profiles").updateOne({ _id: user.id }, { $set: { updated_at: now } }, { session, upsert: true });
          await db.collection<MongoBusiness>("businesses").updateOne({ owner_id: user.id }, {
            $setOnInsert: { _id: businessId, id: businessId, owner_id: user.id, created_at: now },
            $set: { name: parsed.data.businessName, category: parsed.data.businessCategory, address: parsed.data.businessAddress, locality: parsed.data.locality, city: "Bengaluru", updated_at: now },
          }, { session, upsert: true });
        });
      } else {
        return client.finish(NextResponse.json({ error: "This account cannot complete onboarding." }, { status: 403 }));
      }
    } finally {
      await session.endSession();
    }
    return client.finish(NextResponse.json({ ok: true, redirectTo: "/dashboard" }));
  } catch {
    return client.finish(NextResponse.json({ error: "MongoDB Atlas could not save your profile. Please try again." }, { status: 503 }));
  }
}
