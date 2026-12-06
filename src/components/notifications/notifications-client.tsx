"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, EmptyState } from "@/components/ui/empty-state";
import type { Notification } from "@/types/database";

export function NotificationsClient() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/notifications");
      const data = (await res.json()) as { notifications?: Notification[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not load notifications.");
      setNotifications(data.notifications ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load notifications.");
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

  async function markRead(notificationId?: string) {
    try {
      const res = await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(notificationId ? { notificationId } : { markAll: true }),
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (!notificationId || n.id === notificationId ? { ...n, is_read: true } : n)),
        );
      }
    } catch {
      // Ignore transient errors
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{unreadCount} unread notifications</p>
        {unreadCount > 0 ? (
          <Button type="button" variant="outline" size="sm" onClick={() => void markRead()}>
            <CheckCheck className="size-4" />
            Mark all as read
          </Button>
        ) : null}
      </div>

      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
          {error}
        </Card>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-6" />}
          title="You are all caught up"
          description="Alerts for matching shifts, application decisions, messages, and payouts appear here."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => (
            <Card
              key={item.id}
              className={`p-4 sm:p-5 transition ${!item.is_read ? "border-emerald-300 bg-emerald-50/30" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.is_read ? <Badge tone="emerald">New</Badge> : null}
                    <span className="text-xs text-slate-400">
                      {new Date(item.created_at).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Asia/Kolkata",
                      })}
                    </span>
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-slate-950">{item.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">{item.body}</p>
                </div>
                <div className="flex items-center gap-2">
                  {item.action_url ? (
                    <Link
                      href={item.action_url}
                      onClick={() => {
                        if (!item.is_read) void markRead(item.id);
                      }}
                      className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Open
                    </Link>
                  ) : null}
                  {!item.is_read ? (
                    <Button type="button" variant="ghost" size="sm" onClick={() => void markRead(item.id)}>
                      Mark read
                    </Button>
                  ) : null}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
