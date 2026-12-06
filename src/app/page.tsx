import Link from "next/link";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, Building2, Check, Clock3, MapPin, ShieldCheck, UsersRound } from "lucide-react";
import { Brand } from "@/components/brand";
import { Card } from "@/components/ui/card";

const launchAreas = ["Whitefield", "Marathahalli", "Brookefield"];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f8faf7] text-slate-950">
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
        <Brand />
        <nav aria-label="Main navigation" className="flex items-center gap-3 sm:gap-6">
          <Link href="/login?role=employer" className="hidden rounded-lg px-2 py-2 text-sm font-semibold text-slate-600 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 sm:inline-flex">For businesses</Link>
          <Link href="/login" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">Log in</Link>
        </nav>
      </header>
      <section className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 pt-8 sm:px-8 sm:pb-20 sm:pt-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:px-10 lg:pb-28 lg:pt-14">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold uppercase tracking-[0.12em] text-emerald-900"><span className="size-1.5 rounded-full bg-emerald-600" /> Bengaluru launch</div>
          <h1 className="max-w-2xl text-[clamp(3rem,7vw,5.7rem)] font-semibold leading-[0.98] tracking-[-0.065em] text-slate-950">Work that fits <span className="text-emerald-700">your life.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">Find nearby shifts, weekend work and local roles. Or meet the people ready to help your business today.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/jobs" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">Find work nearby <ArrowRight aria-hidden="true" className="size-4" /></Link>
            <Link href="/login?role=employer" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"><BriefcaseBusiness aria-hidden="true" className="size-4" /> Hire locally <ArrowUpRight aria-hidden="true" className="size-4" /></Link>
          </div>
          <div className="mt-7 flex items-center gap-2 text-sm text-slate-500"><Check aria-hidden="true" className="size-4 text-emerald-700" /> Worker registration and applications are free.</div>
        </div>
        <div className="relative mx-auto w-full max-w-xl lg:ml-auto">
          <div aria-hidden="true" className="absolute -right-12 -top-10 size-56 rounded-full bg-emerald-200/50 blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-12 -left-8 size-48 rounded-full bg-amber-100 blur-3xl" />
          <Card className="relative overflow-hidden border-slate-200/80 bg-white p-5 shadow-[0_30px_100px_-40px_rgba(15,23,42,0.25)] sm:p-7">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Your neighbourhood</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">A little closer to home.</h2></div><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-800"><MapPin aria-hidden="true" className="size-5" /></span></div>
            <div className="mt-6 rounded-2xl bg-[#eef4ee] p-4 sm:p-5"><div className="flex items-center justify-between text-xs font-semibold text-slate-500"><span>SHIFTNEAR · BENGALURU</span><span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-emerald-600" /> Launch areas</span></div><div className="mt-4 grid gap-3">{launchAreas.map((area) => <div key={area} className="flex items-center gap-3 rounded-xl border border-white/90 bg-white/90 p-3.5 shadow-sm"><span className="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><MapPin aria-hidden="true" className="size-4" /></span><span className="flex-1 text-sm font-semibold text-slate-800">{area}</span><span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" /></div>)}</div><p className="mt-4 text-xs leading-5 text-slate-500">Starting in Whitefield, Marathahalli and Brookefield.</p></div>
            <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-slate-50 p-4"><UsersRound aria-hidden="true" className="size-5 text-emerald-700" /><p className="mt-3 text-sm font-semibold text-slate-900">For people</p><p className="mt-1 text-xs leading-5 text-slate-500">Flexible work, close to you.</p></div><div className="rounded-2xl bg-slate-50 p-4"><Building2 aria-hidden="true" className="size-5 text-emerald-700" /><p className="mt-3 text-sm font-semibold text-slate-900">For local teams</p><p className="mt-1 text-xs leading-5 text-slate-500">Find people when you need them.</p></div></div>
          </Card>
          <div className="absolute -bottom-5 -right-2 hidden items-center gap-2 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-lg sm:flex"><ShieldCheck aria-hidden="true" className="size-5 text-emerald-700" /><span className="text-xs font-semibold text-slate-700">Built for trust and clarity</span></div>
        </div>
      </section>
      <section className="border-y border-slate-200/80 bg-white"><div className="mx-auto grid max-w-7xl gap-6 px-5 py-8 sm:grid-cols-3 sm:px-8 sm:py-9 lg:px-10">
        <div className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><MapPin aria-hidden="true" className="size-5" /></span><div><h3 className="text-sm font-semibold text-slate-900">Close by</h3><p className="mt-1 text-sm leading-6 text-slate-500">Start with the neighbourhoods you know.</p></div></div>
        <div className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Clock3 aria-hidden="true" className="size-5" /></span><div><h3 className="text-sm font-semibold text-slate-900">Work on your schedule</h3><p className="mt-1 text-sm leading-6 text-slate-500">Find shifts that work around your day.</p></div></div>
        <div className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><ShieldCheck aria-hidden="true" className="size-5" /></span><div><h3 className="text-sm font-semibold text-slate-900">Clear and respectful</h3><p className="mt-1 text-sm leading-6 text-slate-500">Genuine local work starts with transparent details.</p></div></div>
      </div></section>
      <footer className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10"><Brand /><p>Find work nearby. Work on your schedule.</p></footer>
    </main>
  );
}
