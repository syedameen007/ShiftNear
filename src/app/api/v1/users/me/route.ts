import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { calculateAge, employerOnboardingSchema, workerOnboardingSchema } from "@/lib/validations/onboarding";
import { createRouteClient } from "@/lib/supabase/route";
import { getMongoClient, getMongoDatabase, withoutMongoId } from "@/lib/mongodb/client";
import type { MongoBusiness, MongoEmployerProfile, MongoJob, MongoNotificationPreferences, MongoProfile, MongoWorkerProfile } from "@/lib/mongodb/models";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { recordAuditLog } from "@/lib/audit";

const workerProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  bio: z.string().trim().max(600).nullable().optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(25).default([]),
  preferredLocalities: z.array(z.string().trim().min(2).max(80)).min(1).max(10),
  preferredCategories: z.array(z.string().trim()).max(12).optional(),
  experienceYears: z.number().min(0).max(60).nullable().optional(),
  languages: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
});

export async function GET(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ error: "Phone sign-in is not configured." }, { status: 503 });
  const {
    data: { user },
    error: authError,
  } = await client.supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  try {
    const db = await getMongoDatabase();
    const profile = await db.collection<MongoProfile>("profiles").findOne({ _id: user.id });
    if (!profile || profile.deleted_at) return client.finish(NextResponse.json({ error: "Your profile is not ready yet." }, { status: 404 }));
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
  const {
    data: { user },
    error: authError,
  } = await client.supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  try {
    const db = await getMongoDatabase();
    const profiles = db.collection<MongoProfile>("profiles");
    const profile = await profiles.findOne({ _id: user.id });
    if (!profile || profile.deleted_at) return client.finish(NextResponse.json({ error: "Your profile is not ready yet." }, { status: 404 }));
    const mongoClient = await getMongoClient();
    const session = mongoClient.startSession();
    const now = new Date().toISOString();
    try {
      if (profile.role === "worker") {
        const parsed = workerOnboardingSchema.safeParse(body);
        if (!parsed.success) {
          return client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 }));
        }
        if (calculateAge(parsed.data.dateOfBirth) < 18) {
          return client.finish(NextResponse.json({ error: "Workers must be at least 18 years old." }, { status: 400 }));
        }
        await session.withTransaction(async () => {
          await profiles.updateOne(
            { _id: user.id },
            { $set: { full_name: parsed.data.fullName, onboarding_completed_at: profile.onboarding_completed_at ?? now, updated_at: now } },
            { session },
          );
          await db.collection<MongoWorkerProfile>("worker_profiles").updateOne(
            { _id: user.id },
            {
              $set: {
                date_of_birth: parsed.data.dateOfBirth,
                preferred_localities: [parsed.data.locality],
                skills: parsed.data.skills,
                updated_at: now,
              },
            },
            { session, upsert: true },
          );
        });
      } else if (profile.role === "employer") {
        const parsed = employerOnboardingSchema.safeParse(body);
        if (!parsed.success) {
          return client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 }));
        }
        const businessId = randomUUID();
        await session.withTransaction(async () => {
          await profiles.updateOne(
            { _id: user.id },
            { $set: { full_name: parsed.data.fullName, onboarding_completed_at: profile.onboarding_completed_at ?? now, updated_at: now } },
            { session },
          );
          await db.collection<MongoEmployerProfile>("employer_profiles").updateOne(
            { _id: user.id },
            { $set: { updated_at: now } },
            { session, upsert: true },
          );
          await db.collection<MongoBusiness>("businesses").updateOne(
            { owner_id: user.id },
            {
              $setOnInsert: {
                _id: businessId,
                id: businessId,
                owner_id: user.id,
                verification_status: "UNVERIFIED",
                verification_notes: null,
                verified_at: null,
                created_at: now,
              },
              $set: {
                name: parsed.data.businessName,
                category: parsed.data.businessCategory,
                address: parsed.data.businessAddress,
                locality: parsed.data.locality,
                city: "Bengaluru",
                updated_at: now,
              },
            },
            { session, upsert: true },
          );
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

export async function PUT(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ error: "Phone sign-in is not configured." }, { status: 503 });
  const {
    data: { user },
    error: authError,
  } = await client.supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  try {
    const db = await getMongoDatabase();
    const profile = await db.collection<MongoProfile>("profiles").findOne({ _id: user.id });
    if (!profile || profile.deleted_at) return client.finish(NextResponse.json({ error: "Profile not found." }, { status: 404 }));

    if (profile.role !== "worker") {
      return client.finish(NextResponse.json({ error: "Use business settings for employer updates." }, { status: 403 }));
    }

    const parsed = workerProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid profile data." }, { status: 400 }));
    }

    const now = new Date().toISOString();
    await Promise.all([
      db.collection<MongoProfile>("profiles").updateOne(
        { _id: user.id },
        { $set: { full_name: sanitizePlainText(parsed.data.fullName, 80), updated_at: now } },
      ),
      db.collection<MongoWorkerProfile>("worker_profiles").updateOne(
        { _id: user.id },
        {
          $set: {
            bio: parsed.data.bio ? sanitizePlainText(parsed.data.bio, 600) : null,
            skills: parsed.data.skills.map((s) => sanitizePlainText(s, 40)).filter(Boolean),
            preferred_localities: parsed.data.preferredLocalities,
            ...(parsed.data.preferredCategories ? { preferred_categories: parsed.data.preferredCategories } : {}),
            ...(parsed.data.experienceYears !== undefined ? { experience_years: parsed.data.experienceYears } : {}),
            ...(parsed.data.languages ? { languages: parsed.data.languages } : {}),
            updated_at: now,
          },
        },
      ),
    ]);
    return client.finish(NextResponse.json({ ok: true }));
  } catch {
    return client.finish(NextResponse.json({ error: "Could not save profile updates." }, { status: 503 }));
  }
}

export async function DELETE(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ error: "Phone sign-in is not configured." }, { status: 503 });
  const {
    data: { user },
    error: authError,
  } = await client.supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  try {
    const db = await getMongoDatabase();
    const profile = await db.collection<MongoProfile>("profiles").findOne({ _id: user.id });
    if (!profile) return client.finish(NextResponse.json({ error: "Account not found." }, { status: 404 }));

    const nowIso = new Date().toISOString();
    const nowDate = new Date();
    await Promise.all([
      db.collection<MongoProfile>("profiles").updateOne(
        { _id: user.id },
        {
          $set: {
            full_name: "Deleted User",
            phone: null,
            avatar_url: null,
            deleted_at: nowIso,
            updated_at: nowIso,
          },
        },
      ),
      db.collection("saved_jobs").deleteMany({ user_id: user.id }),
      db.collection("worker_availability").deleteMany({ worker_id: user.id }),
      db.collection<MongoNotificationPreferences>("notification_preferences").deleteMany({ _id: user.id }),
      db.collection<MongoJob>("jobs").updateMany(
        { owner_id: user.id, status: { $in: ["DRAFT", "ACTIVE", "PAUSED"] } },
        { $set: { status: "CANCELLED", updated_at: nowDate } },
      ),
    ]);

    await recordAuditLog(db, {
      actorId: user.id,
      actorRole: profile.role,
      action: "ACCOUNT_DELETED",
      resourceType: "profile",
      resourceId: user.id,
    });

    await client.supabase.auth.signOut();
    return client.finish(NextResponse.json({ ok: true }));
  } catch {
    return client.finish(NextResponse.json({ error: "Could not delete account." }, { status: 503 }));
  }
}
