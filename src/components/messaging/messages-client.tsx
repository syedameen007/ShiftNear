"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Ban, CheckCheck, Flag, MessageSquare, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type { Conversation, Message, UserRole } from "@/types/database";

export function MessagesClient({
  currentUserId,
  currentRole,
  initialConversationId,
}: {
  currentUserId: string;
  currentRole: UserRole;
  initialConversationId?: string;
}) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialConversationId ?? "");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/conversations");
      const data = (await res.json()) as { conversations?: Conversation[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not load conversations.");
      const list = data.conversations ?? [];
      setConversations(list);
      setSelectedId((prev) => prev || list[0]?.id || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load conversations.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadMessages = useCallback(async (conversationId: string) => {
    if (!conversationId) return;
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/v1/conversations/${conversationId}/messages`);
      const data = (await res.json()) as { messages?: Message[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not load messages.");
      setMessages(data.messages ?? []);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                worker_unread_count: currentRole === "worker" ? 0 : c.worker_unread_count,
                employer_unread_count: currentRole === "employer" ? 0 : c.employer_unread_count,
              }
            : c,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load messages.");
    } finally {
      setLoadingMessages(false);
    }
  }, [currentRole]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadConversations();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) return;
    const t = window.setTimeout(() => {
      void loadMessages(selectedId);
    }, 0);
    const interval = window.setInterval(() => {
      void loadMessages(selectedId);
    }, 8000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(interval);
    };
  }, [selectedId, loadMessages]);

  const activeConversation = conversations.find((c) => c.id === selectedId) ?? null;

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/conversations/${selectedId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: draft }),
      });
      const data = (await res.json()) as { message?: Message; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Message could not be sent.");
      if (data.message) {
        setMessages((prev) => [...prev, data.message!]);
      }
      setDraft("");
      void loadConversations();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  async function blockCounterparty() {
    if (!activeConversation) return;
    const blockedId =
      currentRole === "worker" ? activeConversation.employer_id : activeConversation.worker_id;
    try {
      const res = await fetch("/api/v1/blocks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ blockedId, reason: "Blocked from ShiftNear chat" }),
      });
      if (!res.ok) throw new Error("Could not block user.");
      setNotice("User blocked. Neither party can send messages in this thread.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not block user.");
    }
  }

  async function reportThread() {
    if (!activeConversation) return;
    try {
      const res = await fetch("/api/v1/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetType: "MESSAGE",
          targetId: activeConversation.id,
          reason: "Abusive or off-platform payment/fee solicitation in chat",
        }),
      });
      if (!res.ok) throw new Error("Could not submit report.");
      setNotice("Conversation reported to ShiftNear moderators.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit report.");
    }
  }

  if (loadingList) {
    return (
      <div className="mt-6 space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="mt-6">
        <EmptyState
          icon={<MessageSquare className="size-6" />}
          title="No conversations yet"
          description="Job conversations open once a worker applies to a vacancy. Phone numbers are always kept private."
        />
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
          {error}
        </Card>
      ) : null}
      {notice ? (
        <Card className="border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">{notice}</Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card className="overflow-hidden p-3">
          <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Active threads
          </p>
          <div className="mt-1 space-y-1">
            {conversations.map((conv) => {
              const unread =
                currentRole === "worker" ? conv.worker_unread_count : conv.employer_unread_count;
              const title =
                currentRole === "worker" ? conv.business_name_snapshot : conv.worker_name_snapshot;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedId(conv.id)}
                  className={`w-full rounded-xl p-3 text-left transition ${
                    selectedId === conv.id ? "bg-emerald-50 text-emerald-950" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{title}</span>
                    {unread > 0 ? <Badge tone="emerald">{unread}</Badge> : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs font-medium text-slate-600">
                    {conv.job_title_snapshot}
                  </p>
                  {conv.last_message_preview ? (
                    <p className="mt-1 truncate text-xs text-slate-400">{conv.last_message_preview}</p>
                  ) : null}
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="flex min-h-[460px] flex-col justify-between p-4 sm:p-5">
          {activeConversation ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-950">
                    {currentRole === "worker"
                      ? activeConversation.business_name_snapshot
                      : activeConversation.worker_name_snapshot}
                  </h2>
                  <p className="text-xs text-slate-500">{activeConversation.job_title_snapshot}</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void reportThread()}>
                    <Flag className="size-3.5" />
                    Report
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => void blockCounterparty()}>
                    <Ban className="size-3.5 text-rose-600" />
                    Block
                  </Button>
                </div>
              </div>

              <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1 max-h-[340px]">
                {loadingMessages && messages.length === 0 ? (
                  <p className="text-sm text-slate-500">Loading messages…</p>
                ) : messages.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
                    Start the conversation with shift arrival instructions or questions.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const mine = msg.sender_id === currentUserId;
                    const readByOther = msg.read_by.length > 1;
                    return (
                      <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                            mine ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-900"
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.body}</p>
                          <p
                            className={`mt-1 flex items-center justify-end gap-1 text-[11px] ${
                              mine ? "text-emerald-100" : "text-slate-400"
                            }`}
                          >
                            {new Date(msg.created_at).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "Asia/Kolkata",
                            })}
                            {mine && readByOther ? <CheckCheck className="size-3.5" /> : null}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-100 pt-3">
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a job-related message…"
                  maxLength={2000}
                  disabled={sending}
                />
                <Button type="submit" disabled={sending || !draft.trim()}>
                  <Send className="size-4" />
                  <span className="hidden sm:inline">Send</span>
                </Button>
              </form>
            </>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
