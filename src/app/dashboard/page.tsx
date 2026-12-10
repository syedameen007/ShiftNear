import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  CalendarDays,
  CheckSquare,
  IndianRupee,
  MapPin,
  MessageSquare,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getAuthenticatedProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { Business, WorkerProfile } from "@/types/database";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const current = await getAuthenticatedProfile();
  if (!current) redirect("/login");
  const { profile } = current;
  if (!profile.onboarding_completed_at && profile.role !== "admin") redirect("/onboarding");

  if (profile.role === "admin") {
    redirect("/admin");
  }

  if (profile.role === "worker") {
    let worker: Pick<WorkerProfile, "skills" | "preferred_localities" | "reliability"> | null = null;
    let applicationsCount = 0;
    let assignmentsCount = 0;

    try {
      const db = createAdminClient();
      const [docRes, appsRes, assignsRes] = await Promise.all([
        db.from("worker_profiles").select("skills, preferred_localities, reliability").eq("id", profile.id).maybeSingle(),
        db.from("applications").select("id", { count: "exact", head: true }).eq("worker_id", profile.id),
        db
          .from("assignments")
          .select("id", { count: "exact", head: true })
          .eq("worker_id", profile.id)
          .in("status", ["SELECTED", "CONFIRMED", "CHECKED_IN"]),
      ]);
      worker = (docRes.data as Pick<WorkerProfile, "skills" | "preferred_localities" | "reliability"> | null) ?? null;
      applicationsCount = appsRes.count ?? 0;
      assignmentsCount = assignsRes.count ?? 0;
    } catch {
      worker = null;
    }

    return (
      <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
        <MarketplaceHeader role="worker" userName={profile.full_name} />
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <section className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Badge tone="emerald">Worker workspace</Badge>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                Welcome back, {profile.full_name?.split(" ")[0] ?? "there"}.
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
                Manage your availability, track applications and confirmed shifts, and review direct
                payouts.
              </p>
            </div>
            <Link
              href="/jobs"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800"
            >
              Find nearby shifts
              <ArrowRight className="size-4" />
            </Link>
          </section>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Reliability score
              </p>
              <p className="mt-2 text-3xl font-bold text-emerald-700">
                {worker?.reliability?.score ?? 100}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {worker?.reliability?.completed_assignments ?? 0} verified shifts completed
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Applications sent
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-950">{applicationsCount}</p>
              <Link href="/applications" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">
                View applications →
              </Link>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active shifts
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-950">{assignmentsCount}</p>
              <Link href="/assignments" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">
                Manage shifts →
              </Link>
            </Card>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Card className="p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                    <UserRound aria-hidden="true" className="size-5" />
                  </span>
                  <h2 className="font-semibold text-slate-950">Your worker profile</h2>
                </div>
                <Link href="/profile" className="text-xs font-semibold text-emerald-700 hover:underline">
                  Edit profile
                </Link>
              </div>
              <dl className="mt-5 space-y-4 text-sm">
                <div>
                  <dt className="text-slate-500">Preferred areas</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {worker?.preferred_localities.join(", ") || "Not set"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Skills</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {worker?.skills.length ? worker.skills.join(", ") : "Add skills to improve job matching"}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card className="p-6">
              <h2 className="font-semibold text-slate-950">Quick tools</h2>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  { href: "/availability", label: "Availability", icon: CalendarDays },
                  { href: "/assignments", label: "My shifts", icon: CheckSquare },
                  { href: "/messages", label: "Messages", icon: MessageSquare },
                  { href: "/payments", label: "Payments", icon: IndianRupee },
                ].map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-sm font-semibold text-slate-800 transition hover:border-emerald-300 hover:bg-emerald-50/40"
                  >
                    <Icon className="size-4 text-emerald-700" />
                    {label}
                  </Link>
                ))}
              </div>
              <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="size-4 text-emerald-700" />
                Registration and job applications on ShiftNear are always free.
              </p>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  let business: Pick<Business, "name" | "category" | "address" | "locality" | "city" | "verification_status"> | null = null;
  let activeVacancies = 0;
  let activeAssignments = 0;

  try {
    const db = createAdminClient();
    const [bizRes, jobsRes, assignsRes] = await Promise.all([
      db
        .from("businesses")
        .select("name, category, address, locality, city, verification_status")
        .eq("owner_id", profile.id)
        .maybeSingle(),
      db.from("jobs").select("id", { count: "exact", head: true }).eq("owner_id", profile.id).eq("status", "ACTIVE"),
      db
        .from("assignments")
        .select("id", { count: "exact", head: true })
        .eq("employer_id", profile.id)
        .in("status", ["SELECTED", "CONFIRMED", "CHECKED_IN"]),
    ]);
    business = (bizRes.data as Pick<Business, "name" | "category" | "address" | "locality" | "city" | "verification_status"> | null) ?? null;
    activeVacancies = jobsRes.count ?? 0;
    activeAssignments = assignsRes.count ?? 0;
  } catch {
    business = null;
  }

  const verificationStatus = business?.verification_status ?? "UNVERIFIED";

  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader role="employer" userName={profile.full_name} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Badge tone="emerald">Employer workspace</Badge>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Welcome, {profile.full_name?.split(" ")[0] ?? "there"}.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              Publish vacancies, manage applicants, track attendance, and record direct worker payouts.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/employer/jobs/new"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800"
            >
              Post a vacancy
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/employer/jobs"
              className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Manage vacancies
            </Link>
          </div>
        </section>

        {verificationStatus !== "VERIFIED" ? (
          <Card className="mt-6 flex flex-wrap items-center justify-between gap-4 border-amber-200 bg-amber-50/70 p-5">
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Business verification status: {verificationStatus}
              </p>
              <p className="mt-1 text-xs text-amber-900">
                Submit your GSTIN, Udyam, or Shop &amp; Establishment registration to earn the Verified
                Business badge.
              </p>
            </div>
            <Link
              href="/employer/verification"
              className="inline-flex h-10 items-center rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Verify business →
            </Link>
          </Card>
        ) : null}

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Active vacancies</p>
            <p className="mt-2 text-3xl font-bold text-slate-950">{activeVacancies}</p>
            <Link href="/employer/jobs" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">
              Open vacancy manager →
            </Link>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Ongoing shifts</p>
            <p className="mt-2 text-3xl font-bold text-slate-950">{activeAssignments}</p>
            <Link href="/employer/assignments" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">
              Manage attendance →
            </Link>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Verification</p>
            <p className="mt-2 flex items-center gap-2 text-xl font-bold text-slate-950">
              {verificationStatus === "VERIFIED" ? (
                <>
                  <BadgeCheck className="size-5 text-emerald-700" /> Verified
                </>
              ) : (
                verificationStatus
              )}
            </p>
            <Link href="/employer/verification" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">
              Verification status →
            </Link>
          </Card>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <BriefcaseBusiness aria-hidden="true" className="size-5" />
                </span>
                <h2 className="font-semibold text-slate-950">Business profile</h2>
              </div>
              <Link href="/employer/verification" className="text-xs font-semibold text-emerald-700 hover:underline">
                Edit &amp; verify
              </Link>
            </div>
            {business ? (
              <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Business name</dt>
                  <dd className="mt-1 font-semibold text-slate-900">{business.name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Category</dt>
                  <dd className="mt-1 font-medium text-slate-900">{business.category}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Locality</dt>
                  <dd className="mt-1 flex items-center gap-1 font-medium text-slate-900">
                    <MapPin className="size-3.5 text-slate-400" />
                    {business.locality}, {business.city}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Address</dt>
                  <dd className="mt-1 font-medium text-slate-900">{business.address}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-sm text-slate-600">Your business details could not be loaded.</p>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="font-semibold text-slate-950">Operations &amp; reports</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                { href: "/employer/assignments", label: "Attendance", icon: CheckSquare },
                { href: "/employer/payments", label: "Payments", icon: IndianRupee },
                { href: "/messages", label: "Messages", icon: MessageSquare },
                { href: "/employer/analytics", label: "Analytics", icon: BriefcaseBusiness },
              ].map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3.5 text-sm font-semibold text-slate-800 transition hover:border-emerald-300 hover:bg-emerald-50/40"
                >
                  <Icon className="size-4 text-emerald-700" />
                  {label}
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
