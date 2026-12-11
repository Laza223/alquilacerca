/**
 * Pagos con problemas (P-70 y P-77). Cada caso que no se pudo aplicar solo (monto distinto, pago
 * duplicado, aviso dado de baja, contracargo…) queda una vez en `audit_log` como `payment_issue`
 * y le llega a admin por email (`notify.ts`). Admin lo resuelve a mano, por lo general devolviendo
 * en Mercado Pago, y lo marca acá: queda otra entrada, `payment_issue_resolved`, que apunta a la
 * primera. Sin columnas nuevas.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type { Database, Executor } from "@/db/client";
import { auditLog } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";
import type { PaymentIssueCode } from "./notify";

export const PAYMENT_ISSUE_LABELS: Record<PaymentIssueCode, string> = {
  order_not_found: "Pago aprobado sin orden",
  amount_mismatch: "Monto distinto al de la orden",
  duplicate_payment: "Segundo pago de una orden ya paga",
  paid_listing_already_published: "Pago de un aviso que ya estaba publicado",
  paid_listing_unavailable: "Pago de un aviso dado de baja",
  paid_account_suspended: "Pago de una cuenta suspendida",
  unexpected_status: "Pago en un estado inesperado",
  chargeback: "Contracargo",
  order_unverifiable: "Cobro que no se pudo confirmar",
  no_prices: "Localidad sin precios",
};

/** Casos sin resolver: un `payment_issue` sin su `payment_issue_resolved`. */
export function openIssueCondition() {
  return and(
    eq(auditLog.action, "payment_issue"),
    sql`not exists (
      select 1 from audit_log r
      where r.action = 'payment_issue_resolved' and r.entity_type = 'audit_log'
        and r.entity_id = ${auditLog.id}::text
    )`,
  );
}

export async function countOpenPaymentIssues(db: Executor): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(auditLog)
    .where(openIssueCondition());
  return row?.total ?? 0;
}

export type PaymentIssueRow = {
  id: string;
  code: string;
  label: string;
  paymentId: string | null;
  orderId: string | null;
  listingId: string | null;
  details: string[];
  createdAt: Date;
};

function readIssue(row: typeof auditLog.$inferSelect): PaymentIssueRow {
  const data = (row.data ?? {}) as Record<string, unknown>;
  const code = typeof data.issue === "string" ? data.issue : "desconocido";
  return {
    id: row.id,
    code,
    label: PAYMENT_ISSUE_LABELS[code as PaymentIssueCode] ?? code,
    paymentId: row.entityType === "mp_payment" ? row.entityId : null,
    orderId: typeof data.orderId === "string" ? data.orderId : null,
    listingId: typeof data.listingId === "string" ? data.listingId : null,
    details: Array.isArray(data.details) ? data.details.map(String) : [],
    createdAt: row.createdAt,
  };
}

export async function listOpenPaymentIssues(
  db: Database,
  limit = 50,
  filter: { orderId?: string } = {},
): Promise<PaymentIssueRow[]> {
  const rows = await db
    .select()
    .from(auditLog)
    .where(
      and(
        openIssueCondition(),
        filter.orderId ? sql`${auditLog.data}->>'orderId' = ${filter.orderId}` : undefined,
      ),
    )
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
  return rows.map(readIssue);
}

/** Marca un caso como resuelto, con lo que hizo admin. */
export async function resolvePaymentIssue(
  deps: { db: Database; adminEmails: readonly string[] },
  actor: AdminActor,
  input: { issueId: string; note: string },
): Promise<
  { ok: true } | { ok: false; reason: "not_found" | "already_resolved"; message: string }
> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const [issue] = await tx
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.id, input.issueId), eq(auditLog.action, "payment_issue")))
      .for("update");
    if (!issue)
      return {
        ok: false as const,
        reason: "not_found" as const,
        message: "No encontramos ese caso.",
      };
    const [open] = await tx
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.id, input.issueId), openIssueCondition()));
    if (!open) {
      return {
        ok: false as const,
        reason: "already_resolved" as const,
        message: "Ese caso ya estaba resuelto.",
      };
    }
    await recordAudit(tx, {
      actorId: actor.id,
      action: "payment_issue_resolved",
      entityType: "audit_log",
      entityId: input.issueId,
      data: { note: input.note.trim() || null },
    });
    return { ok: true as const };
  });
}
