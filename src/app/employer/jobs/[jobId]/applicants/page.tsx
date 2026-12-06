import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EmployerApplicants } from "@/components/applications/employer-applicants";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { getAuthenticatedProfile } from "@/lib/auth";
import { getMongoDatabase } from "@/lib/mongodb/client";
import type { MongoJob } from "@/lib/mongodb/models";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Vacancy applicants" };
export const dynamic = "force-dynamic";

export default async function EmployerApplicantsPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) notFound();
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");
  if (current.profile.role !== "employer") redirect("/dashboard");
  if (!current.profile.onboarding_completed_at) redirect("/onboarding");
  try {
    const job = await (await getMongoDatabase()).collection<MongoJob>("jobs").findOne({ _id: jobId, owner_id: current.user.id }, { projection: { _id: 1 } });
    if (!job) notFound();
  } catch {
    notFound();
  }
  return <main className="min-h-screen px-5 py-6 sm:px-8"><div className="mx-auto max-w-6xl"><MarketplaceHeader employer /><EmployerApplicants jobId={jobId} /></div></main>;
}
