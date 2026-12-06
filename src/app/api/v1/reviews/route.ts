import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoAssignment, MongoReview, MongoWorkerProfile } from "@/lib/mongodb/models";
import { computeOverallRating, createReviewSchema, isEligibleForReview } from "@/lib/reviews/rules";
import { sanitizePlainText } from "@/lib/security/sanitize";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    const reviews = await context.db
      .collection<MongoReview>("reviews")
      .find({ $or: [{ reviewee_id: context.user.id }, { reviewer_id: context.user.id }] })
      .sort({ created_at: -1 })
      .limit(100)
      .toArray();
    return context.client.finish(NextResponse.json({ reviews: serializeMongo(reviews) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load reviews." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const parsed = createReviewSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your review ratings." }, { status: 400 }));
  }

  try {
    const assignment = await context.db.collection<MongoAssignment>("assignments").findOne({ _id: parsed.data.assignmentId });
    if (!assignment) return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));

    if (context.profile.role !== "worker" && context.profile.role !== "employer") {
      return context.client.finish(NextResponse.json({ error: "Only workers and employers can submit reviews." }, { status: 403 }));
    }

    const isWorker = assignment.worker_id === context.user.id && context.profile.role === "worker";
    const isEmployer = assignment.employer_id === context.user.id && context.profile.role === "employer";
    if (!isWorker && !isEmployer) {
      return context.client.finish(NextResponse.json({ error: "You are not a participant in this assignment." }, { status: 403 }));
    }

    if (!isEligibleForReview(assignment.status)) {
      return context.client.finish(
        NextResponse.json({ error: "Reviews can only be submitted after a verified work assignment is completed." }, { status: 409 }),
      );
    }

    const revieweeId = isWorker ? assignment.employer_id : assignment.worker_id;
    const now = new Date();
    const id = randomUUID();
    const overall = computeOverallRating(parsed.data);
    const review: MongoReview = {
      _id: id,
      id,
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
      created_at: now,
    };

    await context.db.collection<MongoReview>("reviews").insertOne(review);

    if (isEmployer) {
      const workerReviews = await context.db.collection<MongoReview>("reviews").find({ reviewee_id: revieweeId }).toArray();
      const avg = workerReviews.length
        ? Number((workerReviews.reduce((sum, r) => sum + r.overall, 0) / workerReviews.length).toFixed(2))
        : null;
      await context.db.collection<MongoWorkerProfile>("worker_profiles").updateOne(
        { _id: revieweeId },
        {
          $set: {
            "reliability.average_rating": avg,
            "reliability.review_count": workerReviews.length,
          },
        },
      );
    }

    return context.client.finish(NextResponse.json({ review: serializeMongo(review) }, { status: 201 }));
  } catch (error: unknown) {
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code?: number }).code : undefined;
    if (code === 11000) {
      return context.client.finish(NextResponse.json({ error: "You have already reviewed this assignment." }, { status: 409 }));
    }
    return context.client.finish(NextResponse.json({ error: "Could not submit review." }, { status: 503 }));
  }
}
