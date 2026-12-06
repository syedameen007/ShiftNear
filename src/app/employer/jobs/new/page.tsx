import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { VacancyForm } from "@/components/jobs/vacancy-form";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Create a vacancy" };
export const dynamic = "force-dynamic";
export default async function NewVacancyPage() {
  if (!isSupabaseConfigured()) redirect("/login"); const current = await getAuthenticatedProfile();
  if (!current) redirect("/login"); if (current.profile.role !== "employer") redirect("/dashboard"); if (!current.profile.onboarding_completed_at) redirect("/onboarding");
  return <main className="min-h-screen px-5 py-6 sm:px-8"><div className="mx-auto max-w-4xl"><MarketplaceHeader employer /><Link href="/employer/jobs" className="mt-8 inline-block text-sm font-medium text-emerald-800">← Your vacancies</Link><h1 className="mt-3 text-3xl font-semibold tracking-tight">Create a vacancy</h1><p className="mt-2 text-sm leading-6 text-slate-600">Add genuine role, schedule and compensation details. Your listing starts as a draft.</p><VacancyForm /></div></main>;
}
