"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Check, LoaderCircle, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Role = "worker" | "employer";

export function AuthForm({ initialRole, configured }: { initialRole: Role; configured: boolean }) {
  const router = useRouter();
  const [role, setRole] = useState<Role>(initialRole);
  const [phone, setPhone] = useState("+91");
  const [token, setToken] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, role }),
      });
      const data: { error?: string } = await response.json();
      if (!response.ok) throw new Error(data.error ?? "We could not send a code.");
      setStep("code");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not send a code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/v1/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, token }),
      });
      const data: { error?: string; redirectTo?: string } = await response.json();
      if (!response.ok) throw new Error(data.error ?? "We could not verify that code.");
      router.replace(data.redirectTo ?? "/dashboard");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not verify that code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {!configured ? (
        <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          Phone sign-in and MongoDB Atlas are not configured yet. Add <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code>, <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> and <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">MONGODB_URI</code> to <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">.env.local</code>, and configure an SMS provider in Supabase.
        </div>
      ) : null}

      {step === "phone" ? (
        <form className="space-y-5" onSubmit={requestCode}>
          <fieldset disabled={!configured || busy}>
            <legend className="mb-3 text-sm font-semibold text-slate-800">I’m here to</legend>
            <div className="grid grid-cols-2 gap-3">
              {([
                { value: "worker", title: "Find work", icon: UserRound },
                { value: "employer", title: "Hire locally", icon: BriefcaseBusiness },
              ] as const).map(({ value, title, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={role === value}
                  onClick={() => setRole(value)}
                  className={cn(
                    "flex min-h-14 items-center justify-between rounded-2xl border px-4 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700",
                    role === value ? "border-emerald-700 bg-emerald-50 text-emerald-950" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <span className="inline-flex items-center gap-2"><Icon aria-hidden="true" className="size-4" />{title}</span>
                  {role === value ? <Check aria-hidden="true" className="size-4 text-emerald-700" /> : null}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="phone">
            Mobile number
            <Input
              id="phone"
              autoComplete="tel"
              inputMode="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+91 98765 43210"
              required
              disabled={!configured || busy}
            />
            <span className="block text-xs font-normal text-slate-500">Include your country code. We’ll text you a one-time code.</span>
          </label>
          {error ? <p role="alert" className="text-sm font-medium text-rose-700">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={!configured || busy}>
            {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            Send one-time code <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
          <p className="text-center text-xs leading-5 text-slate-500">By continuing, you agree to use ShiftNear respectfully and for genuine local work.</p>
        </form>
      ) : (
        <form className="space-y-5" onSubmit={verifyCode}>
          <div className="rounded-2xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">
            Enter the six-digit code sent to <span className="font-semibold">{phone}</span>.
          </div>
          <label className="block space-y-2 text-sm font-semibold text-slate-800" htmlFor="otp">
            One-time code
            <Input
              id="otp"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              value={token}
              onChange={(event) => setToken(event.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              required
              disabled={busy}
              className="text-center text-xl tracking-[0.4em]"
            />
          </label>
          {error ? <p role="alert" className="text-sm font-medium text-rose-700">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={busy || token.length !== 6}>
            {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            Verify and continue <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
          <button type="button" onClick={() => { setStep("phone"); setToken(""); setError(null); }} className="mx-auto flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-slate-600 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
            <ArrowLeft aria-hidden="true" className="size-4" /> Change mobile number
          </button>
        </form>
      )}
    </div>
  );
}
