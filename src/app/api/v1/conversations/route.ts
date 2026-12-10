import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import type { Application, Job, Profile } from "@/types/database";

const createConversationSchema = z.object({
  jobId: z.string().uuid(),
  applicationId: z.string().uuid().optional(),
  workerId: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    let query = context.db
      .from("conversations")
      .select("*")
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .order("updated_at", { ascending: false })
      .limit(50);

    if (context.profile.role === "worker") {
      query = query.eq("worker_id", context.user.id);
    } else if (context.profile.role === "employer") {
      query = query.eq("employer_id", context.user.id);
    }

    const { data, error } = await query;
    if (error) throw error;
    return context.client.finish(NextResponse.json({ conversations: data ?? [] }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load conversations." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const parsed = createConversationSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Choose a valid job or application." }, { status: 400 }));
  }

  try {
    const { data: jobRow, error: jobErr } = await context.db
      .from("jobs")
      .select("*")
      .eq("id", parsed.data.jobId)
      .maybeSingle();
    if (jobErr) throw jobErr;
    const job = jobRow as Job | null;
    if (!job) return context.client.finish(NextResponse.json({ error: "Vacancy not found." }, { status: 404 }));

    let workerId = context.user.id;
    const employerId = job.owner_id;
    let application: (Application & { worker_id: string }) | null = null;

    if (context.profile.role === "worker") {
      const { data: appRow } = await context.db
        .from("applications")
        .select("*")
        .eq("job_id", job.id)
        .eq("worker_id", context.user.id)
        .maybeSingle();
      application = appRow as (Application & { worker_id: string }) | null;
      if (!application) {
        return context.client.finish(
          NextResponse.json({ error: "Apply to this vacancy before messaging the employer." }, { status: 403 }),
        );
      }
      workerId = context.user.id;
    } else if (context.profile.role === "employer") {
      if (job.owner_id !== context.user.id) {
        return context.client.finish(
          NextResponse.json({ error: "You can only message applicants for your own vacancies." }, { status: 403 }),
        );
      }
      if (parsed.data.applicationId) {
        const { data: appRow } = await context.db
          .from("applications")
          .select("*")
          .eq("id", parsed.data.applicationId)
          .eq("job_id", job.id)
          .eq("employer_id", context.user.id)
          .maybeSingle();
        application = appRow as (Application & { worker_id: string }) | null;
      } else if (parsed.data.workerId) {
        const { data: appRow } = await context.db
          .from("applications")
          .select("*")
          .eq("job_id", job.id)
          .eq("worker_id", parsed.data.workerId)
          .eq("employer_id", context.user.id)
          .maybeSingle();
        application = appRow as (Application & { worker_id: string }) | null;
      }
      if (!application) {
        return context.client.finish(NextResponse.json({ error: "Applicant record not found for this vacancy." }, { status: 404 }));
      }
      workerId = application.worker_id;
    } else {
      return context.client.finish(NextResponse.json({ error: "Only workers and employers can start job chats." }, { status: 403 }));
    }

    const { data: block } = await context.db
      .from("blocked_users")
      .select("id")
      .or(
        `and(blocker_id.eq.${workerId},blocked_id.eq.${employerId}),and(blocker_id.eq.${employerId},blocked_id.eq.${workerId})`,
      )
      .limit(1)
      .maybeSingle();

    if (block) {
      return context.client.finish(
        NextResponse.json({ error: "Messaging is unavailable because one party has blocked the other." }, { status: 403 }),
      );
    }

    const { data: existingConv } = await context.db
      .from("conversations")
      .select("*")
      .eq("job_id", job.id)
      .eq("worker_id", workerId)
      .eq("employer_id", employerId)
      .maybeSingle();

    if (existingConv) {
      return context.client.finish(NextResponse.json({ conversation: existingConv }));
    }

    const { data: workerProfile } = await context.db
      .from("profiles")
      .select("full_name")
      .eq("id", workerId)
      .maybeSingle();

    const { data: conversation, error: insErr } = await context.db
      .from("conversations")
      .upsert(
        {
          job_id: job.id,
          application_id: application?.id ?? null,
          worker_id: workerId,
          employer_id: employerId,
          job_title_snapshot: job.title,
          business_name_snapshot: job.business_name_snapshot,
          worker_name_snapshot:
            (workerProfile as Pick<Profile, "full_name"> | null)?.full_name ||
            application?.worker_snapshot.full_name ||
            "Worker",
        },
        { onConflict: "job_id,worker_id,employer_id" },
      )
      .select("*")
      .single();

    if (insErr) throw insErr;
    return context.client.finish(NextResponse.json({ conversation }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not open conversation." }, { status: 503 }));
  }
}
