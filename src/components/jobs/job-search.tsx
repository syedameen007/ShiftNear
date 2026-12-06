"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { JobCard } from "@/components/jobs/job-card";
import type { JobType, SearchJobResult } from "@/types/database";

type Category = { id: string; name: string };
const types: Array<[JobType, string]> = [
  ["ONE_DAY", "One day"],
  ["TEMPORARY", "Temporary"],
  ["WEEKEND", "Weekend"],
  ["PART_TIME", "Part time"],
  ["FULL_TIME", "Full time"],
  ["RECURRING", "Recurring"],
  ["URGENT", "Urgent"],
];
const localities = ["Whitefield", "Marathahalli", "Brookefield"];

export function JobSearch() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [jobs, setJobs] = useState<SearchJobResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadedQuery, setLoadedQuery] = useState("");
  const [error, setError] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [filters, setFilters] = useState(() => {
    if (typeof window === "undefined") {
      return {
        q: "",
        locality: "",
        categoryId: "",
        jobType: "",
        minPay: "",
        maxPay: "",
        startDate: "",
        verifiedOnly: false,
        urgentOnly: false,
        food: false,
        accommodation: false,
        radiusKm: "10",
        sort: "newest",
      };
    }
    const sp = new URLSearchParams(window.location.search);
    return {
      q: sp.get("q") ?? "",
      locality: sp.get("locality") ?? "",
      categoryId: sp.get("categoryId") ?? "",
      jobType: sp.get("jobType") ?? "",
      minPay: sp.get("minPay") ?? "",
      maxPay: sp.get("maxPay") ?? "",
      startDate: sp.get("startDate") ?? "",
      verifiedOnly: sp.get("verifiedOnly") === "true",
      urgentOnly: sp.get("urgentOnly") === "true",
      food: sp.get("food") === "true",
      accommodation: sp.get("accommodation") === "true",
      radiusKm: sp.get("radiusKm") ?? "10",
      sort: sp.get("sort") ?? "newest",
    };
  });

  const query = useMemo(() => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== "" && value !== false && key !== "radiusKm") {
        params.set(key, String(value));
      }
    }
    if (location) {
      params.set("latitude", String(location.latitude));
      params.set("longitude", String(location.longitude));
      if (filters.radiusKm) params.set("radiusKm", filters.radiusKm);
      if (filters.sort === "nearest") params.set("sort", "nearest");
    }
    params.set("page", String(page));
    return params.toString();
  }, [filters, location, page]);

  const loading = loadedQuery !== query;

  useEffect(() => {
    fetch("/api/v1/job-categories")
      .then((r) => r.json())
      .then((d: { categories?: Category[] }) => setCategories(d.categories ?? []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/v1/jobs?${query}`)
      .then(async (r) => {
        const d = (await r.json()) as { jobs?: SearchJobResult[]; total?: number; error?: string };
        if (!r.ok) throw new Error(d.error ?? "Jobs could not be loaded.");
        if (active) {
          setJobs(d.jobs ?? []);
          setTotal(d.total ?? 0);
          setError("");
        }
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : "Jobs could not be loaded.");
      })
      .finally(() => {
        if (active) setLoadedQuery(query);
      });
    return () => {
      active = false;
    };
  }, [query]);

  function update<K extends keyof typeof filters>(key: K, value: (typeof filters)[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function clearFilters() {
    setFilters({
      q: "",
      locality: "",
      categoryId: "",
      jobType: "",
      minPay: "",
      maxPay: "",
      startDate: "",
      verifiedOnly: false,
      urgentOnly: false,
      food: false,
      accommodation: false,
      radiusKm: "10",
      sort: "newest",
    });
    setLocation(null);
    setPage(1);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Location access is unavailable in this browser. Choose an area instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        update("sort", "nearest");
      },
      () => setError("Location permission was not granted. You can still search by area."),
      { timeout: 10000 },
    );
  }

  const filterPanel = (
    <Card className="h-fit p-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">Filters</h2>
        <button
          type="button"
          className="text-xs font-semibold text-emerald-700 hover:underline"
          onClick={clearFilters}
        >
          Reset all
        </button>
      </div>

      <div className="mt-4 space-y-4">
        <label className="block text-sm font-medium text-slate-800">
          Search roles or skills
          <Input
            className="mt-1.5"
            value={filters.q}
            onChange={(e) => update("q", e.target.value)}
            placeholder="e.g. cafe assistant, Kannada"
          />
        </label>

        <label className="block text-sm font-medium text-slate-800">
          Locality
          <Select
            className="mt-1.5"
            value={filters.locality}
            onChange={(e) => update("locality", e.target.value)}
          >
            <option value="">Any launch area</option>
            {localities.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </label>

        <label className="block text-sm font-medium text-slate-800">
          Category
          <Select
            className="mt-1.5"
            value={filters.categoryId}
            onChange={(e) => update("categoryId", e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </label>

        <label className="block text-sm font-medium text-slate-800">
          Work type
          <Select
            className="mt-1.5"
            value={filters.jobType}
            onChange={(e) => update("jobType", e.target.value)}
          >
            <option value="">Any type</option>
            {types.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">Pay range (₹)</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <Input
              type="number"
              min="1"
              placeholder="Min ₹"
              value={filters.minPay}
              onChange={(e) => update("minPay", e.target.value)}
              aria-label="Minimum pay"
            />
            <Input
              type="number"
              min="1"
              placeholder="Max ₹"
              value={filters.maxPay}
              onChange={(e) => update("maxPay", e.target.value)}
              aria-label="Maximum pay"
            />
          </div>
        </fieldset>

        <label className="block text-sm font-medium text-slate-800">
          Shift starts on or after
          <Input
            className="mt-1.5"
            type="date"
            value={filters.startDate}
            onChange={(e) => update("startDate", e.target.value)}
          />
        </label>

        <div className="space-y-2.5 border-t border-slate-100 pt-4 text-sm text-slate-700">
          {(
            [
              ["verifiedOnly", "Verified employers only"],
              ["urgentOnly", "Urgent shifts only"],
              ["food", "Food provided"],
              ["accommodation", "Accommodation provided"],
            ] as const
          ).map(([key, text]) => (
            <label key={key} className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                className="size-4 rounded accent-emerald-700"
                checked={filters[key]}
                onChange={(e) => update(key, e.target.checked)}
              />
              {text}
            </label>
          ))}
        </div>

        <div className="border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" className="w-full" onClick={useMyLocation}>
            <MapPin className="size-4 text-emerald-700" />
            {location ? "Location active" : "Filter near my location"}
          </Button>
          {location ? (
            <div className="mt-3 space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                Radius: {filters.radiusKm} km
                <input
                  className="mt-1.5 w-full accent-emerald-700"
                  type="range"
                  min="1"
                  max="50"
                  value={filters.radiusKm}
                  onChange={(e) => update("radiusKm", e.target.value)}
                />
              </label>
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );

  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center justify-between gap-3 lg:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setMobileFiltersOpen((v) => !v)}
        >
          {mobileFiltersOpen ? <X className="size-4" /> : <SlidersHorizontal className="size-4" />}
          {mobileFiltersOpen ? "Hide filters" : "Filters & location"}
        </Button>
        <Select
          aria-label="Sort jobs"
          className="h-9 w-40 text-xs"
          value={filters.sort}
          onChange={(e) => update("sort", e.target.value)}
        >
          <option value="newest">Sort: Newest</option>
          <option value="pay">Sort: Highest pay</option>
          {location ? <option value="nearest">Sort: Nearest</option> : null}
        </Select>
      </div>

      <div className="grid gap-6 lg:grid-cols-[290px_1fr]">
        <aside className={mobileFiltersOpen ? "block" : "hidden lg:block"}>{filterPanel}</aside>

        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-950">
                {loading
                  ? "Searching nearby vacancies…"
                  : `${total} ${total === 1 ? "active vacancy" : "active vacancies"}`}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Active shifts across Whitefield, Marathahalli and Brookefield.
              </p>
            </div>
            <label className="hidden items-center gap-2 text-sm font-medium text-slate-700 lg:flex">
              Sort
              <Select
                className="h-10 w-44"
                value={filters.sort}
                onChange={(e) => update("sort", e.target.value)}
              >
                <option value="newest">Newest first</option>
                <option value="pay">Highest pay</option>
                {location ? <option value="nearest">Nearest to me</option> : null}
              </Select>
            </label>
          </div>

          {error ? (
            <Card className="border-rose-200 bg-rose-50/50 p-5 text-sm text-rose-800" role="alert">
              {error}
            </Card>
          ) : null}

          {loading ? (
            <div className="space-y-4">
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : null}

          {!loading && !error && jobs.length === 0 ? (
            <EmptyState
              icon={<Search className="size-6" />}
              title="No vacancies match these filters yet"
              description="Try widening your locality or clearing a filter. New verified opportunities appear as local Bengaluru businesses post them."
              action={
                <Button type="button" variant="outline" onClick={clearFilters}>
                  Clear all filters
                </Button>
              }
            />
          ) : null}

          {!loading && jobs.length > 0 ? (
            <div className="space-y-4">
              {jobs.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          ) : null}

          {total > 20 ? (
            <div className="mt-6 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-sm font-medium text-slate-600">
                Page {page} of {Math.ceil(total / 20)}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= Math.ceil(total / 20) || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
