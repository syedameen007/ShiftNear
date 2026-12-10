import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";

type Context = { params: Promise<{ id: string }> };

const patchBusinessSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().min(5).max(240).optional(),
  locality: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  safeMeetingPoint: z.string().trim().max(240).nullable().optional(),
});

export async function PATCH(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = patchBusinessSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check business details." }, { status: 400 }),
    );
  }

  try {
    const updateFields: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updateFields.name = parsed.data.name;
    if (parsed.data.category !== undefined) updateFields.category = parsed.data.category;
    if (parsed.data.address !== undefined) updateFields.address = parsed.data.address;
    if (parsed.data.locality !== undefined) updateFields.locality = parsed.data.locality;
    if (parsed.data.description !== undefined) updateFields.description = parsed.data.description;
    if (parsed.data.safeMeetingPoint !== undefined) updateFields.safe_meeting_point = parsed.data.safeMeetingPoint;

    const { data: updated, error } = await context.db
      .from("businesses")
      .update(updateFields)
      .eq("id", id)
      .eq("owner_id", context.user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!updated) return context.client.finish(NextResponse.json({ error: "Business not found." }, { status: 404 }));

    if (parsed.data.name) {
      await context.db
        .from("jobs")
        .update({ business_name_snapshot: parsed.data.name })
        .eq("owner_id", context.user.id)
        .in("status", ["DRAFT", "ACTIVE", "PAUSED"]);
    }

    return context.client.finish(NextResponse.json({ business: updated }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update business profile." }, { status: 503 }));
  }
}
