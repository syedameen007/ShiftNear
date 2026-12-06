import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/jobs/api";
import { getMongoDatabase, isMongoConfigured } from "@/lib/mongodb/client";
import type { MongoJob } from "@/lib/mongodb/models";

export async function POST(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized cron request." }, { status: 401 });
  }
  if (!isMongoConfigured()) {
    return NextResponse.json({ error: "MongoDB Atlas is not configured." }, { status: 503 });
  }
  try {
    const db = await getMongoDatabase();
    const now = new Date();
    const res = await db.collection<MongoJob>("jobs").updateMany(
      { status: { $in: ["ACTIVE", "PAUSED"] }, vacancy_expires_at: { $lte: now } },
      { $set: { status: "EXPIRED", updated_at: now } },
    );
    return NextResponse.json({ ok: true, expiredCount: res.modifiedCount });
  } catch {
    return NextResponse.json({ error: "Vacancy expiry sweep failed." }, { status: 503 });
  }
}

export const GET = POST;
