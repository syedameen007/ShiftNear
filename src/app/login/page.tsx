import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/components/brand";
import { Card } from "@/components/ui/card";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Sign in or create an account" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ role?: string; error?: string }> }) {
  const params = await searchParams;
  const role = params.role === "employer" ? "employer" : "worker";
  const initialError = params.error === "email-verification"
    ? "That verification link is invalid or expired. Request a new email to continue."
    : null;
  const configured = isSupabaseConfigured() && isSupabaseAdminConfigured();
  if (configured) {
    const current = await getAuthenticatedProfile();
    if (current) redirect(current.profile.onboarding_completed_at ? "/dashboard" : "/onboarding");
  }

  return (
    <main className="min-h-screen bg-[#f8faf7] px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl">
        <Brand />
        <div className="grid min-h-[calc(100vh-100px)] items-center gap-10 py-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <section className="hidden max-w-lg lg:block">
            <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-950"><ArrowLeft aria-hidden="true" className="size-4" /> Back home</Link>
            <p className="mt-10 text-xs font-bold uppercase tracking-[0.15em] text-emerald-800">Your next shift starts here</p>
            <h1 className="mt-4 text-5xl font-semibold leading-[1.04] tracking-[-0.055em] text-slate-950">Good work is closer than you think.</h1>
            <p className="mt-5 text-base leading-7 text-slate-600">Join ShiftNear to find local roles or bring reliable people into your team.</p>
            <div className="mt-8 flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950"><ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-emerald-700" /> Worker registration and applications are free.</div>
          </section>
          <Card className="mx-auto w-full max-w-md p-6 sm:p-8">
            <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-950 lg:hidden"><ArrowLeft aria-hidden="true" className="size-4" /> Back home</Link>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Welcome to ShiftNear</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Sign in or get started</h2>
            <p className="mb-6 mt-2 text-sm leading-6 text-slate-500">Use your email address. We’ll send you a secure verification link.</p>
            <AuthForm initialRole={role} configured={configured} initialError={initialError} />
          </Card>
        </div>
      </div>
    </main>
  );
}
