import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { BriefcaseBusiness, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { Card } from "@/components/ui/card";
import { getAuthenticatedProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getMongoDatabase, withoutMongoId } from "@/lib/mongodb/client";
import type { MongoBusiness, MongoWorkerProfile } from "@/lib/mongodb/models";

export const metadata: Metadata = { title: "Your account" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");
  const { profile } = current;
  if (!profile.onboarding_completed_at && profile.role !== "admin") redirect("/onboarding");

  if (profile.role === "admin") {
    return (
      <main className="min-h-screen bg-[#f8faf7] px-5 py-6 sm:px-8">
        <div className="mx-auto max-w-6xl"><Header name={profile.full_name} />
          <Card className="mt-10 p-8"><p className="text-sm font-semibold text-slate-500">Administrator account</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Admin tools are not available yet.</h1><p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">This account has administrator access. The secure moderation workspace will be added in a later release.</p></Card>
        </div>
      </main>
    );
  }

  if (profile.role === "worker") {
    let worker: Pick<MongoWorkerProfile, "skills" | "preferred_localities"> | null = null;
    try { const db = await getMongoDatabase(); const document = await db.collection<MongoWorkerProfile>("worker_profiles").findOne({ _id: profile.id }); worker = document ? withoutMongoId(document) : null; } catch { worker = null; }
    return (
      <main className="min-h-screen bg-[#f8faf7] px-5 py-6 sm:px-8">
        <div className="mx-auto max-w-6xl"><Header name={profile.full_name} />
          <section className="mt-10">
            <p className="text-sm font-semibold text-emerald-800">Worker account</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Welcome, {profile.full_name?.split(" ")[0] ?? "there"}.</h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">Your profile is ready. Your next step is finding work that fits your schedule and stays close to home.</p>
          </section>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <Card className="p-6">
              <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><UserRound aria-hidden="true" className="size-5" /></span><h2 className="font-semibold text-slate-950">Your profile</h2></div>
              <dl className="mt-5 space-y-4 text-sm">
                <div><dt className="text-slate-500">Preferred area</dt><dd className="mt-1 font-medium text-slate-900">{worker?.preferred_localities.join(", ") || "Not set"}</dd></div>
                <div><dt className="text-slate-500">Skills</dt><dd className="mt-1 font-medium text-slate-900">{worker?.skills.length ? worker.skills.join(", ") : "Add them when you update your profile"}</dd></div>
              </dl>
            </Card>
            <Card className="flex min-h-52 flex-col justify-between bg-slate-950 p-6 text-white">
              <div><MapPin aria-hidden="true" className="size-5 text-emerald-300" /><h2 className="mt-4 text-xl font-semibold">Work, close by.</h2><p className="mt-2 max-w-sm text-sm leading-6 text-slate-300">ShiftNear is starting in Whitefield, Marathahalli and Brookefield.</p></div>
              <div className="mt-6 flex flex-wrap items-center gap-4"><div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-200"><ShieldCheck aria-hidden="true" className="size-4" /> Free to find and apply</div><Link className="text-sm font-semibold text-white underline underline-offset-4" href="/jobs">Browse local work</Link><Link className="text-sm font-semibold text-white underline underline-offset-4" href="/saved-jobs">Saved jobs</Link><Link className="text-sm font-semibold text-white underline underline-offset-4" href="/applications">Applications</Link></div>
            </Card>
          </div>
        </div>
      </main>
    );
  }

  let business: Pick<MongoBusiness, "name" | "category" | "address" | "locality" | "city"> | null = null;
  try { const db = await getMongoDatabase(); const document = await db.collection<MongoBusiness>("businesses").findOne({ owner_id: profile.id }); business = document ? withoutMongoId(document) : null; } catch { business = null; }
  return (
    <main className="min-h-screen bg-[#f8faf7] px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-6xl"><Header name={profile.full_name} />
        <section className="mt-10">
          <p className="text-sm font-semibold text-emerald-800">Employer account</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Welcome, {profile.full_name?.split(" ")[0] ?? "there"}.</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">Your business workspace is set up and ready for your local team.</p>
        </section>
        <div className="mt-8 flex flex-wrap items-center gap-3"><Link className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800" href="/employer/jobs">Manage vacancies</Link><Link className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50" href="/employer/jobs/new">Create a vacancy</Link></div>
        <Card className="mt-8 max-w-2xl p-6">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><BriefcaseBusiness aria-hidden="true" className="size-5" /></span><h2 className="font-semibold text-slate-950">Business profile</h2></div>
          {business ? (
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-500">Business</dt><dd className="mt-1 font-medium text-slate-900">{business.name}</dd></div>
              <div><dt className="text-slate-500">Type</dt><dd className="mt-1 font-medium text-slate-900">{business.category}</dd></div>
              <div><dt className="text-slate-500">Area</dt><dd className="mt-1 font-medium text-slate-900">{business.locality}, {business.city}</dd></div>
              <div><dt className="text-slate-500">Address</dt><dd className="mt-1 font-medium text-slate-900">{business.address}</dd></div>
            </dl>
          ) : <p className="mt-4 text-sm text-slate-600">Your business details could not be loaded.</p>}
        </Card>
      </div>
    </main>
  );
}

function Header({ name }: { name: string | null }) {
  return <header className="flex items-center justify-between gap-4 border-b border-slate-200 pb-5"><Brand /><div className="flex items-center gap-3"><span className="hidden text-sm text-slate-500 sm:inline">{name}</span><SignOutButton /></div></header>;
}
