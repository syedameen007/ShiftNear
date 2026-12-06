import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type {
  MongoAssignment,
  MongoBusiness,
  MongoBusinessVerification,
  MongoJob,
  MongoPayment,
  MongoProfile,
  MongoReport,
} from "@/lib/mongodb/models";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const [
      workersCount,
      employersCount,
      activeJobsCount,
      completedAssignmentsCount,
      pendingVerificationsCount,
      openReportsCount,
      disputedPaymentsCount,
      recentUsers,
      recentJobs,
      recentPayments,
    ] = await Promise.all([
      context.db.collection<MongoProfile>("profiles").countDocuments({ role: "worker", deleted_at: null }),
      context.db.collection<MongoProfile>("profiles").countDocuments({ role: "employer", deleted_at: null }),
      context.db.collection<MongoJob>("jobs").countDocuments({ status: "ACTIVE" }),
      context.db.collection<MongoAssignment>("assignments").countDocuments({ status: "COMPLETED" }),
      context.db.collection<MongoBusinessVerification>("business_verifications").countDocuments({ status: "PENDING" }),
      context.db.collection<MongoReport>("reports").countDocuments({ status: { $in: ["OPEN", "IN_REVIEW"] } }),
      context.db.collection<MongoPayment>("payments").countDocuments({ status: "DISPUTED" }),
      context.db.collection<MongoProfile>("profiles").find({ deleted_at: null }).sort({ created_at: -1 }).limit(30).toArray(),
      context.db.collection<MongoJob>("jobs").find({}).sort({ created_at: -1 }).limit(30).toArray(),
      context.db.collection<MongoPayment>("payments").find({}).sort({ updated_at: -1 }).limit(30).toArray(),
    ]);

    const businesses = await context.db.collection<MongoBusiness>("businesses").find({}).sort({ updated_at: -1 }).limit(30).toArray();

    return context.client.finish(
      NextResponse.json({
        stats: {
          workersCount,
          employersCount,
          activeJobsCount,
          completedAssignmentsCount,
          pendingVerificationsCount,
          openReportsCount,
          disputedPaymentsCount,
        },
        users: serializeMongo(recentUsers),
        jobs: serializeMongo(recentJobs),
        businesses: serializeMongo(businesses),
        payments: serializeMongo(recentPayments),
      }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load admin overview." }, { status: 503 }));
  }
}
