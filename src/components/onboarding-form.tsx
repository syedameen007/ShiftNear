"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Role = "worker" | "employer";

function indiaDateYearsAgo(years: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${Number(values.year) - years}-${values.month}-${values.day}`;
}

export function OnboardingForm({ role }: { role: Role }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const common = { role, fullName: String(form.get("fullName") ?? "").trim() };
    const body = role === "worker"
      ? {
          ...common,
          dateOfBirth: String(form.get("dateOfBirth") ?? ""),
          locality: String(form.get("locality") ?? "").trim(),
          skills: String(form.get("skills") ?? "").split(",").map((skill) => skill.trim()).filter(Boolean),
        }
      : {
          ...common,
          businessName: String(form.get("businessName") ?? "").trim(),
          businessCategory: String(form.get("businessCategory") ?? "").trim(),
          businessAddress: String(form.get("businessAddress") ?? "").trim(),
          locality: String(form.get("locality") ?? "").trim(),
        };

    try {
      const response = await fetch("/api/v1/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data: { error?: string; redirectTo?: string } = await response.json();
      if (!response.ok) throw new Error(data.error ?? "We could not save those details.");
      router.replace(data.redirectTo ?? "/dashboard");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not save those details.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="fullName">
        Your full name
        <Input id="fullName" name="fullName" autoComplete="name" minLength={2} maxLength={80} required disabled={busy} />
      </label>
      {role === "worker" ? (
        <>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="dateOfBirth">
            Date of birth
            <Input id="dateOfBirth" name="dateOfBirth" type="date" max={indiaDateYearsAgo(18)} required disabled={busy} />
            <span className="block text-xs font-normal text-slate-500">You must be 18 or older to use ShiftNear for work.</span>
          </label>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="locality">
            Preferred area
            <select id="locality" name="locality" required defaultValue="" disabled={busy} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/15">
              <option value="" disabled>Select your preferred area</option>
              <option>Whitefield</option>
              <option>Marathahalli</option>
              <option>Brookefield</option>
              <option>Other Bengaluru area</option>
            </select>
          </label>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="skills">
            Skills <span className="font-normal text-slate-500">(optional)</span>
            <Input id="skills" name="skills" placeholder="For example: serving, cashier, packing" disabled={busy} />
            <span className="block text-xs font-normal text-slate-500">Separate each skill with a comma.</span>
          </label>
        </>
      ) : (
        <>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="businessName">
            Business name
            <Input id="businessName" name="businessName" minLength={2} maxLength={120} autoComplete="organization" required disabled={busy} />
          </label>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="businessCategory">
            Business type
            <select id="businessCategory" name="businessCategory" required defaultValue="" disabled={busy} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/15">
              <option value="" disabled>Select your business type</option>
              <option>Restaurant or hotel</option>
              <option>Café or bakery</option>
              <option>Catering or events</option>
              <option>Retail or supermarket</option>
              <option>Warehouse or logistics</option>
              <option>Local services</option>
              <option>Other</option>
            </select>
          </label>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="businessAddress">
            Business address
            <Input id="businessAddress" name="businessAddress" minLength={5} maxLength={240} autoComplete="street-address" required disabled={busy} />
          </label>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="locality">
            Locality
            <select id="locality" name="locality" required defaultValue="" disabled={busy} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/15">
              <option value="" disabled>Select your area</option>
              <option>Whitefield</option>
              <option>Marathahalli</option>
              <option>Brookefield</option>
              <option>Other Bengaluru area</option>
            </select>
          </label>
        </>
      )}
      {error ? <p role="alert" className="text-sm font-medium text-rose-700">{error}</p> : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
        Save and continue <ArrowRight aria-hidden="true" className="size-4" />
      </Button>
    </form>
  );
}
