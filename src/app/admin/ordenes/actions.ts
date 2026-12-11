"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { fail, ok } from "@/modules/auth/guards";
import { adminEmailSet } from "@/modules/auth/session";
import { REFUND_REASONS } from "@/modules/moderation/labels";
import { resolvePaymentIssue } from "@/modules/payments/issues";
import { markOrderInvoiced, setRefundReason } from "@/modules/payments/orders-admin";
import { runAdminAction } from "../_lib/guard";

function deps() {
  return { db: getDb(), adminEmails: [...adminEmailSet()] };
}

const invoiceSchema = z.object({
  orderId: z.uuid(),
  invoiceNumber: z.string().trim().min(1, "Escribí el número de comprobante.").max(60),
});

export async function markInvoicedAction(input: z.input<typeof invoiceSchema>) {
  return runAdminAction(invoiceSchema, input, async (data, admin) => {
    const result = await markOrderInvoiced(deps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}

const refundReasonSchema = z.object({
  orderId: z.uuid(),
  reason: z.enum(REFUND_REASONS, { error: "Elegí un motivo." }),
});

export async function setRefundReasonAction(input: z.input<typeof refundReasonSchema>) {
  return runAdminAction(refundReasonSchema, input, async (data, admin) => {
    const result = await setRefundReason(deps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}

const issueSchema = z.object({
  issueId: z.uuid(),
  note: z.string().trim().min(1, "Contá qué hiciste.").max(1000),
});

export async function resolveIssueAction(input: z.input<typeof issueSchema>) {
  return runAdminAction(issueSchema, input, async (data, admin) => {
    const result = await resolvePaymentIssue(deps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}
