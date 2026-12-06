"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type {
  Business,
  BusinessVerification,
  Job,
  JobCategory,
  PaymentRecord,
  PlatformSettings,
  Profile,
  ReportRecord,
} from "@/types/database";

type Tab = "overview" | "verifications" | "jobs" | "users" | "reports" | "categories" | "logs" | "settings";

type OverviewData = {
  stats: {
    workersCount: number;
    employersCount: number;
    activeJobsCount: number;
    completedAssignmentsCount: number;
    pendingVerificationsCount: number;
    openReportsCount: number;
    disputedPaymentsCount: number;
  };
  users: Profile[];
  jobs: Job[];
  businesses: Business[];
  payments: PaymentRecord[];
};

type ReminderLog = { id: string; job_id: string; reminder_type: string; status: string; created_at: string };
type AuditLog = { id: string; actor_id: string; actor_role: string; action: string; resource_type: string; created_at: string };

export function AdminConsole() {
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [verifications, setVerifications] = useState<Array<BusinessVerification & { business: Business | null }>>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [categories, setCategories] = useState<JobCategory[]>([]);
  const [reminderLogs, setReminderLogs] = useState<ReminderLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [newCategory, setNewCategory] = useState({ name: "", slug: "", description: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ovRes, verRes, repRes, catRes, remRes, audRes, setRes] = await Promise.all([
        fetch("/api/v1/admin/overview"),
        fetch("/api/v1/admin/verifications"),
        fetch("/api/v1/admin/reports"),
        fetch("/api/v1/admin/categories"),
        fetch("/api/v1/admin/reminder-logs"),
        fetch("/api/v1/admin/audit-logs"),
        fetch("/api/v1/admin/settings"),
      ]);
      if (!ovRes.ok) throw new Error("Admin console could not load overview.");
      setOverview((await ovRes.json()) as OverviewData);
      if (verRes.ok) setVerifications(((await verRes.json()) as { verifications: Array<BusinessVerification & { business: Business | null }> }).verifications);
      if (repRes.ok) setReports(((await repRes.json()) as { reports: ReportRecord[] }).reports);
      if (catRes.ok) setCategories(((await catRes.json()) as { categories: JobCategory[] }).categories);
      if (remRes.ok) setReminderLogs(((await remRes.json()) as { logs: ReminderLog[] }).logs);
      if (audRes.ok) setAuditLogs(((await audRes.json()) as { logs: AuditLog[] }).logs);
      if (setRes.ok) setSettings(((await setRes.json()) as { settings: PlatformSettings }).settings);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load admin console.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  async function decideVerification(verificationId: string, decision: "VERIFIED" | "REJECTED" | "SUSPENDED") {
    setNotice("");
    const res = await fetch("/api/v1/admin/verifications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ verificationId, decision }),
    });
    if (res.ok) {
      setNotice(`Verification updated to ${decision}.`);
      await loadAll();
    }
  }

  async function moderateJob(jobId: string, status: "ACTIVE" | "UNDER_REVIEW" | "CANCELLED") {
    setNotice("");
    const res = await fetch(`/api/v1/admin/jobs/${jobId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setNotice(`Vacancy status updated to ${status}.`);
      await loadAll();
    }
  }

  async function moderateUser(userId: string, action: "suspend" | "reinstate") {
    setNotice("");
    const res = await fetch(`/api/v1/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      setNotice(`User ${action}d.`);
      await loadAll();
    }
  }

  async function resolveReport(reportId: string, status: "RESOLVED" | "DISMISSED") {
    setNotice("");
    const res = await fetch("/api/v1/admin/reports", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reportId, status }),
    });
    if (res.ok) {
      setNotice(`Report marked ${status.toLowerCase()}.`);
      await loadAll();
    }
  }

  async function settlePayment(paymentId: string) {
    setNotice("");
    const res = await fetch(`/api/v1/payments/${paymentId}/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "settle", referenceNote: "Resolved by admin" }),
    });
    if (res.ok) {
      setNotice("Disputed payment settled.");
      await loadAll();
    }
  }

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/categories", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(newCategory),
    });
    if (res.ok) {
      setNewCategory({ name: "", slug: "", description: "" });
      setNotice("Category added.");
      await loadAll();
    }
  }

  async function toggleCategory(categoryId: string, isActive: boolean) {
    const res = await fetch("/api/v1/admin/categories", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ categoryId, isActive }),
    });
    if (res.ok) await loadAll();
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    const res = await fetch("/api/v1/admin/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        launch_areas: settings.launch_areas,
        auto_pause_day_1: settings.auto_pause_day_1,
        auto_pause_day_2: settings.auto_pause_day_2,
        auto_pause_cutoff_days: settings.auto_pause_cutoff_days,
        require_verified_to_publish: settings.require_verified_to_publish,
      }),
    });
    if (res.ok) setNotice("Platform settings updated.");
  }

  if (loading) return <CardSkeleton className="mt-6" lines={6} />;

  const tabs: Array<[Tab, string]> = [
    ["overview", "Overview"],
    ["verifications", `Verifications (${verifications.filter((v) => v.status === "PENDING").length})`],
    ["jobs", "Jobs"],
    ["users", "Users"],
    ["reports", `Reports (${reports.filter((r) => r.status === "OPEN").length})`],
    ["categories", "Categories"],
    ["logs", "Reminder & Audit Logs"],
    ["settings", "Settings"],
  ];

  return (
    <div className="mt-6 space-y-6">
      {error ? <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</Card> : null}
      {notice ? <Card className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</Card> : null}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map(([id, label]) => (
          <Button key={id} size="sm" variant={tab === id ? "default" : "outline"} onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === "overview" && overview ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Workers", overview.stats.workersCount],
            ["Employers", overview.stats.employersCount],
            ["Active jobs", overview.stats.activeJobsCount],
            ["Completed shifts", overview.stats.completedAssignmentsCount],
            ["Pending verifications", overview.stats.pendingVerificationsCount],
            ["Open reports", overview.stats.openReportsCount],
            ["Disputed payments", overview.stats.disputedPaymentsCount],
          ].map(([label, val]) => (
            <Card key={String(label)} className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
              <p className="mt-2 text-3xl font-bold text-slate-950">{val}</p>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === "verifications" ? (
        <div className="space-y-3">
          {verifications.map((v) => (
            <Card key={v.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <Badge tone={v.status === "VERIFIED" ? "emerald" : v.status === "PENDING" ? "amber" : "rose"}>
                  {v.status}
                </Badge>
                <p className="mt-2 font-semibold text-slate-950">
                  {v.business?.name ?? "Business"} · {v.registration_type} ({v.registration_number})
                </p>
                <p className="text-xs text-slate-500">Representative: {v.representative_name}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void decideVerification(v.id, "VERIFIED")}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" onClick={() => void decideVerification(v.id, "REJECTED")}>
                  Reject
                </Button>
                <Button size="sm" variant="danger" onClick={() => void decideVerification(v.id, "SUSPENDED")}>
                  Suspend
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === "jobs" && overview ? (
        <div className="space-y-3">
          {overview.jobs.map((j) => (
            <Card key={j.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <Badge tone={j.status === "ACTIVE" ? "emerald" : "amber"}>{j.status}</Badge>
                <p className="mt-2 font-semibold text-slate-950">{j.title}</p>
                <p className="text-xs text-slate-500">
                  {j.business_name_snapshot} · {j.locality}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => void moderateJob(j.id, "ACTIVE")}>
                  Set Active
                </Button>
                <Button size="sm" variant="outline" onClick={() => void moderateJob(j.id, "UNDER_REVIEW")}>
                  Review
                </Button>
                <Button size="sm" variant="danger" onClick={() => void moderateJob(j.id, "CANCELLED")}>
                  Remove
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === "users" && overview ? (
        <div className="space-y-3">
          {overview.users.map((u) => (
            <Card key={u.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">{u.role}</Badge>
                  {u.is_suspended ? <Badge tone="rose">Suspended</Badge> : null}
                </div>
                <p className="mt-2 font-semibold text-slate-950">{u.full_name ?? "Unnamed user"}</p>
                <p className="text-xs text-slate-500">ID: {u.id}</p>
              </div>
              {u.role !== "admin" ? (
                <div className="flex gap-2">
                  {u.is_suspended ? (
                    <Button size="sm" variant="outline" onClick={() => void moderateUser(u.id, "reinstate")}>
                      Reinstate
                    </Button>
                  ) : (
                    <Button size="sm" variant="danger" onClick={() => void moderateUser(u.id, "suspend")}>
                      Suspend
                    </Button>
                  )}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      ) : null}

      {tab === "reports" ? (
        <div className="space-y-4">
          {reports.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <Badge tone={r.status === "OPEN" ? "rose" : "neutral"}>{r.status}</Badge>
                <p className="mt-2 font-semibold text-slate-950">
                  [{r.target_type}] {r.reason}
                </p>
                {r.details ? <p className="mt-1 text-xs text-slate-600">{r.details}</p> : null}
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void resolveReport(r.id, "RESOLVED")}>
                  Resolve
                </Button>
                <Button size="sm" variant="outline" onClick={() => void resolveReport(r.id, "DISMISSED")}>
                  Dismiss
                </Button>
              </div>
            </Card>
          ))}
          {overview?.payments
            .filter((p) => p.status === "DISPUTED")
            .map((p) => (
              <Card key={p.id} className="flex flex-wrap items-center justify-between gap-4 border-rose-200 p-5">
                <div>
                  <Badge tone="rose">DISPUTED PAYMENT</Badge>
                  <p className="mt-2 font-semibold text-slate-950">
                    ₹{p.amount_due} ({p.payment_method}) — {p.dispute_reason}
                  </p>
                </div>
                <Button size="sm" onClick={() => void settlePayment(p.id)}>
                  Mark settled
                </Button>
              </Card>
            ))}
        </div>
      ) : null}

      {tab === "categories" ? (
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-semibold text-slate-950">Add job category</h2>
            <form onSubmit={addCategory} className="mt-4 grid gap-3 sm:grid-cols-3">
              <Input
                required
                placeholder="Name (e.g. Security Guard)"
                value={newCategory.name}
                onChange={(e) => setNewCategory((c) => ({ ...c, name: e.target.value }))}
              />
              <Input
                required
                placeholder="Slug (e.g. security-guard)"
                value={newCategory.slug}
                onChange={(e) => setNewCategory((c) => ({ ...c, slug: e.target.value }))}
              />
              <Input
                required
                placeholder="Short description"
                value={newCategory.description}
                onChange={(e) => setNewCategory((c) => ({ ...c, description: e.target.value }))}
              />
              <Button type="submit" size="sm" className="w-fit">
                Add category
              </Button>
            </form>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            {categories.map((cat) => (
              <Card key={cat.id} className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-semibold text-slate-950">{cat.name}</p>
                  <p className="text-xs text-slate-500">{cat.slug}</p>
                </div>
                <Button
                  size="sm"
                  variant={cat.is_active ? "outline" : "default"}
                  onClick={() => void toggleCategory(cat.id, !cat.is_active)}
                >
                  {cat.is_active ? "Disable" : "Enable"}
                </Button>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "logs" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="font-semibold text-slate-950">Vacancy reminder logs</h2>
            <div className="mt-3 space-y-2 text-xs">
              {reminderLogs.map((l) => (
                <div key={l.id} className="flex justify-between rounded-lg bg-slate-50 p-2.5">
                  <span>
                    {l.reminder_type} · {l.status}
                  </span>
                  <span className="text-slate-400">{new Date(l.created_at).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="font-semibold text-slate-950">Security audit logs</h2>
            <div className="mt-3 space-y-2 text-xs">
              {auditLogs.map((a) => (
                <div key={a.id} className="flex justify-between rounded-lg bg-slate-50 p-2.5">
                  <span>
                    {a.action} ({a.resource_type})
                  </span>
                  <span className="text-slate-400">{new Date(a.created_at).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "settings" && settings ? (
        <Card className="max-w-xl p-6">
          <h2 className="text-lg font-semibold text-slate-950">Platform configuration</h2>
          <form onSubmit={saveSettings} className="mt-4 space-y-4">
            <label className="block text-sm font-medium">
              Launch areas (comma separated)
              <Input
                className="mt-1.5"
                value={settings.launch_areas.join(", ")}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    launch_areas: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs font-medium">
                Reminder 1 (day)
                <Input
                  type="number"
                  className="mt-1"
                  value={settings.auto_pause_day_1}
                  onChange={(e) => setSettings({ ...settings, auto_pause_day_1: Number(e.target.value) })}
                />
              </label>
              <label className="text-xs font-medium">
                Reminder 2 (day)
                <Input
                  type="number"
                  className="mt-1"
                  value={settings.auto_pause_day_2}
                  onChange={(e) => setSettings({ ...settings, auto_pause_day_2: Number(e.target.value) })}
                />
              </label>
              <label className="text-xs font-medium">
                Auto-pause (day)
                <Input
                  type="number"
                  className="mt-1"
                  value={settings.auto_pause_cutoff_days}
                  onChange={(e) => setSettings({ ...settings, auto_pause_cutoff_days: Number(e.target.value) })}
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-emerald-700"
                checked={settings.require_verified_to_publish}
                onChange={(e) => setSettings({ ...settings, require_verified_to_publish: e.target.checked })}
              />
              Require verified employer status before publishing vacancies
            </label>
            <Button type="submit">Save platform settings</Button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
