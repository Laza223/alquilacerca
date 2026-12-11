"use server";

/** Pedido de baja de servicio. No pide sesión: el módulo valida todo en el servidor (regla 5). */
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env";
import { createTurnstileVerifier } from "@/lib/turnstile";
import { clientIpFrom } from "@/modules/auth/otp-guard";
import { notificationDeps } from "@/modules/notifications/deps";
import { submitCancellation } from "@/modules/payments/cancellations";
import type { WithdrawalResult } from "@/modules/payments/withdrawals";

export async function submitCancellationAction(input: unknown): Promise<WithdrawalResult> {
  const env = serverEnv();
  return submitCancellation(
    {
      ...notificationDeps(),
      hashSecret: env.HASH_SECRET,
      verifyTurnstile: createTurnstileVerifier(env.TURNSTILE_SECRET_KEY),
    },
    input,
    { ip: clientIpFrom(await headers()) },
  );
}
