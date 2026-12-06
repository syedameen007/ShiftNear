"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BellRing, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/empty-state";
import type { NotificationPreferences } from "@/types/database";

const labels: Array<[keyof Omit<NotificationPreferences, "user_id" | "updated_at">, string, string]> = [
  ["job_matches", "Nearby job matches", "Receive alerts when relevant roles open in your preferred area."],
  ["application_updates", "Application status updates", "Get notified when employers shortlist, select, or decline."],
  ["messages", "In-app messages", "Receive alerts for new chat messages."],
  ["shift_reminders", "Shift & attendance updates", "Stay updated on shift confirmations and check-ins."],
  ["vacancy_reminders", "Vacancy confirmation reminders", "Employers: receive 3-day and 6-day vacancy check-ins."],
  ["payments_and_reviews", "Payments & verification", "Updates on payout confirmations and business verification."],
  ["push_enabled", "Web Push notifications", "Allow browser push alerts when supported."],
];

export function SettingsClient() {
  const router = useRouter();
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/v1/notifications/preferences")
      .then(async (r) => {
        const data = (await r.json()) as { preferences?: NotificationPreferences; error?: string };
        if (!r.ok) throw new Error(data.error ?? "Could not load preferences.");
        setPrefs(data.preferences ?? null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load preferences."))
      .finally(() => setLoading(false));
  }, []);

  async function togglePref(key: keyof Omit<NotificationPreferences, "user_id" | "updated_at">, value: boolean) {
    if (!prefs) return;
    setSaving(true);
    setMessage("");
    setError("");
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      const res = await fetch("/api/v1/notifications/preferences", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      if (!res.ok) throw new Error("Could not save preference.");
      setMessage("Preferences saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save preference.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    setError("");
    try {
      const res = await fetch("/api/v1/users/me", { method: "DELETE" });
      if (!res.ok) throw new Error("Account deletion failed.");
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Account deletion failed.");
      setDeleting(false);
    }
  }

  if (loading) return <CardSkeleton className="mt-6" lines={5} />;

  return (
    <div className="mt-6 space-y-6">
      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
          {error}
        </Card>
      ) : null}
      {message ? (
        <Card className="border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">{message}</Card>
      ) : null}

      <Card className="p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
            <BellRing className="size-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Notification preferences</h2>
            <p className="text-xs text-slate-500">Control which updates ShiftNear sends you.</p>
          </div>
        </div>

        <div className="mt-5 divide-y divide-slate-100">
          {prefs
            ? labels.map(([key, title, desc]) => (
                <label key={key} className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{title}</p>
                    <p className="text-xs text-slate-500">{desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    className="size-4.5 accent-emerald-700"
                    checked={Boolean(prefs[key])}
                    disabled={saving}
                    onChange={(e) => void togglePref(key, e.target.checked)}
                  />
                </label>
              ))
            : null}
        </div>
      </Card>

      <Card className="border-rose-200 p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700">
            <Trash2 className="size-5" />
          </span>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-slate-950">Delete account (DPDP privacy control)</h2>
            <p className="mt-1 text-sm text-slate-600">
              Deleting your account removes personal profile identifiers, saved jobs, availability, and
              cancels open drafts/vacancies while preserving legally required audit records.
            </p>
            {!confirmDelete ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4 border-rose-300 text-rose-700 hover:bg-rose-50"
                onClick={() => setConfirmDelete(true)}
              >
                Delete my account
              </Button>
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
                <span className="text-sm font-medium text-rose-900">
                  Are you sure? This signs you out and cannot be undone.
                </span>
                <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
                <Button type="button" variant="danger" size="sm" disabled={deleting} onClick={() => void deleteAccount()}>
                  {deleting ? "Deleting…" : "Confirm account deletion"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
