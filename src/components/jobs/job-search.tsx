"use client";

import { useEffect, useMemo, useState } from "react";
import type { JobType, SearchJobResult } from "@/types/database";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { JobCard } from "@/components/jobs/job-card";

type Category = { id: string; name: string };
const types: Array<[JobType, string]> = [["ONE_DAY", "One day"], ["TEMPORARY", "Temporary"], ["WEEKEND", "Weekend"], ["PART_TIME", "Part time"], ["FULL_TIME", "Full time"], ["RECURRING", "Recurring"], ["URGENT", "Urgent"]];
const localities = ["Whitefield", "Marathahalli", "Brookefield"];

export function JobSearch() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [jobs, setJobs] = useState<SearchJobResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadedQuery, setLoadedQuery] = useState("");
  const [error, setError] = useState("");
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [filters, setFilters] = useState({ q: "", locality: "", categoryId: "", jobType: "", minPay: "", maxPay: "", startDate: "", verifiedOnly: false, urgentOnly: false, food: false, accommodation: false, radiusKm: "10", sort: "newest" });
  const query = useMemo(() => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value !== "" && value !== false && key !== "radiusKm") params.set(key, String(value));
    if (location) { params.set("latitude", String(location.latitude)); params.set("longitude", String(location.longitude)); if (filters.radiusKm) params.set("radiusKm", filters.radiusKm); if (filters.sort === "nearest") params.set("sort", "nearest"); }
    params.set("page", String(page)); return params.toString();
  }, [filters, location, page]);
  const loading = loadedQuery !== query;

  useEffect(() => { fetch("/api/v1/job-categories").then((r) => r.json()).then((d: { categories?: Category[] }) => setCategories(d.categories ?? [])).catch(() => setCategories([])); }, []);
  useEffect(() => {
    let active = true;
    fetch(`/api/v1/jobs?${query}`).then(async (r) => { const d = await r.json() as { jobs?: SearchJobResult[]; total?: number; error?: string }; if (!r.ok) throw new Error(d.error ?? "Jobs could not be loaded."); if (active) { setJobs(d.jobs ?? []); setTotal(d.total ?? 0); setError(""); } }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Jobs could not be loaded."); }).finally(() => { if (active) setLoadedQuery(query); });
    return () => { active = false; };
  }, [query]);

  function update<K extends keyof typeof filters>(key: K, value: (typeof filters)[K]) { setFilters((current) => ({ ...current, [key]: value })); setPage(1); }
  function useMyLocation() {
    if (!navigator.geolocation) { setError("Location access is unavailable in this browser. Choose an area instead."); return; }
    navigator.geolocation.getCurrentPosition((position) => { setLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude }); }, () => setError("Location permission was not granted. You can still search by area."), { timeout: 10000 });
  }

  return <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr]">
    <Card className="h-fit p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">Filters</h2><button type="button" className="text-xs font-semibold text-emerald-800" onClick={() => { setFilters({ q: "", locality: "", categoryId: "", jobType: "", minPay: "", maxPay: "", startDate: "", verifiedOnly: false, urgentOnly: false, food: false, accommodation: false, radiusKm: "10", sort: "newest" }); setLocation(null); setPage(1); }}>Clear all</button></div>
      <label className="mt-5 block text-sm font-medium">Search roles, skills or languages<Input className="mt-2" value={filters.q} onChange={(e) => update("q", e.target.value)} placeholder="e.g. cafe assistant" /></label>
      <label className="mt-4 block text-sm font-medium">Area<select className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" value={filters.locality} onChange={(e) => update("locality", e.target.value)}><option value="">Any launch area</option>{localities.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label className="mt-4 block text-sm font-medium">Category<select className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" value={filters.categoryId} onChange={(e) => update("categoryId", e.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label className="mt-4 block text-sm font-medium">Work type<select className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" value={filters.jobType} onChange={(e) => update("jobType", e.target.value)}><option value="">Any type</option>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <fieldset className="mt-5"><legend className="text-sm font-medium">Minimum pay per period</legend><div className="mt-2 grid grid-cols-2 gap-2"><Input type="number" min="1" placeholder="From ₹" value={filters.minPay} onChange={(e) => update("minPay", e.target.value)} aria-label="Minimum pay" /><Input type="number" min="1" placeholder="To ₹" value={filters.maxPay} onChange={(e) => update("maxPay", e.target.value)} aria-label="Maximum pay" /></div></fieldset>
      <label className="mt-4 block text-sm font-medium">Shift starts on or after<Input className="mt-2" type="date" value={filters.startDate} onChange={(e) => update("startDate", e.target.value)} /></label>
      <div className="mt-5 space-y-3 text-sm">{([["verifiedOnly", "Verified employers"], ["urgentOnly", "Urgent vacancies"], ["food", "Food provided"], ["accommodation", "Accommodation provided"]] as const).map(([key, text]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-emerald-700" checked={filters[key]} onChange={(e) => update(key, e.target.checked)} />{text}</label>)}</div>
      <div className="mt-5 border-t border-slate-200 pt-4"><Button type="button" variant="outline" className="w-full" onClick={useMyLocation}>{location ? "Location enabled" : "Use my location"}</Button>{location && <><label className="mt-3 block text-sm font-medium">Within {filters.radiusKm} km<input className="mt-2 w-full accent-emerald-700" type="range" min="1" max="50" value={filters.radiusKm} onChange={(e) => update("radiusKm", e.target.value)} /></label><label className="mt-3 block text-sm font-medium">Sort by<select className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" value={filters.sort} onChange={(e) => update("sort", e.target.value)}><option value="newest">Newest</option><option value="nearest">Nearest</option><option value="pay">Highest pay</option></select></label></>}</div>
    </Card>
    <section><div className="mb-4 flex items-end justify-between gap-4"><div><h2 className="text-xl font-semibold text-slate-950">{loading ? "Finding nearby work…" : `${total} ${total === 1 ? "vacancy" : "vacancies"}`}</h2><p className="mt-1 text-sm text-slate-500">Active opportunities in Whitefield, Marathahalli and Brookefield.</p></div><label className="hidden items-center gap-2 text-sm sm:flex">Sort<select className="h-10 rounded-lg border border-slate-300 bg-white px-3" value={filters.sort} onChange={(e) => update("sort", e.target.value)}><option value="newest">Newest</option><option value="pay">Highest pay</option>{location && <option value="nearest">Nearest</option>}</select></label></div>
      {error && <Card className="p-5 text-sm text-rose-800" role="alert">{error}</Card>}
      {!loading && !error && jobs.length === 0 && <Card className="p-8 text-center"><h3 className="font-semibold">No vacancies match these filters yet</h3><p className="mt-2 text-sm text-slate-600">Try another area or clear a filter. New local opportunities appear here as businesses post them.</p></Card>}
      <div className="space-y-4">{jobs.map((job) => <JobCard key={job.id} job={job} />)}</div>
      {total > 20 && <div className="mt-6 flex items-center justify-between"><Button variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Previous</Button><span className="text-sm text-slate-500">Page {page} of {Math.ceil(total / 20)}</span><Button variant="outline" disabled={page >= Math.ceil(total / 20) || loading} onClick={() => setPage((p) => p + 1)}>Next</Button></div>}
    </section>
  </div>;
}
