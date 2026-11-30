/**
 * Elige con qué Mercado Pago se habla, como `getStorage()` con R2:
 * - Con `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET`: el real.
 * - En producción sin esas variables: error claro, nunca la simulación.
 * - En el resto (local, pruebas, vistas previas sin credenciales): Mercado Pago simulado.
 */
import { serverEnv } from "@/lib/env";
import { createMercadoPagoProvider } from "./mercadopago";
import { createFakeProvider, fileFakeStore, type FakeProvider } from "./provider-fake";
import type { PaymentProvider } from "./types";

export class PaymentsNotConfiguredError extends Error {
  constructor() {
    super(
      "Faltan MERCADOPAGO_ACCESS_TOKEN y MERCADOPAGO_WEBHOOK_SECRET: en producción no se puede cobrar con Mercado Pago simulado.",
    );
    this.name = "PaymentsNotConfiguredError";
  }
}

let cached: PaymentProvider | undefined;
let fakeProvider: FakeProvider | undefined;

export function getPaymentProvider(): PaymentProvider {
  if (cached) return cached;
  const env = serverEnv();
  if (env.MERCADOPAGO_ACCESS_TOKEN && env.MERCADOPAGO_WEBHOOK_SECRET) {
    cached = createMercadoPagoProvider({
      accessToken: env.MERCADOPAGO_ACCESS_TOKEN,
      webhookSecret: env.MERCADOPAGO_WEBHOOK_SECRET,
    });
  } else if (env.VERCEL_ENV === "production") {
    throw new PaymentsNotConfiguredError();
  } else {
    fakeProvider = createFakeProvider({
      store: fileFakeStore(env.FAKE_MERCADOPAGO_DIR),
      secret: `fake-mercadopago:${env.HASH_SECRET}`,
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? env.BETTER_AUTH_URL,
    });
    cached = fakeProvider;
  }
  return cached;
}

/** La simulación activa, o `null` si se habla con el Mercado Pago real. */
export function getFakeProvider(): FakeProvider | null {
  try {
    getPaymentProvider();
  } catch (error) {
    if (error instanceof PaymentsNotConfiguredError) return null;
    throw error;
  }
  return fakeProvider ?? null;
}
