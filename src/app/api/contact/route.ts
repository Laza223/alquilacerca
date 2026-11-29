import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { serverEnv } from "@/lib/env";
import { createTurnstileVerifier } from "@/lib/turnstile";
import { clientIpFrom } from "@/modules/auth/otp-guard";
import { getCurrentUser } from "@/modules/auth/session";
import { requestContact } from "@/modules/leads/contact";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

/** Entrega el enlace de WhatsApp de un aviso (ver `requestContact`). */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const env = serverEnv();
  const result = await requestContact(
    {
      db: getDb(),
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? env.BETTER_AUTH_URL,
      hashSecret: env.HASH_SECRET,
      verifyTurnstile: createTurnstileVerifier(env.TURNSTILE_SECRET_KEY),
    },
    await getCurrentUser(),
    body,
    { ip: clientIpFrom(request.headers) ?? undefined },
  );
  if (!result.ok) {
    return NextResponse.json(
      { code: result.code, message: result.message, retryAfterSeconds: result.retryAfterSeconds },
      { status: result.status, headers: NO_STORE },
    );
  }
  return NextResponse.json({ whatsappUrl: result.whatsappUrl }, { headers: NO_STORE });
}
