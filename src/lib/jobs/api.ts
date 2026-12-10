import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile, UserRole } from "@/types/database";
import { createRouteClient } from "@/lib/supabase/route";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";

export async function getJobApiContext(
  request: NextRequest,
  requiredRole?: UserRole,
  options?: { allowIncompleteOnboarding?: boolean },
) {
  const client = createRouteClient(request);
  if (!client || !isSupabaseAdminConfigured()) {
    return { response: NextResponse.json({ error: "Supabase is not configured." }, { status: 503 }) } as const;
  }

  const {
    data: { user },
    error: authError,
  } = await client.supabase.auth.getUser();
  if (authError || !user) {
    return { response: client.finish(NextResponse.json({ error: "Sign in to continue." }, { status: 401 })) } as const;
  }

  let db: SupabaseClient;
  let profile: Profile | null = null;
  try {
    db = createAdminClient();
    const { data, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    profile = data as Profile | null;
  } catch {
    return {
      response: client.finish(NextResponse.json({ error: "Supabase is unavailable. Please try again shortly." }, { status: 503 })),
    } as const;
  }

  if (!profile || profile.deleted_at) {
    return { response: client.finish(NextResponse.json({ error: "Your account profile is not ready yet." }, { status: 404 })) } as const;
  }
  if (profile.is_suspended) {
    return {
      response: client.finish(
        NextResponse.json(
          { error: profile.suspended_reason || "This account is currently suspended. Contact ShiftNear support." },
          { status: 403 },
        ),
      ),
    } as const;
  }
  if (requiredRole && profile.role !== requiredRole) {
    return {
      response: client.finish(NextResponse.json({ error: "This action is not available for your account." }, { status: 403 })),
    } as const;
  }
  if (!options?.allowIncompleteOnboarding && !profile.onboarding_completed_at && profile.role !== "admin") {
    return {
      response: client.finish(NextResponse.json({ error: "Complete your profile before continuing." }, { status: 409 })),
    } as const;
  }

  return { client, user, profile, db } as const;
}

export function apiError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function readJson(request: NextRequest): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const authHeader = request.headers.get("authorization");
  const cronHeader = request.headers.get("x-cron-secret");
  return authHeader === `Bearer ${secret}` || cronHeader === secret;
}
