"use server";

import { z } from "zod";
import { getStorage } from "@/modules/media/storage";
import { fail, ok } from "@/modules/auth/guards";
import { adminDeps } from "@/modules/moderation/deps";
import { linkWithdrawalOrder, resolveWithdrawal } from "@/modules/payments/withdrawal-admin";
import { runAdminAction } from "../_lib/guard";

const linkSchema = z.object({ withdrawalId: z.uuid(), orderId: z.uuid() });

export async function linkWithdrawalAction(input: z.input<typeof linkSchema>) {
  return runAdminAction(linkSchema, input, async (data, admin) => {
    const result = await linkWithdrawalOrder(adminDeps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}

const resolveSchema = z.object({
  withdrawalId: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  message: z.string().trim().max(1000).optional(),
});

export async function resolveWithdrawalAction(input: z.input<typeof resolveSchema>) {
  return runAdminAction(resolveSchema, input, async (data, admin) => {
    const result = await resolveWithdrawal({ ...adminDeps(), storage: getStorage() }, admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}
