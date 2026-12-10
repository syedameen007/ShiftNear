import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const { data, error } = await context.db
      .from("reminder_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return context.client.finish(NextResponse.json({ logs: data ?? [] }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load reminder logs." }, { status: 503 }));
  }
}
