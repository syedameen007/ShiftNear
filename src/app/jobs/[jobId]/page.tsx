import type { Metadata } from "next";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { JobDetail } from "@/components/jobs/job-detail";

export const metadata: Metadata = { title: "Vacancy details" };
export default async function JobDetailsPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  return <main className="min-h-screen px-5 py-6 sm:px-8"><div className="mx-auto max-w-6xl"><MarketplaceHeader /><JobDetail jobId={jobId} /></div></main>;
}
