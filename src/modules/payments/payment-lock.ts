/**
 * Candado por pago y registro de casos para admin, compartidos por `apply-payment.ts` y
 * `refunds.ts`.
 */
import { sql } from "drizzle-orm";
import type { Transaction } from "@/db/client";
import { auditLog } from "@/db/schema";
import type { PaymentIssue } from "./notify";

/** Pone en fila a quien procese el mismo pago a la vez (aviso de pago y conciliación). */
export async function lockPayment(tx: Transaction, paymentId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`mp:${paymentId}`}, 0))`);
}

/** Deja el caso en `audit_log` una sola vez por (pago, caso). */
export async function insertIssueAudit(tx: Transaction, issue: PaymentIssue) {
  const entityId = issue.paymentId ?? issue.orderId ?? issue.listingId;
  await tx.execute(sql`
    insert into ${auditLog} (action, entity_type, entity_id, data)
    select 'payment_issue', 'mp_payment', ${entityId},
           ${JSON.stringify({ issue: issue.code, orderId: issue.orderId, listingId: issue.listingId, details: issue.details })}::jsonb
    where not exists (
      select 1 from ${auditLog}
      where action = 'payment_issue' and entity_type = 'mp_payment' and entity_id = ${entityId}
        and data->>'issue' = ${issue.code}
    )
  `);
}
