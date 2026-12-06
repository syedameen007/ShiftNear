import Link from "next/link";
import { Brand } from "@/components/brand";

export function MarketplaceHeader({ employer = false }: { employer?: boolean }) {
  return <header className="flex items-center justify-between gap-4 border-b border-slate-200 pb-5"><Brand /><nav aria-label="Marketplace" className="flex items-center gap-2"><Link href="/jobs" className="hidden px-3 py-2 text-sm font-medium text-slate-700 hover:text-emerald-800 sm:inline">Find work</Link>{employer ? <Link className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 hover:bg-slate-50" href="/employer/jobs">My vacancies</Link> : <><Link className="hidden h-11 items-center rounded-xl px-3 text-sm font-semibold text-slate-700 hover:text-emerald-800 sm:inline-flex" href="/applications">Applications</Link><Link className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 hover:bg-slate-50" href="/saved-jobs">Saved jobs</Link></>}<Link href="/dashboard" className="ml-1 hidden text-sm font-semibold text-slate-700 hover:text-emerald-800 sm:inline">Account</Link></nav></header>;
}
