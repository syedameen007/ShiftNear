import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WorkerApplications } from "@/components/applications/worker-applications";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Your applications" };
export const dynamic = "force-dynamic";

export default async function ApplicationsPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");
  if (current.profile.role !== "worker") redirect("/dashboard");
  if (!current.profile.onboarding_completed_at) redirect("/onboarding");
  return <main className="min-h-screen px-5 py-6 sm:px-8"><div className="mx-auto max-w-6xl"><MarketplaceHeader /><section className="mt-9"><p className="text-sm font-semibold text-emerald-800">Worker workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Your applications.</h1><p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">Track each application and withdraw before the first scheduled shift if your plans change.</p></section><WorkerApplications /></div></main>;
}
