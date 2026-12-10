import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const [
      workersRes,
      employersRes,
      activeJobsRes,
      completedAssignmentsRes,
      pendingVerificationsRes,
      openReportsRes,
      disputedPaymentsRes,
      recentUsersRes,
      recentJobsRes,
      recentPaymentsRes,
      businessesRes,
    ] = await Promise.all([
      context.db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "worker").is("deleted_at", null),
      context.db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "employer").is("deleted_at", null),
      context.db.from("jobs").select("id", { count: "exact", head: true }).eq("status", "ACTIVE"),
      context.db.from("assignments").select("id", { count: "exact", head: true }).eq("status", "COMPLETED"),
      context.db.from("business_verifications").select("id", { count: "exact", head: true }).eq("status", "PENDING"),
      context.db.from("reports").select("id", { count: "exact", head: true }).in("status", ["OPEN", "IN_REVIEW"]),
      context.db.from("payments").select("id", { count: "exact", head: true }).eq("status", "DISPUTED"),
      context.db.from("profiles").select("*").is("deleted_at", null).order("created_at", { ascending: false }).limit(30),
      context.db.from("jobs").select("*").order("created_at", { ascending: false }).limit(30),
      context.db.from("payments").select("*").order("updated_at", { ascending: false }).limit(30),
      context.db.from("businesses").select("*").order("updated_at", { ascending: false }).limit(30),
    ]);

    return context.client.finish(
      NextResponse.json({
        stats: {
          workersCount: workersRes.count ?? 0,
          employersCount: employersRes.count ?? 0,
          activeJobsCount: activeJobsRes.count ?? 0,
          completedAssignmentsCount: completedAssignmentsRes.count ?? 0,
          pendingVerificationsCount: pendingVerificationsRes.count ?? 0,
          openReportsCount: openReportsRes.count ?? 0,
          disputedPaymentsCount: disputedPaymentsRes.count ?? 0,
        },
        users: recentUsersRes.data ?? [],
        jobs: recentJobsRes.data ?? [],
        businesses: businessesRes.data ?? [],
        payments: recentPaymentsRes.data ?? [],
      }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load admin overview." }, { status: 503 }));
  }
}
