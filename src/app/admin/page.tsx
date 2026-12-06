import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminConsole } from "@/components/admin/admin-console";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Admin console" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");
  if (current.profile.role !== "admin") redirect("/dashboard");

  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader role="admin" userName={current.profile.full_name} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Platform governance</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">ShiftNear Admin Console</h1>
        <p className="mt-2 text-sm text-slate-600">
          Review employer verifications, moderate listings and reports, monitor reminder logs, and manage
          categories.
        </p>
        <AdminConsole />
      </main>
    </div>
  );
}
