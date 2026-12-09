"use server";

import { z } from "zod";
import { dniKeys } from "@/modules/auth/profile";
import { fail, ok } from "@/modules/auth/guards";
import { blockIdentity, reactivateUser, suspendUser } from "@/modules/moderation/decisions";
import { adminDeps } from "@/modules/moderation/deps";
import { REJECTION_REASONS } from "@/modules/moderation/labels";
import { runAdminAction } from "../_lib/guard";

const userId = z.string().min(1).max(200);

const suspendSchema = z.object({
  userId,
  reason: z.string().trim().min(1, "Escribí el motivo.").max(1000),
  rejectListings: z.boolean(),
  rejectionReason: z.enum(REJECTION_REASONS, { error: "Elegí un motivo para dar de baja." }),
});

export async function suspendUserAction(input: z.input<typeof suspendSchema>) {
  return runAdminAction(suspendSchema, input, async (data, admin) => {
    const result = await suspendUser(adminDeps(), admin, data);
    return result.ok
      ? ok({ rejectedCodes: result.rejectedCodes })
      : fail(result.reason, result.message);
  });
}

const reactivateSchema = z.object({ userId });

export async function reactivateUserAction(input: z.input<typeof reactivateSchema>) {
  return runAdminAction(reactivateSchema, input, async (data, admin) => {
    const result = await reactivateUser(adminDeps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}

const blockFromUserSchema = z.object({
  userId,
  kind: z.enum(["phone", "dni", "email"]),
  reason: z.string().trim().min(1, "Escribí el motivo.").max(1000),
});

/** Bloquea un dato tomado de la cuenta: el DNI se bloquea sin que admin tenga que verlo. */
export async function blockUserIdentityAction(input: z.input<typeof blockFromUserSchema>) {
  return runAdminAction(blockFromUserSchema, input, async (data, admin) => {
    const result = await blockIdentity(
      adminDeps(),
      admin,
      { source: "user", kind: data.kind, userId: data.userId, reason: data.reason },
      dniKeys(),
    );
    return result.ok ? ok({ created: result.created }) : fail(result.reason, result.message);
  });
}
