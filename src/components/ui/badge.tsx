import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "emerald" | "amber" | "blue" | "rose" | "violet" | "slate";

const toneClasses: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200/70",
  emerald: "bg-emerald-50 text-emerald-800 border-emerald-200/70",
  amber: "bg-amber-50 text-amber-800 border-amber-200/70",
  blue: "bg-sky-50 text-sky-800 border-sky-200/70",
  rose: "bg-rose-50 text-rose-800 border-rose-200/70",
  violet: "bg-violet-50 text-violet-800 border-violet-200/70",
  slate: "bg-slate-900 text-white border-slate-900",
};

export function Badge({
  tone = "neutral",
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}
