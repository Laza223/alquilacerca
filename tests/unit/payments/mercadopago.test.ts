/**
 * Lo que se le manda a Mercado Pago y cómo se leen sus respuestas y avisos (M3, criterios 4 y 14).
 */
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildPreferenceBody,
  parsePayment,
  toBuenosAiresIso,
  toCents,
  verifyMercadoPagoSignature,
} from "@/modules/payments/mercadopago";
import { eventKeyFor } from "@/modules/payments/webhook";

const now = new Date("2026-11-29T15:00:00.000Z");
const input = {
  orderId: "0b8f3c1e-1111-4000-8000-000000000000",
  title: "AlquilaCerca · Publicación 30 días · aviso 1001",
  amount: 11_111,
  expiresAt: new Date("2026-11-29T15:30:00.000Z"),
  now,
  notificationUrl: "https://alquilacerca.test/api/webhooks/mercadopago",
  returnUrl: "https://alquilacerca.test/pago/resultado?orden=0b8f3c1e-1111-4000-8000-000000000000",
};

describe("link de pago", () => {
  const body = buildPreferenceBody(input);

  it("criterio 14: no ofrece efectivo ni cajeros", () => {
    expect(body.payment_methods.excluded_payment_types).toEqual([{ id: "ticket" }, { id: "atm" }]);
  });

  it("usa modo binario y vence con la reserva", () => {
    expect(body.binary_mode).toBe(true);
    expect(body.expires).toBe(true);
    expect(body.expiration_date_from).toBe("2026-11-29T12:00:00.000-03:00");
    expect(body.expiration_date_to).toBe("2026-11-29T12:30:00.000-03:00");
  });

  it("lleva la orden como referencia externa, un solo ítem en pesos y las direcciones", () => {
    expect(body.external_reference).toBe(input.orderId);
    expect(body.items).toEqual([
      {
        id: input.orderId,
        title: input.title,
        quantity: 1,
        currency_id: "ARS",
        unit_price: 11_111,
      },
    ]);
    expect(body.notification_url).toBe(input.notificationUrl);
    expect(body.back_urls).toEqual({
      success: input.returnUrl,
      failure: input.returnUrl,
      pending: input.returnUrl,
    });
    expect(body.auto_return).toBe("approved");
  });

  it("formatea la hora de Buenos Aires con su desfase", () => {
    expect(toBuenosAiresIso(new Date("2026-01-01T02:00:00.000Z"))).toBe(
      "2025-12-31T23:00:00.000-03:00",
    );
  });
});

describe("criterio 4: firma de los avisos", () => {
  const secret = "secreto-de-prueba";
  const sign = (manifest: string) => createHmac("sha256", secret).update(manifest).digest("hex");
  const ts = "1704908010";
  const header = `ts=${ts},v1=${sign(`id:123456;request-id:abc-1;ts:${ts};`)}`;

  it("acepta una firma válida", () => {
    expect(
      verifyMercadoPagoSignature(
        { xSignature: header, xRequestId: "abc-1", dataId: "123456" },
        secret,
      ),
    ).toBe(true);
  });

  it("acepta espacios y otro orden en la cabecera", () => {
    const [tsPart, v1Part] = header.split(",");
    expect(
      verifyMercadoPagoSignature(
        { xSignature: ` ${v1Part} , ${tsPart} `, xRequestId: "abc-1", dataId: "123456" },
        secret,
      ),
    ).toBe(true);
  });

  it("rechaza otro pago, otro pedido, otra clave o una firma alterada", () => {
    const cases = [
      { xSignature: header, xRequestId: "abc-1", dataId: "999999" },
      { xSignature: header, xRequestId: "otro", dataId: "123456" },
      {
        xSignature: header.replace(/.$/, (c) => (c === "0" ? "1" : "0")),
        xRequestId: "abc-1",
        dataId: "123456",
      },
    ];
    for (const signature of cases)
      expect(verifyMercadoPagoSignature(signature, secret)).toBe(false);
    expect(
      verifyMercadoPagoSignature(
        { xSignature: header, xRequestId: "abc-1", dataId: "123456" },
        "otra",
      ),
    ).toBe(false);
  });

  it("rechaza cabeceras faltantes o mal formadas", () => {
    for (const xSignature of [null, "", "v1=abc", `ts=${ts}`, "ts=abc,v1=def", "basura"]) {
      expect(
        verifyMercadoPagoSignature({ xSignature, xRequestId: "abc-1", dataId: "123456" }, secret),
      ).toBe(false);
    }
  });

  it("si falta el x-request-id, la parte se omite del manifiesto", () => {
    const withoutRequest = `ts=${ts},v1=${sign(`id:123456;ts:${ts};`)}`;
    expect(
      verifyMercadoPagoSignature(
        { xSignature: withoutRequest, xRequestId: null, dataId: "123456" },
        secret,
      ),
    ).toBe(true);
  });
});

describe("leer un pago", () => {
  it("convierte montos a centavos sin decimales de punto flotante", () => {
    expect(toCents(24.5)).toBe(2450);
    expect(toCents("24.50")).toBe(2450);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(null)).toBe(0);
  });

  it("lee los campos que usa el sistema", () => {
    expect(
      parsePayment({
        id: 123456,
        status: "approved",
        status_detail: "accredited",
        external_reference: "orden-1",
        transaction_amount: "1111.00",
        currency_id: "ARS",
        date_approved: "2026-11-29T12:00:00.000-03:00",
        transaction_amount_refunded: 0,
      }),
    ).toEqual({
      id: "123456",
      status: "approved",
      statusDetail: "accredited",
      externalReference: "orden-1",
      amountCents: 111_100,
      currency: "ARS",
      approvedAt: new Date("2026-11-29T15:00:00.000Z"),
      refundedCents: 0,
    });
    expect(parsePayment({ nada: true })).toBeNull();
  });
});

describe("clave de un aviso", () => {
  it("usa el id de la notificación y, si falta, el x-request-id", () => {
    expect(eventKeyFor({ id: 99 }, "req-1", "123")).toBe("mp:99");
    expect(eventKeyFor({}, "req-1", "123")).toBe("req:req-1");
    expect(eventKeyFor({ action: "payment.updated" }, null, "123")).toBe(
      "data:123:payment.updated",
    );
  });
});
