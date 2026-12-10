import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { calculateAge, employerOnboardingSchema, workerOnboardingSchema } from "@/lib/validations/onboarding";
import { createRouteClient } from "@/lib/supabase/route";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import type { Profile } from "@/types/database";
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
  if (!client || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const {
    data: { user },
    error: authError,
  } = await client.supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  try {
    const db = createAdminClient();
    const { data: profile, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;
    const typedProfile = profile as Profile | null;
    if (!typedProfile || typedProfile.deleted_at) {
      return client.finish(NextResponse.json({ error: "Your profile is not ready yet." }, { status: 404 }));
    }

    let details: unknown = null;
    if (typedProfile.role === "worker") {
      const { data: worker } = await db
        .from("worker_profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      details = worker ?? null;
    } else if (typedProfile.role === "employer") {
      const { data: business } = await db
        .from("businesses")
        .select("*")
        .eq("owner_id", user.id)
        .maybeSingle();
      details = business ?? null;
    }
    return client.finish(NextResponse.json({ profile: typedProfile, details }));
  } catch {
    return client.finish(
      NextResponse.json({ error: "Supabase is unavailable. Your profile could not be loaded." }, { status: 503 }),
    );
  }
}

export async function PATCH(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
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
    const db = createAdminClient();
    const { data: profileRow, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    const profile = profileRow as Profile | null;
    if (!profile || profile.deleted_at) {
      return client.finish(NextResponse.json({ error: "Your profile is not ready yet." }, { status: 404 }));
    }

    const now = new Date().toISOString();
    if (profile.role === "worker") {
      const parsed = workerOnboardingSchema.safeParse(body);
      if (!parsed.success) {
        return client.finish(
          NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 }),
        );
      }
      if (calculateAge(parsed.data.dateOfBirth) < 18) {
        return client.finish(NextResponse.json({ error: "Workers must be at least 18 years old." }, { status: 400 }));
      }
      const { error: profileErr } = await db
        .from("profiles")
        .update({
          full_name: parsed.data.fullName,
          onboarding_completed_at: profile.onboarding_completed_at ?? now,
        })
        .eq("id", user.id);
      if (profileErr) throw profileErr;

      const { error: workerErr } = await db
        .from("worker_profiles")
        .upsert(
          {
            id: user.id,
            date_of_birth: parsed.data.dateOfBirth,
            preferred_localities: [parsed.data.locality],
            skills: parsed.data.skills,
          },
          { onConflict: "id" },
        );
      if (workerErr) throw workerErr;
    } else if (profile.role === "employer") {
      const parsed = employerOnboardingSchema.safeParse(body);
      if (!parsed.success) {
        return client.finish(
          NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 }),
        );
      }
      const { error: profileErr } = await db
        .from("profiles")
        .update({
          full_name: parsed.data.fullName,
          onboarding_completed_at: profile.onboarding_completed_at ?? now,
        })
        .eq("id", user.id);
      if (profileErr) throw profileErr;

      const { error: empErr } = await db
        .from("employer_profiles")
        .upsert({ id: user.id }, { onConflict: "id" });
      if (empErr) throw empErr;

      const { error: bizErr } = await db.from("businesses").upsert(
        {
          owner_id: user.id,
          name: parsed.data.businessName,
          category: parsed.data.businessCategory,
          address: parsed.data.businessAddress,
          locality: parsed.data.locality,
          city: "Bengaluru",
        },
        { onConflict: "owner_id" },
      );
      if (bizErr) throw bizErr;
    } else {
      return client.finish(NextResponse.json({ error: "This account cannot complete onboarding." }, { status: 403 }));
    }

    return client.finish(NextResponse.json({ ok: true, redirectTo: "/dashboard" }));
  } catch {
    return client.finish(
      NextResponse.json({ error: "Supabase could not save your profile. Please try again." }, { status: 503 }),
    );
  }
}

export async function PUT(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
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
    const db = createAdminClient();
    const { data: profileRow, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    const profile = profileRow as Profile | null;
    if (!profile || profile.deleted_at) {
      return client.finish(NextResponse.json({ error: "Profile not found." }, { status: 404 }));
    }

    if (profile.role !== "worker") {
      return client.finish(NextResponse.json({ error: "Use business settings for employer updates." }, { status: 403 }));
    }

    const parsed = workerProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return client.finish(
        NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid profile data." }, { status: 400 }),
      );
    }

    const workerUpdates: Record<string, unknown> = {
      bio: parsed.data.bio ? sanitizePlainText(parsed.data.bio, 600) : null,
      skills: parsed.data.skills.map((s) => sanitizePlainText(s, 40)).filter(Boolean),
      preferred_localities: parsed.data.preferredLocalities,
    };
    if (parsed.data.preferredCategories) workerUpdates.preferred_categories = parsed.data.preferredCategories;
    if (parsed.data.experienceYears !== undefined) workerUpdates.experience_years = parsed.data.experienceYears;
    if (parsed.data.languages) workerUpdates.languages = parsed.data.languages;

    const [{ error: pErr }, { error: wErr }] = await Promise.all([
      db
        .from("profiles")
        .update({ full_name: sanitizePlainText(parsed.data.fullName, 80) })
        .eq("id", user.id),
      db.from("worker_profiles").update(workerUpdates).eq("id", user.id),
    ]);
    if (pErr) throw pErr;
    if (wErr) throw wErr;

    return client.finish(NextResponse.json({ ok: true }));
  } catch {
    return client.finish(NextResponse.json({ error: "Could not save profile updates." }, { status: 503 }));
  }
}

export async function DELETE(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const {
    data: { user },
    error: authError,
  } = await client.supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  try {
    const db = createAdminClient();
    const { data: profileRow, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    const profile = profileRow as Profile | null;
    if (!profile) return client.finish(NextResponse.json({ error: "Account not found." }, { status: 404 }));

    const nowIso = new Date().toISOString();
    await Promise.all([
      db
        .from("profiles")
        .update({
          full_name: "Deleted User",
          phone: null,
          avatar_url: null,
          deleted_at: nowIso,
        })
        .eq("id", user.id),
      db.from("saved_jobs").delete().eq("user_id", user.id),
      db.from("worker_availability").delete().eq("worker_id", user.id),
      db.from("notification_preferences").delete().eq("user_id", user.id),
      db
        .from("jobs")
        .update({ status: "CANCELLED" })
        .eq("owner_id", user.id)
        .in("status", ["DRAFT", "ACTIVE", "PAUSED"]),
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
