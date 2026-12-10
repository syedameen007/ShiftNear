import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserRole } from "@/types/database";

export async function recordAuditLog(
  db: SupabaseClient,
  params: {
    actorId: string;
    actorRole: UserRole | "system";
    action: string;
    resourceType: string;
    resourceId: string;
    details?: Record<string, unknown>;
  },
) {
  const { error } = await db.from("audit_logs").insert({
    actor_id: params.actorId,
    actor_role: params.actorRole,
    action: params.action,
    resource_type: params.resourceType,
    resource_id: params.resourceId,
    details: params.details ?? {},
  });
  if (error) throw error;
}
