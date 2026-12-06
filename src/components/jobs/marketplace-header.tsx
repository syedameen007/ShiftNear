import { SiteHeader } from "@/components/layout/site-header";
import type { UserRole } from "@/types/database";

export function MarketplaceHeader({
  employer = false,
  role,
  userName,
}: {
  employer?: boolean;
  role?: UserRole | "guest";
  userName?: string | null;
}) {
  const resolvedRole = role ?? (employer ? "employer" : undefined);
  return <SiteHeader initialRole={resolvedRole} userName={userName} />;
}
