import { NextResponse, type NextRequest } from "next/server";
import type { UserRole } from "@/types/database";
import { createRouteClient } from "@/lib/supabase/route";
import { getMongoDatabase, isMongoConfigured } from "@/lib/mongodb/client";
import type { MongoProfile } from "@/lib/mongodb/models";
import type { Db } from "mongodb";

export async function getJobApiContext(request: NextRequest, requiredRole?: UserRole) {
  const client = createRouteClient(request);
  if (!client) return { response: NextResponse.json({ error: "Phone sign-in is not configured." }, { status: 503 }) } as const;
  const { data: { user }, error: authError } = await client.supabase.auth.getUser();
  if (authError || !user) return { response: client.finish(NextResponse.json({ error: "Sign in to continue." }, { status: 401 })) } as const;
  if (!isMongoConfigured()) return { response: client.finish(NextResponse.json({ error: "MongoDB Atlas is not configured." }, { status: 503 })) } as const;

  let db: Db;
  let profile: MongoProfile | null;
  try {
    db = await getMongoDatabase();
    profile = await db.collection<MongoProfile>("profiles").findOne({ _id: user.id });
  } catch {
    return { response: client.finish(NextResponse.json({ error: "MongoDB Atlas is unavailable. Please try again shortly." }, { status: 503 })) } as const;
  }
  if (!profile) return { response: client.finish(NextResponse.json({ error: "Your account profile is not ready yet." }, { status: 404 })) } as const;
  if (requiredRole && profile.role !== requiredRole) {
    return { response: client.finish(NextResponse.json({ error: "This action is not available for your account." }, { status: 403 })) } as const;
  }
  if (!profile.onboarding_completed_at) {
    return { response: client.finish(NextResponse.json({ error: "Complete your profile before continuing." }, { status: 409 })) } as const;
  }
  return { client, user, profile, db } as const;
}

export function apiError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function readJson(request: NextRequest): Promise<unknown | null> {
  try { return await request.json(); } catch { return null; }
}
