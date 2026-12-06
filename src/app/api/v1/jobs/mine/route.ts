import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoJob } from "@/lib/mongodb/models";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  try {
    const jobs = context.db.collection<MongoJob>("jobs");
    const now = new Date();
    await jobs.updateMany({ owner_id: context.user.id, status: { $in: ["ACTIVE", "PAUSED"] }, $or: [
      { application_deadline: { $lte: now } }, { vacancy_expires_at: { $lte: now } },
    ] }, { $set: { status: "EXPIRED", updated_at: now } });
    const records = await jobs.find({ owner_id: context.user.id }).sort({ created_at: -1 }).toArray();
    const result = records.map((job) => {
      const fields: Record<string, unknown> = { ...job };
      delete fields._id; delete fields.location; delete fields.schedules; delete fields.requirements;
      return serializeMongo(fields);
    });
    return context.client.finish(NextResponse.json({ jobs: result }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "MongoDB Atlas is unavailable. Your vacancies could not be loaded." }, { status: 503 }));
  }
}
