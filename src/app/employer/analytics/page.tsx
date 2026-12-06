import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmployerAnalyticsClient } from "@/components/employer/analytics-client";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Business analytics" };
export const dynamic = "force-dynamic";

export default async function EmployerAnalyticsPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");
  if (current.profile.role !== "employer") redirect("/dashboard");
  if (!current.profile.onboarding_completed_at) redirect("/onboarding");

  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader employer userName={current.profile.full_name} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Hiring performance</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Business analytics</h1>
        <EmployerAnalyticsClient />
      </main>
    </div>
  );
}
