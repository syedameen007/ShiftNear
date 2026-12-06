"use client";

import { useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export function JobSaveButton({ jobId, initiallySaved = false, onSavedChange }: { jobId: string; initiallySaved?: boolean; onSavedChange?: (saved: boolean) => void }) {
  const [saved, setSaved] = useState(initiallySaved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function toggle() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(saved ? `/api/v1/saved-jobs/${jobId}` : "/api/v1/saved-jobs", saved
        ? { method: "DELETE" }
        : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setMessage(response.status === 401 ? "Sign in as a worker to save vacancies." : result.error ?? "Could not update saved vacancies."); return; }
      setSaved(!saved);
      onSavedChange?.(!saved);
    } catch { setMessage("Could not update saved vacancies. Check your connection."); }
    finally { setBusy(false); }
  }

  return <div className="flex flex-col items-end gap-1"><Button type="button" variant="outline" onClick={toggle} disabled={busy} aria-label={saved ? "Remove saved vacancy" : "Save vacancy"} className="gap-2">
    {saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}{saved ? "Saved" : "Save"}
  </Button>{message && <span role="status" className="max-w-44 text-right text-xs text-rose-700">{message}</span>}</div>;
}
