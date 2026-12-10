import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/jobs/api";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { processVacancyRemindersAndExpiry } from "@/lib/vacancies/reminders";

export async function POST(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized cron request." }, { status: 401 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  try {
    const db = createAdminClient();
    const summary = await processVacancyRemindersAndExpiry(db);
    return NextResponse.json({ ok: true, summary });
  } catch {
    return NextResponse.json({ error: "Vacancy reminder sweep failed." }, { status: 503 });
  }
}

export const GET = POST;
