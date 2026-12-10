import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { computeOverallRating, createReviewSchema, isEligibleForReview } from "@/lib/reviews/rules";
import { sanitizePlainText } from "@/lib/security/sanitize";
import type { Assignment, Review, WorkerProfile } from "@/types/database";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    const { data, error } = await context.db
      .from("reviews")
      .select("*")
      .or(`reviewee_id.eq.${context.user.id},reviewer_id.eq.${context.user.id}`)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return context.client.finish(NextResponse.json({ reviews: data ?? [] }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load reviews." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const parsed = createReviewSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your review ratings." }, { status: 400 }),
    );
  }

  try {
    const { data: assignRow, error: assignErr } = await context.db
      .from("assignments")
      .select("*")
      .eq("id", parsed.data.assignmentId)
      .maybeSingle();
    if (assignErr) throw assignErr;
    const assignment = assignRow as Assignment | null;
    if (!assignment) return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));

    if (context.profile.role !== "worker" && context.profile.role !== "employer") {
      return context.client.finish(
        NextResponse.json({ error: "Only workers and employers can submit reviews." }, { status: 403 }),
      );
    }

    const isWorker = assignment.worker_id === context.user.id && context.profile.role === "worker";
    const isEmployer = assignment.employer_id === context.user.id && context.profile.role === "employer";
    if (!isWorker && !isEmployer) {
      return context.client.finish(
        NextResponse.json({ error: "You are not a participant in this assignment." }, { status: 403 }),
      );
    }

    if (!isEligibleForReview(assignment.status)) {
      return context.client.finish(
        NextResponse.json(
          { error: "Reviews can only be submitted after a verified work assignment is completed." },
          { status: 409 },
        ),
      );
    }

    const revieweeId = isWorker ? assignment.employer_id : assignment.worker_id;
    const overall = computeOverallRating(parsed.data);

    const { data: review, error: insErr } = await context.db
      .from("reviews")
      .insert({
        assignment_id: assignment.id,
        job_id: assignment.job_id,
        reviewer_id: context.user.id,
        reviewer_role: context.profile.role,
        reviewee_id: revieweeId,
        punctuality: parsed.data.punctuality,
        communication: parsed.data.communication,
        conduct: parsed.data.conduct,
        completion: parsed.data.completion,
        overall,
        comment: parsed.data.comment ? sanitizePlainText(parsed.data.comment, 1000) : null,
      })
      .select("*")
      .single();

    if (insErr) {
      if (insErr.code === "23505") {
        return context.client.finish(
          NextResponse.json({ error: "You have already reviewed this assignment." }, { status: 409 }),
        );
      }
      throw insErr;
    }

    if (isEmployer) {
      const [{ data: workerReviews }, { data: workerRow }] = await Promise.all([
        context.db.from("reviews").select("overall").eq("reviewee_id", revieweeId),
        context.db.from("worker_profiles").select("reliability").eq("id", revieweeId).maybeSingle(),
      ]);
      const revList = (workerReviews ?? []) as Pick<Review, "overall">[];
      const avg = revList.length
        ? Number((revList.reduce((sum, r) => sum + Number(r.overall), 0) / revList.length).toFixed(2))
        : null;
      const currentRel = (workerRow as Pick<WorkerProfile, "reliability"> | null)?.reliability ?? {
        completed_assignments: 0,
        no_shows: 0,
        cancellations: 0,
        disputes: 0,
        average_rating: null,
        review_count: 0,
        score: 100,
      };
      await context.db
        .from("worker_profiles")
        .update({
          reliability: {
            ...currentRel,
            average_rating: avg,
            review_count: revList.length,
          },
        })
        .eq("id", revieweeId);
    }

    return context.client.finish(NextResponse.json({ review }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not submit review." }, { status: 503 }));
  }
}
