import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { nextAssignmentStatus } from "@/lib/assignments/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoAssignment, MongoAssignmentEvent } from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";

type Context = { params: Promise<{ id: string }> };

const patchAssignmentSchema = z.object({
  action: z.enum(["confirm", "cancel", "dispute"]),
  note: z.string().trim().max(500).optional(),
});

export async function PATCH(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const parsed = patchAssignmentSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Choose confirm, cancel or dispute." }, { status: 400 }));
  }

  try {
    const assignment = await context.db.collection<MongoAssignment>("assignments").findOne({ _id: id });
    if (!assignment) return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));

    const isOwner = assignment.worker_id === context.user.id || assignment.employer_id === context.user.id;
    if (!isOwner && context.profile.role !== "admin") {
      return context.client.finish(NextResponse.json({ error: "Access denied." }, { status: 403 }));
    }

    const nextStatus = nextAssignmentStatus(assignment.status, parsed.data.action, context.profile.role);
    if (!nextStatus) {
      return context.client.finish(
        NextResponse.json({ error: `Cannot ${parsed.data.action} an assignment in ${assignment.status} status.` }, { status: 409 }),
      );
    }

    const now = new Date();
    const setFields: Record<string, unknown> = { status: nextStatus, updated_at: now };
    if (nextStatus === "CONFIRMED") setFields.worker_confirmed_at = now;
    if (nextStatus === "CANCELLED") setFields.cancelled_at = now;

    const updated = await context.db
      .collection<MongoAssignment>("assignments")
      .findOneAndUpdate({ _id: id, status: assignment.status }, { $set: setFields }, { returnDocument: "after" });
    if (!updated) return context.client.finish(NextResponse.json({ error: "Assignment state changed. Refresh and try again." }, { status: 409 }));

    const eventId = randomUUID();
    await context.db.collection<MongoAssignmentEvent>("assignment_events").insertOne({
      _id: eventId,
      id: eventId,
      assignment_id: id,
      job_id: assignment.job_id,
      actor_id: context.user.id,
      actor_role: context.profile.role,
      event_type: `ASSIGNMENT_${nextStatus}`,
      from_status: assignment.status,
      to_status: nextStatus,
      note: parsed.data.note ?? null,
      created_at: now,
    });

    const recipientId = context.user.id === assignment.worker_id ? assignment.employer_id : assignment.worker_id;
    if (nextStatus === "CONFIRMED") {
      await createNotification(context.db, {
        userId: assignment.employer_id,
        type: "AVAILABILITY_CONFIRMED",
        title: `Shift confirmed: ${assignment.job_title_snapshot ?? "Assignment"}`,
        body: `${assignment.worker_name_snapshot ?? "Worker"} confirmed their shift availability.`,
        actionUrl: "/employer/assignments",
      }).catch(() => undefined);
    } else {
      await createNotification(context.db, {
        userId: recipientId,
        type: "SHIFT_REMINDER",
        title: `Assignment ${nextStatus.toLowerCase()}: ${assignment.job_title_snapshot ?? "Shift"}`,
        body: parsed.data.note || `Status updated to ${nextStatus.toLowerCase()}.`,
        actionUrl: context.user.id === assignment.worker_id ? "/employer/assignments" : "/assignments",
      }).catch(() => undefined);
    }

    return context.client.finish(NextResponse.json({ assignment: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update assignment." }, { status: 503 }));
  }
}
