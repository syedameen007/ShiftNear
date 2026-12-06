import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { OnboardingForm } from "@/components/onboarding-form";
import { Card } from "@/components/ui/card";
import { requireAuthenticatedProfile } from "@/lib/auth";

export const metadata: Metadata = { title: "Set up your profile" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const { profile } = await requireAuthenticatedProfile();
  if (profile.onboarding_completed_at) redirect("/dashboard");
  if (profile.role === "admin") redirect("/dashboard");

  const isEmployer = profile.role === "employer";
  return (
    <main className="min-h-screen bg-[#f8faf7] px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl"><Brand />
        <div className="mx-auto grid max-w-5xl items-center gap-10 py-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:py-16">
          <div className="max-w-md">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">One quick setup</p>
            <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-[-0.05em] text-slate-950">{isEmployer ? "Tell us about your business." : "Let’s make your profile yours."}</h1>
            <p className="mt-4 text-base leading-7 text-slate-600">{isEmployer ? "Add the basics so your team can get started on ShiftNear." : "Share a few details so nearby work can fit you better."}</p>
            {!isEmployer ? <p className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">You must be at least 18 to join ShiftNear as a worker.</p> : null}
          </div>
          <Card className="w-full p-6 sm:p-8">
            <h2 className="mb-6 text-lg font-semibold text-slate-950">{isEmployer ? "Business profile" : "Worker profile"}</h2>
            <OnboardingForm role={isEmployer ? "employer" : "worker"} />
          </Card>
        </div>
      </div>
    </main>
  );
}
