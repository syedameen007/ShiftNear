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

  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader role="worker" userName={current.profile.full_name} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <section>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Worker workspace</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Your applications</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Track each application and withdraw before the first scheduled shift if your plans change.
          </p>
        </section>
        <WorkerApplications />
      </main>
    </div>
  );
}
