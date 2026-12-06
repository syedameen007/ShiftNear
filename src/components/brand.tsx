import Link from "next/link";
import { MapPin } from "lucide-react";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link aria-label="ShiftNear home" href="/" className={`inline-flex items-center gap-2 font-bold tracking-tight ${light ? "text-white" : "text-slate-950"}`}>
      <span className="grid size-9 place-items-center rounded-xl bg-emerald-700 text-white">
        <MapPin aria-hidden="true" className="size-5" strokeWidth={2.5} />
      </span>
      <span className="text-xl">ShiftNear<span className="text-emerald-700">.</span></span>
    </Link>
  );
}
