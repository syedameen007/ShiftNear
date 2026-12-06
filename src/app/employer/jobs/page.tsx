import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { EmployerVacancies } from "@/components/jobs/employer-vacancies";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Your vacancies" };
export const dynamic = "force-dynamic";
export default async function EmployerJobsPage() {
  if (!isSupabaseConfigured()) redirect("/login"); const current = await getAuthenticatedProfile();
  if (!current) redirect("/login"); if (current.profile.role !== "employer") redirect("/dashboard"); if (!current.profile.onboarding_completed_at) redirect("/onboarding");
  return <main className="min-h-screen px-5 py-6 sm:px-8"><div className="mx-auto max-w-6xl"><MarketplaceHeader employer /><section className="mt-9"><p className="text-sm font-semibold text-emerald-800">Employer workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Manage your vacancies.</h1><p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">Keep shift details clear and update the status when hiring pauses, finishes or changes.</p></section><EmployerVacancies /></div></main>;
}
