import type { Metadata } from "next";
import { MarketplaceHeader } from "@/components/jobs/marketplace-header";
import { JobDetail } from "@/components/jobs/job-detail";

export const metadata: Metadata = { title: "Vacancy details" };

export default async function JobDetailsPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  return (
    <div className="min-h-screen bg-[#f8faf8] pb-20 sm:pb-10">
      <MarketplaceHeader />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <JobDetail jobId={jobId} />
      </main>
    </div>
  );
}
