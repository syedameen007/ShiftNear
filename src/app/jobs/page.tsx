import type { Metadata } from "next";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { JobSearch } from "@/components/jobs/job-search";

export const metadata: Metadata = { title: "Find work nearby" };

export default function JobsPage() {
  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <section>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Local work, made clear</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Find work nearby.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Check transparent pay, shift schedules, and verified business status before you apply. Always free for
            workers.
          </p>
        </section>
        <JobSearch />
      </main>
    </div>
  );
}
