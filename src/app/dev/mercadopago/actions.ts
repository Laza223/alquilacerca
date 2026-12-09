"use server";

/**
 * Acciones del Mercado Pago simulado. Solo existen mientras no hay credenciales de Mercado Pago
 * (fuera de producción). Simulan lo que hace Mercado Pago: cobrar, mandar el aviso de pago
 * **firmado** a la ruta real y devolver a quien pagó a la página de retorno.
 */
import { redirect } from "next/navigation";
import { z } from "zod";
import { expireListings } from "@/modules/listings/expiry";
import { notificationDeps } from "@/modules/notifications/deps";
import { paymentDeps } from "@/modules/payments/deps";
import type { FakeProvider } from "@/modules/payments/provider-fake";
import { getFakeProvider } from "@/modules/payments/provider";
import { reconcileOrders } from "@/modules/payments/reconcile";

function fakeOrFail(): FakeProvider {
  const fake = getFakeProvider();
  if (!fake) throw new Error("Mercado Pago simulado no está activo");
  return fake;
}

async function sendNotification(fake: FakeProvider, mpOrderId: string, action: string) {
  const notification = fake.notification(mpOrderId, { action });
  try {
    await fetch(notification.url, {
      method: "POST",
      headers: notification.headers,
      body: JSON.stringify(notification.body),
      cache: "no-store",
    });
  } catch (error) {
    console.error("Mercado Pago simulado: no se pudo mandar el aviso de pago", error);
  }
}

const choiceSchema = z
  .enum(["approve", "reject", "wrong_amount", "approve_silently", "back"])
  .catch("back");

export async function fakeCheckoutAction(formData: FormData) {
  const fake = fakeOrFail();
  const mpOrderId = String(formData.get("order") ?? "");
  const choice = choiceSchema.parse(formData.get("choice"));
  const checkout = await fake.getCheckout(mpOrderId);
  if (!checkout) redirect("/");
  const back = new URL(checkout.returnUrl);

  if (choice === "back") {
    back.searchParams.set("status", "null");
    redirect(back.toString());
  }
  const payment = await fake.pay(mpOrderId, {
    status: choice === "reject" ? "rejected" : "approved",
    amount: choice === "wrong_amount" ? Math.max(1, checkout.amount - 1) : undefined,
  });
  if (choice !== "approve_silently") await sendNotification(fake, mpOrderId, "order.processed");
  back.searchParams.set("order_id", mpOrderId);
  back.searchParams.set("payment_id", payment.id);
  back.searchParams.set("status", payment.status);
  back.searchParams.set("collection_status", payment.status);
  back.searchParams.set("external_reference", checkout.orderId);
  redirect(back.toString());
}

export async function fakeRefundAction(formData: FormData) {
  const fake = fakeOrFail();
  const paymentId = String(formData.get("payment") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const current = await fake.findPayment(paymentId);
  if (!current) redirect("/dev/mercadopago/pagos");
  if (kind === "chargeback") await fake.chargeback(paymentId);
  else if (kind === "partial") await fake.refund(paymentId, Math.floor(current.amountCents / 200));
  else await fake.refund(paymentId);
  await sendNotification(fake, current.mpOrderId, "order.refunded");
  redirect("/dev/mercadopago/pagos");
}

/** Corre a mano las tareas programadas de pagos y vencimiento. */
export async function runTasksAction(formData: FormData) {
  fakeOrFail();
  const task = String(formData.get("task") ?? "");
  if (task === "reconcile") await reconcileOrders(paymentDeps());
  if (task === "expire") await expireListings(notificationDeps());
  redirect("/dev/mercadopago/pagos");
}
