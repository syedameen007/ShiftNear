import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { NotificationsClient } from "@/components/notifications/notifications-client";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");

  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader role={current.profile.role} userName={current.profile.full_name} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Alerts &amp; activity</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Notifications</h1>
          </div>
          <Link href="/settings" className="text-sm font-semibold text-emerald-700 hover:underline">
            Notification preferences →
          </Link>
        </div>
        <NotificationsClient />
      </main>
    </div>
  );
}
