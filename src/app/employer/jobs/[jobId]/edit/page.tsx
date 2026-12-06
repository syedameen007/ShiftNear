import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { VacancyForm } from "@/components/jobs/vacancy-form";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Edit vacancy" };
export const dynamic = "force-dynamic";

export default async function EditVacancyPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");
  if (current.profile.role !== "employer") redirect("/dashboard");
  if (!current.profile.onboarding_completed_at) redirect("/onboarding");

  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader employer userName={current.profile.full_name} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/employer/jobs" className="inline-block text-sm font-semibold text-emerald-700 hover:underline">
          ← Your vacancies
        </Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950">Edit vacancy</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Update shift, location and compensation information.
        </p>
        <VacancyForm jobId={jobId} />
      </main>
    </div>
  );
}
