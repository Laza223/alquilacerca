import { NextResponse } from "next/server";
import { paymentDeps } from "@/modules/payments/deps";
import { handleMercadoPagoWebhook } from "@/modules/payments/webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/**
 * Entrada de los avisos de pago de Mercado Pago. Solo pasa el pedido al módulo: la firma, el
 * registro, la consulta del pago y su aplicación están en `src/modules/payments/webhook.ts`.
 */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const result = await handleMercadoPagoWebhook(paymentDeps(), {
    url: request.url,
    headers: request.headers,
    body,
  });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
