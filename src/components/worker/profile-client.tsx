"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ShieldCheck, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import type { Profile, Review, WorkerProfile } from "@/types/database";

const launchLocalities = ["Whitefield", "Marathahalli", "Brookefield", "Other Bengaluru area"];

export function WorkerProfileClient() {
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [skills, setSkills] = useState("");
  const [languages, setLanguages] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [localities, setLocalities] = useState<string[]>(["Whitefield"]);
  const [worker, setWorker] = useState<WorkerProfile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([fetch("/api/v1/users/me"), fetch("/api/v1/reviews")])
      .then(async ([meRes, revRes]) => {
        const meData = (await meRes.json()) as { profile?: Profile; details?: WorkerProfile; error?: string };
        if (!meRes.ok) throw new Error(meData.error ?? "Profile could not be loaded.");
        setFullName(meData.profile?.full_name ?? "");
        const w = meData.details ?? null;
        setWorker(w);
        setBio(w?.bio ?? "");
        setSkills((w?.skills ?? []).join(", "));
        setLanguages((w?.languages ?? []).join(", "));
        setExperienceYears(
          w?.experience_years !== null && w?.experience_years !== undefined ? String(w.experience_years) : "",
        );
        setLocalities(w?.preferred_localities?.length ? w.preferred_localities : ["Whitefield"]);

        if (revRes.ok) {
          const revData = (await revRes.json()) as { reviews?: Review[] };
          setReviews(revData.reviews ?? []);
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load profile."))
      .finally(() => setLoading(false));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/v1/users/me", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fullName,
          bio: bio.trim() || null,
          skills: skills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          languages: languages
            .split(",")
            .map((l) => l.trim())
            .filter(Boolean),
          experienceYears: experienceYears === "" ? null : Number(experienceYears),
          preferredLocalities: localities,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not save profile.");
      setMessage("Profile updated. New applications will use your updated profile snapshot.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <CardSkeleton className="mt-6" lines={6} />;

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-slate-950">Edit worker profile</h2>
        <p className="mt-1 text-xs text-slate-500">
          Your phone number and date of birth are never shared in public or employer application snapshots.
        </p>

        {error ? (
          <Card role="alert" className="mt-4 border-rose-200 bg-rose-50/70 p-3.5 text-sm text-rose-800">
            {error}
          </Card>
        ) : null}
        {message ? (
          <Card className="mt-4 border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-900">
            {message}
          </Card>
        ) : null}

        <form onSubmit={save} className="mt-5 space-y-4">
          <label className="block text-sm font-medium text-slate-800">
            Full name
            <Input className="mt-1.5" value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} />
          </label>

          <label className="block text-sm font-medium text-slate-800">
            Short bio
            <Textarea
              className="mt-1.5"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share your shift preferences and previous experience."
              maxLength={600}
            />
          </label>

          <label className="block text-sm font-medium text-slate-800">
            Skills <span className="font-normal text-slate-400">(comma separated)</span>
            <Input
              className="mt-1.5"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="Cashier, Coffee making, Inventory packing"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-800">
              Languages <span className="font-normal text-slate-400">(comma separated)</span>
              <Input
                className="mt-1.5"
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                placeholder="Kannada, English, Hindi"
              />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Experience (years)
              <Input
                className="mt-1.5"
                type="number"
                min="0"
                max="60"
                step="0.5"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
              />
            </label>
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-slate-800">Preferred Bengaluru areas</legend>
            <div className="mt-2 flex flex-wrap gap-3">
              {launchLocalities.map((loc) => (
                <label key={loc} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="size-4 accent-emerald-700"
                    checked={localities.includes(loc)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...localities, loc]
                        : localities.filter((item) => item !== loc);
                      if (next.length > 0) setLocalities(next);
                    }}
                  />
                  {loc}
                </label>
              ))}
            </div>
          </fieldset>

          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </Button>
        </form>
      </Card>

      <div className="space-y-5">
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-950">Reliability &amp; track record</h2>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-emerald-50/70 p-3.5">
              <p className="text-xs text-slate-600">Reliability score</p>
              <p className="mt-1 text-2xl font-bold text-emerald-800">{worker?.reliability?.score ?? 100}%</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-600">Completed shifts</p>
              <p className="mt-1 text-2xl font-bold text-slate-950">
                {worker?.reliability?.completed_assignments ?? 0}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            No-shows: {worker?.reliability?.no_shows ?? 0} · Average rating:{" "}
            {worker?.reliability?.average_rating ? `${worker.reliability.average_rating} / 5` : "No ratings yet"}
          </p>
        </Card>

        <Card className="p-6">
          <h2 className="text-base font-semibold text-slate-950">Verified reviews</h2>
          {reviews.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Reviews appear here after completed assignments.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-sm">
                  <div className="flex items-center justify-between">
                    <Badge tone="emerald">
                      <Star className="size-3 fill-current" />
                      {rev.overall} / 5
                    </Badge>
                    <span className="text-xs text-slate-400">
                      {new Date(rev.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                    </span>
                  </div>
                  {rev.comment ? <p className="mt-2 text-slate-700">{rev.comment}</p> : null}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
