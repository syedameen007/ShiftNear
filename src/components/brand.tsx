import Link from "next/link";
import { MapPin } from "lucide-react";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link
      aria-label="ShiftNear home"
      href="/"
      className={`inline-flex items-center gap-2.5 font-bold tracking-tight transition-opacity hover:opacity-90 ${
        light ? "text-white" : "text-slate-950"
      }`}
    >
      <span className="grid size-9 place-items-center rounded-xl bg-emerald-700 text-white shadow-sm">
        <MapPin aria-hidden="true" className="size-4.5" strokeWidth={2.5} />
      </span>
      <span className="text-xl tracking-[-0.03em]">
        ShiftNear<span className="text-emerald-600">.</span>
      </span>
    </Link>
  );
}
