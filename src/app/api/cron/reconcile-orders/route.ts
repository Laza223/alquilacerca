import { NextResponse } from "next/server";
import { paymentDeps } from "@/modules/payments/deps";
import { reconcileOrders } from "@/modules/payments/reconcile";
import { isCronRequest } from "../_auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tarea programada `reconcile-orders`: busca en Mercado Pago los pagos de las órdenes pendientes. */
export async function GET(request: Request) {
  if (!isCronRequest(request))
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const result = await reconcileOrders(paymentDeps());
  return NextResponse.json(result);
}
