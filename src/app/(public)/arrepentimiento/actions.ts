"use server";

/**
 * Pedido de arrepentimiento (P-09). No pide sesión. Solo pasa la entrada al módulo, que la valida
 * de nuevo en el servidor (regla 5).
 */
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env";
import { createTurnstileVerifier } from "@/lib/turnstile";
import { clientIpFrom } from "@/modules/auth/otp-guard";
import { notificationDeps } from "@/modules/notifications/deps";
import { submitWithdrawal, type WithdrawalResult } from "@/modules/payments/withdrawals";

export async function submitWithdrawalAction(input: unknown): Promise<WithdrawalResult> {
  const env = serverEnv();
  return submitWithdrawal(
    {
      ...notificationDeps(),
      hashSecret: env.HASH_SECRET,
      verifyTurnstile: createTurnstileVerifier(env.TURNSTILE_SECRET_KEY),
    },
    input,
    { ip: clientIpFrom(await headers()) },
  );
}
