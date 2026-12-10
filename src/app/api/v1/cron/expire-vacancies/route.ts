import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/jobs/api";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized cron request." }, { status: 401 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  try {
    const db = createAdminClient();
    const nowIso = new Date().toISOString();
    const { data, error } = await db
      .from("jobs")
      .update({ status: "EXPIRED" })
      .in("status", ["ACTIVE", "PAUSED"])
      .lte("vacancy_expires_at", nowIso)
      .select("id");

    if (error) throw error;
    return NextResponse.json({ ok: true, expiredCount: data?.length ?? 0 });
  } catch {
    return NextResponse.json({ error: "Vacancy expiry sweep failed." }, { status: 503 });
  }
}

export const GET = POST;
