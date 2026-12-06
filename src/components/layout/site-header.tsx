"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bookmark,
  BriefcaseBusiness,
  CalendarDays,
  CheckSquare,
  IndianRupee,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Search,
  Settings,
  Shield,
  UserRound,
  X,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/database";

type NavItem = {
  href: string;
  label: string;
  icon: typeof Search;
  mobilePrimary?: boolean;
};

const workerNav: NavItem[] = [
  { href: "/jobs", label: "Find work", icon: Search, mobilePrimary: true },
  { href: "/applications", label: "Applications", icon: BriefcaseBusiness, mobilePrimary: true },
  { href: "/assignments", label: "Shifts", icon: CheckSquare, mobilePrimary: true },
  { href: "/messages", label: "Messages", icon: MessageSquare, mobilePrimary: true },
  { href: "/availability", label: "Availability", icon: CalendarDays },
  { href: "/saved-jobs", label: "Saved", icon: Bookmark },
  { href: "/payments", label: "Payments", icon: IndianRupee },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, mobilePrimary: true },
];

const employerNav: NavItem[] = [
  { href: "/employer/jobs", label: "Vacancies", icon: BriefcaseBusiness, mobilePrimary: true },
  { href: "/employer/assignments", label: "Attendance", icon: CheckSquare, mobilePrimary: true },
  { href: "/messages", label: "Messages", icon: MessageSquare, mobilePrimary: true },
  { href: "/employer/payments", label: "Payments", icon: IndianRupee, mobilePrimary: true },
  { href: "/employer/verification", label: "Verification", icon: Shield },
  { href: "/employer/analytics", label: "Analytics", icon: LayoutDashboard },
  { href: "/dashboard", label: "Account", icon: UserRound, mobilePrimary: true },
];

const adminNav: NavItem[] = [
  { href: "/admin", label: "Moderation Console", icon: Shield, mobilePrimary: true },
  { href: "/jobs", label: "Public Jobs", icon: Search, mobilePrimary: true },
  { href: "/notifications", label: "Alerts", icon: Bell, mobilePrimary: true },
  { href: "/settings", label: "Settings", icon: Settings, mobilePrimary: true },
];

const guestNav: NavItem[] = [
  { href: "/jobs", label: "Find work", icon: Search, mobilePrimary: true },
  { href: "/login?role=worker", label: "Worker sign in", icon: UserRound, mobilePrimary: true },
  { href: "/login?role=employer", label: "Hire locally", icon: BriefcaseBusiness, mobilePrimary: true },
];

export function SiteHeader({
  initialRole,
  userName,
}: {
  initialRole?: UserRole | "guest";
  userName?: string | null;
}) {
  const pathname = usePathname();
  const [role, setRole] = useState<UserRole | "guest">(initialRole ?? "guest");
  const [name, setName] = useState<string | null>(userName ?? null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        let activeRole = initialRole;
        if (!activeRole) {
          const meRes = await fetch("/api/v1/users/me");
          if (meRes.ok) {
            const meData = (await meRes.json()) as { profile?: { role?: UserRole; full_name?: string | null } };
            if (active && meData.profile?.role) {
              activeRole = meData.profile.role;
              setRole(meData.profile.role);
              setName(meData.profile.full_name ?? null);
            }
          }
        }
        if (activeRole && activeRole !== "guest") {
          const notifRes = await fetch("/api/v1/notifications");
          if (notifRes.ok) {
            const notifData = (await notifRes.json()) as { unreadCount?: number };
            if (active) setUnreadNotifications(notifData.unreadCount ?? 0);
          }
        }
      } catch {
        // Ignore silent auth check failures on public pages
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [initialRole]);

  const navItems =
    role === "worker"
      ? workerNav
      : role === "employer"
        ? employerNav
        : role === "admin"
          ? adminNav
          : guestNav;

  const isActive = (href: string) => {
    const clean = href.split("?")[0];
    if (clean === "/") return pathname === "/";
    return pathname === clean || pathname.startsWith(`${clean}/`);
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Brand />
            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
              {navItems.slice(0, 6).map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-emerald-50 text-emerald-800 font-semibold"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {role !== "guest" ? (
              <>
                <Link
                  href="/notifications"
                  aria-label="Notifications"
                  className={cn(
                    "relative inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50",
                    isActive("/notifications") && "border-emerald-300 bg-emerald-50 text-emerald-800",
                  )}
                >
                  <Bell className="size-4.5" />
                  {unreadNotifications > 0 ? (
                    <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-emerald-700 px-1 text-[10px] font-bold leading-5 text-white">
                      {unreadNotifications > 99 ? "99+" : unreadNotifications}
                    </span>
                  ) : null}
                </Link>
                <Link
                  href="/settings"
                  aria-label="Account settings"
                  className={cn(
                    "hidden size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 sm:inline-flex",
                    isActive("/settings") && "border-emerald-300 bg-emerald-50 text-emerald-800",
                  )}
                >
                  <Settings className="size-4.5" />
                </Link>
                <div className="hidden items-center gap-3 pl-1 sm:flex">
                  {name ? <span className="max-w-32 truncate text-xs font-medium text-slate-500">{name}</span> : null}
                  <SignOutButton />
                </div>
              </>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/login"
                  className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Sign in
                </Link>
                <Link
                  href="/jobs"
                  className="inline-flex h-10 items-center rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Browse jobs
                </Link>
              </div>
            )}

            <button
              type="button"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
            <nav aria-label="Mobile menu" className="grid gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium",
                      active ? "bg-emerald-50 text-emerald-800 font-semibold" : "text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    <Icon className="size-4" />
                    {item.label}
                  </Link>
                );
              })}
              {role !== "guest" ? (
                <>
                  <Link
                    href="/settings"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="size-4" />
                    Settings
                  </Link>
                  {role === "worker" ? (
                    <Link
                      href="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <UserRound className="size-4" />
                      My profile
                    </Link>
                  ) : null}
                  <div className="mt-2 border-t border-slate-100 pt-3 flex items-center justify-between px-2">
                    <span className="text-xs text-slate-500">{name ?? "Signed in"}</span>
                    <SignOutButton />
                  </div>
                </>
              ) : null}
            </nav>
          </div>
        ) : null}
      </header>

      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 py-1.5 backdrop-blur sm:hidden"
      >
        {navItems
          .filter((item) => item.mobilePrimary)
          .slice(0, 5)
          .map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium",
                  active ? "text-emerald-700 font-semibold" : "text-slate-500",
                )}
              >
                <Icon className="size-4.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
      </nav>
    </>
  );
}
