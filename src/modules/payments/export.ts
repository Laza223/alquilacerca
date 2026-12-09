/**
 * Exportación de órdenes para facturar (P-77; docs/plan/m6-admin.md, tarea 12, criterio 9;
 * pagos.md, "Facturación").
 *
 * Es, junto con "Ver DNI" (`moderation/identity.ts`), el único lugar que descifra DNI: la planilla
 * los necesita para facturar. Por eso deja `orders_exported` en `audit_log` (quién, rango y
 * cuántas filas) en la misma transacción que lee los datos, antes de devolver nada.
 */
import { and, asc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import type { Database } from "@/db/client";
import { declarations, listings, orders, user, userProfiles } from "@/db/schema";
import { decryptText, type SecretKeys } from "@/lib/crypto";
import { toCsv } from "@/lib/csv";
import {
  dayKey,
  endOfDayBuenosAires,
  formatDate,
  formatTime,
  startOfDayBuenosAires,
} from "@/lib/dates";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";
import {
  ORDER_KIND_LABELS,
  ORDER_STATUS_LABELS,
  REFUND_REASON_LABELS,
} from "@/modules/moderation/labels";

export type OrderExportInput = {
  /** Días en hora de Buenos Aires, por fecha de pago. */
  from: Date;
  to: Date;
  onlyUninvoiced: boolean;
};

export const ORDER_EXPORT_HEADERS = [
  "Fecha de pago",
  "Orden",
  "Tipo",
  "Monto",
  "Fundador",
  "Estado",
  "Nombre",
  "Apellido",
  "DNI",
  "Email",
  "Aviso",
  "Facturada",
  "Comprobante",
  "Devolución",
] as const;

const UNREADABLE = "(no se pudo leer)";

function readDni(encrypted: string | null, keys: SecretKeys): string {
  if (!encrypted) return "";
  try {
    return decryptText(encrypted, keys);
  } catch {
    return UNREADABLE;
  }
}

export async function exportOrdersCsv(
  deps: { db: Database; adminEmails: readonly string[] },
  actor: AdminActor,
  input: OrderExportInput,
  keys: SecretKeys,
): Promise<{ filename: string; csv: string; rows: number }> {
  const start = startOfDayBuenosAires(input.from);
  const end = endOfDayBuenosAires(input.to);
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const rows = await tx
      .select({
        id: orders.id,
        paidAt: orders.paidAt,
        kind: orders.kind,
        amount: orders.amount,
        isFounder: orders.isFounder,
        status: orders.status,
        invoiceNumber: orders.invoiceNumber,
        invoicedAt: orders.invoicedAt,
        refundReason: orders.refundReason,
        refundAmount: orders.refundAmount,
        email: user.email,
        listingCode: listings.code,
        declarationFirstName: declarations.firstName,
        declarationLastName: declarations.lastName,
        declarationDni: declarations.dniEncrypted,
        profileFirstName: userProfiles.firstName,
        profileLastName: userProfiles.lastName,
        profileDni: userProfiles.dniEncrypted,
      })
      .from(orders)
      .innerJoin(user, eq(user.id, orders.userId))
      .innerJoin(listings, eq(listings.id, orders.listingId))
      .leftJoin(declarations, eq(declarations.id, orders.declarationId))
      .leftJoin(userProfiles, eq(userProfiles.userId, orders.userId))
      .where(
        and(
          inArray(orders.status, ["paid", "refunded"]),
          gte(orders.paidAt, start),
          lt(orders.paidAt, end),
          input.onlyUninvoiced ? isNull(orders.invoicedAt) : undefined,
        ),
      )
      .orderBy(asc(orders.paidAt));

    // Primero el registro; recién después se descifra.
    await recordAudit(tx, {
      actorId: actor.id,
      action: "orders_exported",
      entityType: "orders",
      entityId: null,
      data: {
        from: dayKey(input.from),
        to: dayKey(input.to),
        onlyUninvoiced: input.onlyUninvoiced,
        rows: rows.length,
      },
    });

    const csv = toCsv(
      ORDER_EXPORT_HEADERS,
      rows.map((row) => [
        row.paidAt ? `${formatDate(row.paidAt)} ${formatTime(row.paidAt)}` : "",
        row.id,
        ORDER_KIND_LABELS[row.kind],
        row.amount,
        row.isFounder,
        ORDER_STATUS_LABELS[row.status],
        row.declarationFirstName ?? row.profileFirstName ?? "",
        row.declarationLastName ?? row.profileLastName ?? "",
        readDni(row.declarationDni ?? row.profileDni, keys),
        row.email,
        row.listingCode,
        row.invoicedAt !== null,
        row.invoiceNumber ?? "",
        // Un arrepentimiento aprobado ya anota el motivo antes de que se devuelva: la columna
        // dice "Devolución" solo cuando Mercado Pago la informó.
        row.status === "refunded" && row.refundReason
          ? `${REFUND_REASON_LABELS[row.refundReason]}${row.refundAmount ? ` (${row.refundAmount})` : ""}`
          : row.status === "refunded"
            ? `Sin motivo${row.refundAmount ? ` (${row.refundAmount})` : ""}`
            : "",
      ]),
    );
    return {
      filename: `ordenes-${dayKey(input.from)}-a-${dayKey(input.to)}.csv`,
      csv,
      rows: rows.length,
    };
  });
}
