import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  IndianRupee,
  MapPin,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  Utensils,
  Warehouse,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const launchAreas = [
  {
    name: "Whitefield",
    highlights: "Cafés, retail stores, tech-park catering & warehouses",
  },
  {
    name: "Marathahalli",
    highlights: "Restaurants, supermarkets, packing & local services",
  },
  {
    name: "Brookefield",
    highlights: "Bakeries, weekend events, office support & delivery",
  },
];

const featuredCategories = [
  { name: "Restaurant & Hotel", query: "Restaurant", icon: Utensils },
  { name: "Café & Bakery", query: "Bakery", icon: Store },
  { name: "Retail & Supermarkets", query: "Retail", icon: Building2 },
  { name: "Warehouse & Logistics", query: "Warehouse", icon: Warehouse },
  { name: "Delivery & Packing", query: "Delivery", icon: Truck },
  { name: "Events & Shamiyana", query: "Events", icon: Sparkles },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f8faf8] text-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Brand />
          <nav aria-label="Main navigation" className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/jobs"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 sm:inline-flex"
            >
              Browse jobs
            </Link>
            <Link
              href="/login?role=employer"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 sm:inline-flex"
            >
              For businesses
            </Link>
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50"
            >
              Sign in
            </Link>
            <Link
              href="/jobs"
              className="inline-flex h-10 items-center rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800"
            >
              Find work
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-white to-[#f4f8f5]">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <Badge tone="emerald" className="px-3 py-1">
                <span className="size-1.5 rounded-full bg-emerald-600" />
                Live in Bengaluru · Whitefield, Marathahalli &amp; Brookefield
              </Badge>

              <h1 className="mt-6 text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-slate-950 sm:text-5xl lg:text-6xl">
                Find work nearby.{" "}
                <span className="text-emerald-700">Work on your schedule.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
                ShiftNear connects local Bengaluru businesses with reliable workers for one-day,
                weekend, part-time, urgent, and full-time shifts—with transparent pay and zero
                application fees.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/jobs"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
                >
                  Browse nearby shifts
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
                <Link
                  href="/login?role=employer"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-900 shadow-2xs transition hover:bg-slate-50"
                >
                  <BriefcaseBusiness aria-hidden="true" className="size-4 text-emerald-700" />
                  Post a vacancy
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-slate-600 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-700" />
                  100% free for workers
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck aria-hidden="true" className="size-4 text-emerald-700" />
                  Verified local employers
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <IndianRupee aria-hidden="true" className="size-4 text-emerald-700" />
                  Direct Cash, UPI or Bank pay
                </span>
              </div>
            </div>

            <Card className="border-slate-200/90 bg-white p-6 shadow-[0_24px_70px_-30px_rgba(15,23,42,0.18)] sm:p-7">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-800">
                    Hyperlocal neighbourhoods
                  </p>
                  <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-slate-950">
                    Explore Bengaluru launch zones
                  </h2>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <MapPin aria-hidden="true" className="size-5" />
                </span>
              </div>

              <div className="mt-5 space-y-3">
                {launchAreas.map((area) => (
                  <Link
                    key={area.name}
                    href={`/jobs?locality=${encodeURIComponent(area.name)}`}
                    className="group flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-[#f8faf8] p-4 transition hover:border-emerald-300 hover:bg-emerald-50/50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-950 group-hover:text-emerald-800">
                        {area.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">{area.highlights}</p>
                    </div>
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-700"
                    />
                  </Link>
                ))}
              </div>

              <div className="mt-5 rounded-xl bg-slate-950 p-4 text-white">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.1em] text-emerald-300">
                      Privacy &amp; freshness guarantee
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-300">
                      Phone numbers stay private. Active vacancies are re-confirmed every 3 days so
                      you never apply to stale listings.
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-950">
                Popular local work categories
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Jump directly into open roles near your neighbourhood.
              </p>
            </div>
            <Link href="/jobs" className="text-sm font-semibold text-emerald-700 hover:underline">
              View all 12 categories →
            </Link>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featuredCategories.map(({ name, query, icon: Icon }) => (
              <Link
                key={name}
                href={`/jobs?q=${encodeURIComponent(query)}`}
                className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-emerald-300 hover:shadow-sm"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-950">{name}</p>
                  <p className="text-xs text-slate-500">Flexible &amp; full-time shifts</p>
                </div>
                <ArrowRight aria-hidden="true" className="size-4 text-slate-400" />
              </Link>
            ))}
          </div>
        </section>

        <section className="border-y border-slate-200/80 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">
                Built for real local work
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                Transparent from application to payout
              </h2>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: Clock3,
                  title: "Flexible shift schedules",
                  desc: "One-day, weekend, overnight, recurring, or full-time shifts shown in Bengaluru IST.",
                },
                {
                  icon: BadgeCheck,
                  title: "Verified business badges",
                  desc: "Verification badges are granted only after server-side admin review of business credentials.",
                },
                {
                  icon: MessageSquareText,
                  title: "Private in-app chat",
                  desc: "Coordinate meeting points and shift arrival safely without exposing personal phone numbers.",
                },
                {
                  icon: CalendarClock,
                  title: "Attendance & direct pay",
                  desc: "Check in, confirm work completion, and track direct UPI, cash, or bank payouts cleanly.",
                },
              ].map((item) => (
                <Card key={item.title} className="p-5">
                  <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                    <item.icon aria-hidden="true" className="size-5" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-slate-950">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{item.desc}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="flex flex-col justify-between p-6 sm:p-8">
              <div>
                <Badge tone="emerald">For workers (18+)</Badge>
                <h3 className="mt-4 text-2xl font-bold tracking-tight text-slate-950">
                  Apply in one tap with full pay clarity
                </h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Set your availability calendar, filter by distance, pay, food or accommodation, and
                  build a verified reliability record with every completed shift.
                </p>
              </div>
              <div className="mt-6">
                <Link
                  href="/login?role=worker"
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Create free worker account
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </Card>

            <Card className="flex flex-col justify-between bg-slate-950 p-6 text-white sm:p-8">
              <div>
                <Badge tone="slate" className="border-slate-700 bg-slate-800 text-emerald-300">
                  For local employers
                </Badge>
                <h3 className="mt-4 text-2xl font-bold tracking-tight">
                  Publish a vacancy in under 2 minutes
                </h3>
                <p className="mt-3 text-sm leading-6 text-slate-300">
                  Shortlist nearby applicants, select the exact headcount you need with automatic
                  capacity protection, track attendance, and manage direct payouts.
                </p>
              </div>
              <div className="mt-6">
                <Link
                  href="/login?role=employer"
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-slate-950 hover:bg-slate-100"
                >
                  Start hiring locally
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Brand />
            <span className="hidden sm:inline">·</span>
            <span>Bengaluru, India</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium text-slate-600">
            <Link href="/jobs" className="hover:text-emerald-700">
              Browse jobs
            </Link>
            <Link href="/login?role=worker" className="hover:text-emerald-700">
              Worker sign in
            </Link>
            <Link href="/login?role=employer" className="hover:text-emerald-700">
              Employer portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
