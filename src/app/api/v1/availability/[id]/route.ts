import { NextRequest, NextResponse } from "next/server";
import { availabilitySchema } from "@/lib/availability/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";

type Context = { params: Promise<{ id: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Availability entry not found." }, { status: 404 });
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = availabilitySchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid availability data." }, { status: 400 }),
    );
  }

  try {
    const { data, error } = await context.db
      .from("worker_availability")
      .update({
        kind: parsed.data.kind,
        date: parsed.data.kind === "DATE" ? parsed.data.date ?? null : null,
        day_of_week: parsed.data.kind === "RECURRING" ? parsed.data.dayOfWeek ?? null : null,
        start_time: parsed.data.startTime,
        end_time: parsed.data.endTime,
        is_available: parsed.data.isAvailable,
        notes: parsed.data.notes ?? null,
      })
      .eq("id", id)
      .eq("worker_id", context.user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return context.client.finish(NextResponse.json({ error: "Availability entry not found." }, { status: 404 }));
    return context.client.finish(NextResponse.json({ availability: data }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update availability entry." }, { status: 503 }));
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Availability entry not found." }, { status: 404 });
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;

  try {
    const { data, error } = await context.db
      .from("worker_availability")
      .delete()
      .eq("id", id)
      .eq("worker_id", context.user.id)
      .select("id");

    if (error) throw error;
    if (!data || data.length === 0) {
      return context.client.finish(NextResponse.json({ error: "Availability entry not found." }, { status: 404 }));
    }
    return context.client.finish(NextResponse.json({ ok: true }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not remove availability entry." }, { status: 503 }));
  }
}
