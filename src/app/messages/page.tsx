import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { MessagesClient } from "@/components/messaging/messages-client";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ conversation?: string }>;
}) {
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");
  if (!current.profile.onboarding_completed_at && current.profile.role !== "admin") redirect("/onboarding");

  const params = await searchParams;

  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader role={current.profile.role} userName={current.profile.full_name} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <section>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Private job chat</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Messages</h1>
          <p className="mt-2 text-sm text-slate-600">
            Coordinate shifts safely inside ShiftNear without sharing personal phone numbers.
          </p>
        </section>
        <MessagesClient
          currentUserId={current.user.id}
          currentRole={current.profile.role}
          initialConversationId={params.conversation}
        />
      </main>
    </div>
  );
}
