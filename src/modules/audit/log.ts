/**
 * Registro de auditoría (ver docs/designs/datos.md, "audit_log"): cada acción de admin y cada
 * cambio de estado que involucra plata. Se escribe dentro de la misma transacción que el cambio.
 */
import type { Executor } from "@/db/client";
import { auditLog } from "@/db/schema";

export type AuditEntry = {
  /** Nulo si lo hizo el sistema. */
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  data?: Record<string, unknown>;
};

export async function recordAudit(db: Executor, entry: AuditEntry): Promise<void> {
  await db.insert(auditLog).values({
    actorId: entry.actorId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    data: entry.data ?? null,
  });
}
