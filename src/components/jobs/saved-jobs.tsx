"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { JobCard, type JobCardData } from "@/components/jobs/job-card";

export function SavedJobs() {
  const [jobs, setJobs] = useState<JobCardData[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  useEffect(() => { fetch("/api/v1/saved-jobs").then(async (response) => { const data = await response.json() as { jobs?: JobCardData[]; error?: string }; if (!response.ok) throw new Error(data.error ?? "Saved vacancies could not be loaded."); setJobs(data.jobs ?? []); }).catch((e: unknown) => setError(e instanceof Error ? e.message : "Saved vacancies could not be loaded.")).finally(() => setLoading(false)); }, []);
  return <div className="mt-8">{error && <Card role="alert" className="p-5 text-sm text-rose-800">{error}</Card>}{loading && <Card className="p-6 text-sm text-slate-600">Loading saved vacancies…</Card>}{!loading && !error && jobs.length === 0 && <Card className="p-8"><h2 className="font-semibold">No saved vacancies yet</h2><p className="mt-2 text-sm text-slate-600">Save an active vacancy and it will appear here. Vacancies that close are removed from this list.</p></Card>}<div className="space-y-4">{jobs.map((job) => <JobCard key={job.id} job={job} saved onRemoved={() => setJobs((current) => current.filter((savedJob) => savedJob.id !== job.id))} />)}</div></div>;
}
