import type { Metadata } from "next";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { JobSearch } from "@/components/jobs/job-search";

export const metadata: Metadata = { title: "Find work nearby" };
export default function JobsPage() {
  return <main className="min-h-screen px-5 py-6 sm:px-8"><div className="mx-auto max-w-7xl"><MarketplaceHeader /><section className="mt-9"><p className="text-sm font-semibold text-emerald-800">Local work, made clear</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Find work nearby.</h1><p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">See pay, shift details and the business before you choose. Worker registration and applications are free.</p></section><JobSearch /></div></main>;
}
