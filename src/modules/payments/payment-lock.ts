/**
 * Candado por pago y registro de casos para admin, compartidos por `apply-payment.ts` y
 * `refunds.ts`.
 */
import { sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { auditLog } from "@/db/schema";
import type { PaymentIssue } from "./notify";

/** Pone en fila a quien procese el mismo pago a la vez (aviso de pago y conciliación). */
export async function lockPayment(tx: Transaction, paymentId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`mp:${paymentId}`}, 0))`);
}

/**
 * Si el pago quedó registrado como cobrado pero sin efecto sobre el aviso (el aviso ya estaba
 * publicado por otra orden, fue rechazado o borrado, o su dueño estaba suspendido). Su devolución
 * no tiene que tocar el aviso.
 */
export async function paymentHadNoListingEffect(
  tx: Transaction,
  paymentId: string,
): Promise<boolean> {
  const rows = await tx.execute(sql`
    select 1 from ${auditLog}
    where action = 'payment_issue' and entity_type = 'mp_payment' and entity_id = ${paymentId}
      and data->>'issue' in (
        'paid_listing_already_published', 'paid_listing_unavailable', 'paid_account_suspended'
      )
    limit 1
  `);
  return rows.rows.length > 0;
}

/** Si un pago de la orden llegó con la cuenta suspendida: quedó cobrado y no se aplicó. */
export async function orderPaidWhileSuspended(
  db: Database | Transaction,
  orderId: string,
): Promise<boolean> {
  const rows = await db.execute(sql`
    select 1 from ${auditLog}
    where action = 'payment_issue' and entity_type = 'mp_payment'
      and data->>'orderId' = ${orderId} and data->>'issue' = 'paid_account_suspended'
    limit 1
  `);
  return rows.rows.length > 0;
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
