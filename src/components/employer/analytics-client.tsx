"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/empty-state";

type Summary = {
  totalVacancies: number;
  activeVacancies: number;
  filledVacancies: number;
  totalApplications: number;
  shortlistedApplications: number;
  selectedWorkers: number;
  completedAssignments: number;
  noShows: number;
  totalPaidInr: number;
  pendingPayoutInr: number;
};

export function EmployerAnalyticsClient() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/v1/employer/analytics")
      .then(async (res) => {
        const data = (await res.json()) as { summary?: Summary; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Analytics unavailable.");
        setSummary(data.summary ?? null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Analytics unavailable."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <CardSkeleton className="mt-6" lines={4} />;
  if (error || !summary) {
    return (
      <Card className="mt-6 border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
        {error || "Analytics could not be loaded."}
      </Card>
    );
  }

  const cards = [
    ["Total vacancies", String(summary.totalVacancies)],
    ["Active listings", String(summary.activeVacancies)],
    ["Filled listings", String(summary.filledVacancies)],
    ["Applications received", String(summary.totalApplications)],
    ["Workers selected", String(summary.selectedWorkers)],
    ["Completed shifts", String(summary.completedAssignments)],
    ["No-shows", String(summary.noShows)],
    ["Total paid (direct)", `₹${summary.totalPaidInr.toLocaleString("en-IN")}`],
    ["Pending payout", `₹${summary.pendingPayoutInr.toLocaleString("en-IN")}`],
  ];

  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(([label, value]) => (
        <Card key={label} className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
        </Card>
      ))}
    </div>
  );
}
