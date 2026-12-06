import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoReminderLog } from "@/lib/mongodb/models";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  try {
    const logs = await context.db.collection<MongoReminderLog>("reminder_logs").find({}).sort({ created_at: -1 }).limit(100).toArray();
    return context.client.finish(NextResponse.json({ logs: serializeMongo(logs) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load reminder logs." }, { status: 503 }));
  }
}
