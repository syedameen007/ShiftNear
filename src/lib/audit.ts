import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import type { MongoAuditLog } from "@/lib/mongodb/models";
import type { UserRole } from "@/types/database";

export async function recordAuditLog(
  db: Db,
  params: {
    actorId: string;
    actorRole: UserRole | "system";
    action: string;
    resourceType: string;
    resourceId: string;
    details?: Record<string, unknown>;
  },
) {
  const id = randomUUID();
  await db.collection<MongoAuditLog>("audit_logs").insertOne({
    _id: id,
    id,
    actor_id: params.actorId,
    actor_role: params.actorRole,
    action: params.action,
    resource_type: params.resourceType,
    resource_id: params.resourceId,
    details: params.details,
    created_at: new Date(),
  });
}
