"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Clock3, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import type { WorkerAvailability } from "@/types/database";

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function AvailabilityClient() {
  const [entries, setEntries] = useState<WorkerAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [kind, setKind] = useState<"RECURRING" | "DATE">("RECURRING");
  const [dayOfWeek, setDayOfWeek] = useState(6);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [isAvailable, setIsAvailable] = useState(true);
  const [notes, setNotes] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/availability");
      const data = (await res.json()) as { availability?: WorkerAvailability[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not load availability.");
      setEntries(data.availability ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load availability.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  async function addEntry(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/v1/availability", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind,
          date: kind === "DATE" ? date : null,
          dayOfWeek: kind === "RECURRING" ? Number(dayOfWeek) : null,
          startTime,
          endTime,
          isAvailable,
          notes: notes.trim() || null,
        }),
      });
      const data = (await res.json()) as { availability?: WorkerAvailability; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not save availability.");
      if (data.availability) setEntries((prev) => [...prev, data.availability!]);
      setNotes("");
      setNotice("Availability saved. Job matching will use this signal.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save availability.");
    } finally {
      setBusy(false);
    }
  }

  async function removeEntry(id: string) {
    setError("");
    try {
      const res = await fetch(`/api/v1/availability/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not remove entry.");
      setEntries((prev) => prev.filter((e) => e.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove entry.");
    }
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[360px_1fr]">
      <Card className="h-fit p-6">
        <h2 className="text-lg font-semibold text-slate-950">Add availability window</h2>
        <p className="mt-1 text-xs text-slate-500">
          Mark when you can work or block off unavailable dates. Confirmed shifts cannot be overwritten.
        </p>
        <form onSubmit={addEntry} className="mt-5 space-y-4">
          <label className="block text-sm font-medium text-slate-800">
            Schedule type
            <Select
              className="mt-1.5"
              value={kind}
              onChange={(e) => setKind(e.target.value as "RECURRING" | "DATE")}
            >
              <option value="RECURRING">Weekly recurring day</option>
              <option value="DATE">Specific date</option>
            </Select>
          </label>

          {kind === "RECURRING" ? (
            <label className="block text-sm font-medium text-slate-800">
              Day of week
              <Select
                className="mt-1.5"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
              >
                {dayNames.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </Select>
            </label>
          ) : (
            <label className="block text-sm font-medium text-slate-800">
              Date
              <Input className="mt-1.5" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium text-slate-800">
              From (IST)
              <Input className="mt-1.5" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              To (IST)
              <Input className="mt-1.5" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </label>
          </div>

          <label className="block text-sm font-medium text-slate-800">
            Status
            <Select
              className="mt-1.5"
              value={isAvailable ? "available" : "unavailable"}
              onChange={(e) => setIsAvailable(e.target.value === "available")}
            >
              <option value="available">Available for shifts</option>
              <option value="unavailable">Unavailable / blocked</option>
            </Select>
          </label>

          <label className="block text-sm font-medium text-slate-800">
            Note <span className="font-normal text-slate-400">(optional)</span>
            <Input
              className="mt-1.5"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Evening shifts preferred"
            />
          </label>

          <Button type="submit" className="w-full" disabled={busy}>
            <Plus className="size-4" />
            {busy ? "Saving…" : "Save window"}
          </Button>
        </form>
      </Card>

      <div className="space-y-4">
        {error ? (
          <Card role="alert" className="border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
            {error}
          </Card>
        ) : null}
        {notice ? (
          <Card className="border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">{notice}</Card>
        ) : null}

        {loading ? (
          <CardSkeleton lines={4} />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="size-6" />}
            title="No availability windows set"
            description="Add the days and times you are free so ShiftNear can match you with nearby shifts."
          />
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
              <Card key={entry.id} className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={entry.is_available ? "emerald" : "rose"}>
                      {entry.is_available ? "Available" : "Unavailable"}
                    </Badge>
                    <Badge tone="neutral">{entry.kind === "RECURRING" ? "Weekly" : "Single date"}</Badge>
                  </div>
                  <p className="mt-2 text-base font-semibold text-slate-950">
                    {entry.kind === "RECURRING"
                      ? dayNames[entry.day_of_week ?? 0]
                      : entry.date
                        ? new Date(`${entry.date}T00:00:00`).toLocaleDateString("en-IN", { dateStyle: "medium" })
                        : "Date"}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                    <Clock3 className="size-4 text-slate-400" />
                    {entry.start_time} – {entry.end_time} IST
                    {entry.notes ? ` · ${entry.notes}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove availability window"
                  onClick={() => void removeEntry(entry.id)}
                >
                  <Trash2 className="size-4 text-rose-600" />
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
