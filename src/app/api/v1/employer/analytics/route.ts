import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import type { MongoApplication, MongoAssignment, MongoJob, MongoPayment } from "@/lib/mongodb/models";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;

  try {
    const [jobs, applications, assignments, payments] = await Promise.all([
      context.db.collection<MongoJob>("jobs").find({ owner_id: context.user.id }).toArray(),
      context.db.collection<MongoApplication>("applications").find({ employer_id: context.user.id }).toArray(),
      context.db.collection<MongoAssignment>("assignments").find({ employer_id: context.user.id }).toArray(),
      context.db.collection<MongoPayment>("payments").find({ employer_id: context.user.id }).toArray(),
    ]);

    const totalPaid = payments.reduce((sum, p) => sum + (p.amount_paid || 0), 0);
    const totalPending = payments
      .filter((p) => p.status === "PENDING" || p.status === "NOT_STARTED")
      .reduce((sum, p) => sum + Math.max(0, (p.amount_due || 0) - (p.amount_paid || 0)), 0);

    return context.client.finish(
      NextResponse.json({
        summary: {
          totalVacancies: jobs.length,
          activeVacancies: jobs.filter((j) => j.status === "ACTIVE").length,
          filledVacancies: jobs.filter((j) => j.status === "FILLED").length,
          totalApplications: applications.length,
          shortlistedApplications: applications.filter((a) => a.status === "SHORTLISTED").length,
          selectedWorkers: assignments.length,
          completedAssignments: assignments.filter((a) => a.status === "COMPLETED").length,
          noShows: assignments.filter((a) => a.status === "NO_SHOW").length,
          totalPaidInr: totalPaid,
          pendingPayoutInr: totalPending,
        },
      }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load employer analytics." }, { status: 503 }));
  }
}
