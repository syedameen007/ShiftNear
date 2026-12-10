import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import type { Application, Assignment, Job, PaymentRecord } from "@/types/database";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;

  try {
    const [{ data: jobRows }, { data: appRows }, { data: assignRows }, { data: payRows }] = await Promise.all([
      context.db.from("jobs").select("status").eq("owner_id", context.user.id),
      context.db.from("applications").select("status").eq("employer_id", context.user.id),
      context.db.from("assignments").select("status").eq("employer_id", context.user.id),
      context.db.from("payments").select("amount_due, amount_paid, status").eq("employer_id", context.user.id),
    ]);

    const jobs = (jobRows ?? []) as Pick<Job, "status">[];
    const applications = (appRows ?? []) as Pick<Application, "status">[];
    const assignments = (assignRows ?? []) as Pick<Assignment, "status">[];
    const payments = (payRows ?? []) as Pick<PaymentRecord, "amount_due" | "amount_paid" | "status">[];

    const totalPaid = payments.reduce((sum, p) => sum + (Number(p.amount_paid) || 0), 0);
    const totalPending = payments
      .filter((p) => p.status === "PENDING" || p.status === "NOT_STARTED")
      .reduce((sum, p) => sum + Math.max(0, (Number(p.amount_due) || 0) - (Number(p.amount_paid) || 0)), 0);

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
