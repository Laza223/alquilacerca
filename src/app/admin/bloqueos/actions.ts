"use server";

import { z } from "zod";
import { dniKeys } from "@/modules/auth/profile";
import { fail, ok } from "@/modules/auth/guards";
import { blockIdentity, unblockIdentity } from "@/modules/moderation/decisions";
import { adminDeps } from "@/modules/moderation/deps";
import { runAdminAction } from "../_lib/guard";

const blockSchema = z.object({
  kind: z.enum(["phone", "dni", "email"], { error: "Elegí qué bloquear." }),
  value: z.string().trim().min(1, "Escribí el dato.").max(200),
  reason: z.string().trim().min(1, "Escribí el motivo.").max(1000),
});

export async function blockValueAction(input: z.input<typeof blockSchema>) {
  return runAdminAction(blockSchema, input, async (data, admin) => {
    const result = await blockIdentity(adminDeps(), admin, { source: "value", ...data }, dniKeys());
    return result.ok ? ok({ created: result.created }) : fail(result.reason, result.message);
  });
}

const unblockSchema = z.object({ id: z.uuid() });

export async function unblockAction(input: z.input<typeof unblockSchema>) {
  return runAdminAction(unblockSchema, input, async (data, admin) => {
    const result = await unblockIdentity(adminDeps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}
