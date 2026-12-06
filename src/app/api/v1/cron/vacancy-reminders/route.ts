import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/jobs/api";
import { getMongoDatabase, isMongoConfigured } from "@/lib/mongodb/client";
import { processVacancyRemindersAndExpiry } from "@/lib/vacancies/reminders";

export async function POST(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized cron request." }, { status: 401 });
  }
  if (!isMongoConfigured()) {
    return NextResponse.json({ error: "MongoDB Atlas is not configured." }, { status: 503 });
  }
  try {
    const db = await getMongoDatabase();
    const summary = await processVacancyRemindersAndExpiry(db);
    return NextResponse.json({ ok: true, summary });
  } catch {
    return NextResponse.json({ error: "Vacancy reminder sweep failed." }, { status: 503 });
  }
}

export const GET = POST;
