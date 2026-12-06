import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { SavedJobs } from "@/components/jobs/saved-jobs";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Saved vacancies" };
export const dynamic = "force-dynamic";
export default async function SavedJobsPage() {
  if (!isSupabaseConfigured()) redirect("/login"); const current = await getAuthenticatedProfile();
  if (!current) redirect("/login"); if (current.profile.role !== "worker") redirect("/dashboard"); if (!current.profile.onboarding_completed_at) redirect("/onboarding");
  return <main className="min-h-screen px-5 py-6 sm:px-8"><div className="mx-auto max-w-6xl"><MarketplaceHeader /><section className="mt-9"><p className="text-sm font-semibold text-emerald-800">Your shortlist</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Saved vacancies</h1><p className="mt-2 text-sm leading-6 text-slate-600">Your saved roles stay here while they are active.</p></section><SavedJobs /></div></main>;
}
