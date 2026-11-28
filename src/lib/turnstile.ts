import { z } from "zod";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const responseSchema = z.object({
  success: z.boolean(),
  "error-codes": z.array(z.string()).default([]),
});

export type TurnstileVerifier = (token: string, remoteIp?: string) => Promise<boolean>;

/**
 * Verifica en el servidor un token de Cloudflare Turnstile.
 * Si Cloudflare no responde, el pedido se rechaza (no se deja pasar sin verificar).
 */
export function createTurnstileVerifier(secret: string): TurnstileVerifier {
  return async (token, remoteIp) => {
    if (!token || token.length > 2048) return false;
    try {
      const response = await fetch(SITEVERIFY_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ secret, response: token, remoteip: remoteIp }),
        signal: AbortSignal.timeout(8000),
      });
      const parsed = responseSchema.safeParse(await response.json());
      return parsed.success && parsed.data.success;
    } catch {
      return false;
    }
  };
}
