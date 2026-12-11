/**
 * Lo que se le manda a Mercado Pago (API de Orders) y cómo se leen sus respuestas y avisos (M3,
 * criterios 4 y 14).
 */
import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildOrderBody,
  createMercadoPagoProvider,
  parseOrder,
  toCents,
  toExpirationDuration,
  verifyMercadoPagoSignature,
} from "@/modules/payments/mercadopago";
import { PaymentProviderError } from "@/modules/payments/types";
import { eventKeyFor } from "@/modules/payments/webhook";

const now = new Date("2026-11-29T15:00:00.000Z");
const input = {
  orderId: "0b8f3c1e-1111-4000-8000-000000000000",
  title: "AlquilaCerca · Publicación 30 días · propiedad 1001",
  amount: 11_111,
  expiresAt: new Date("2026-11-29T15:30:00.000Z"),
  now,
  returnUrl: "https://alquilacerca.test/pago/resultado?orden=0b8f3c1e-1111-4000-8000-000000000000",
};

describe("orden de pago", () => {
  const body = buildOrderBody(input);

  it("criterio 14: no ofrece efectivo ni cajeros", () => {
    expect(body.config.payment_method.not_allowed_types).toEqual(["ticket", "atm"]);
  });

  it("se resuelve en el momento, vence con la reserva y deja reintentar", () => {
    expect(body.capture_mode).toBe("automatic");
    expect(body.expiration_time).toBe("PT1800S");
    expect(body.config.online.retries).toEqual({ allowed: true });
  });

  it("lleva nuestra orden como referencia, un ítem y el monto en texto", () => {
    expect(body).toMatchObject({
      type: "online",
      processing_mode: "manual",
      external_reference: input.orderId,
      total_amount: "11111.00",
    });
    expect(body.items).toEqual([{ title: input.title, quantity: 1, unit_price: "11111.00" }]);
    expect(body.config.online).toMatchObject({
      success_url: input.returnUrl,
      failure_url: input.returnUrl,
      pending_url: input.returnUrl,
      auto_return: "approved",
    });
    // Mercado Pago no admite dirección de avisos por orden.
    expect(JSON.stringify(body)).not.toContain("notification_url");
  });

  it("en el resumen de la tarjeta figura AlquilaCerca", () => {
    expect(body.config.statement_descriptor).toBe("ALQUILACERCA");
  });

  it("nunca pide un link que nazca vencido", () => {
    expect(toExpirationDuration(now, new Date(now.getTime() + 1_999))).toBe("PT1S");
    for (const offset of [999, 0, -60_000]) {
      expect(() => toExpirationDuration(now, new Date(now.getTime() + offset))).toThrow(
        PaymentProviderError,
      );
    }
  });
});

type Transactions = {
  payments?: Record<string, unknown>[];
  refunds?: Record<string, unknown>[];
  chargebacks?: Record<string, unknown>[];
};

function mpOrder(status: string, detail: string, transactions?: Transactions) {
  return {
    id: "ORD01PRUEBA",
    status,
    status_detail: detail,
    external_reference: input.orderId,
    currency: "ARS",
    total_amount: "1111.00",
    last_updated_date: "2026-11-29T15:00:00.000Z",
    ...(transactions ? { transactions } : {}),
  };
}

const paid = (over: Record<string, unknown> = {}) => ({
  id: "PAY01APROBADO",
  status: "processed",
  status_detail: "accredited",
  amount: "1111.00",
  paid_amount: "1111.00",
  ...over,
});

describe("leer una orden", () => {
  it("un cobro acreditado es un pago aprobado con el id del pago", () => {
    expect(parseOrder(mpOrder("processed", "accredited", { payments: [paid()] }))).toEqual([
      {
        id: "PAY01APROBADO",
        status: "approved",
        statusDetail: "accredited",
        externalReference: input.orderId,
        amountCents: 111_100,
        currency: "ARS",
        approvedAt: new Date("2026-11-29T15:00:00.000Z"),
        refundedCents: 0,
      },
    ]);
  });

  it("una orden sin intentos, o con uno todavía sin cobrar, no informa pagos", () => {
    expect(parseOrder(mpOrder("created", "created"))).toEqual([]);
    expect(
      parseOrder(mpOrder("created", "created", { payments: [paid({ status: "created" })] })),
    ).toEqual([]);
  });

  it("informa cada intento: el rechazado y el aprobado", () => {
    const payments = parseOrder(
      mpOrder("processed", "accredited", {
        payments: [
          paid({ id: "PAY01RECHAZADO", status: "failed", status_detail: "rejected_by_issuer" }),
          paid(),
        ],
      }),
    );
    expect(payments?.map((p) => [p.id, p.status])).toEqual([
      ["PAY01RECHAZADO", "rejected"],
      ["PAY01APROBADO", "approved"],
    ]);
  });

  it.each([
    ["failed", "insufficient_amount", "rejected"],
    ["action_required", "waiting_retry", "rejected"],
    ["canceled", "canceled", "cancelled"],
    ["expired", "expired", "cancelled"],
    ["processing", "in_process", "in_process"],
    ["action_required", "waiting_payment", "pending"],
    ["estado_nuevo", "algo", "unknown_estado_nuevo"],
    // Un estado de otra API nunca activa nada.
    ["approved", "accredited", "unknown_approved"],
    ["charged_back_pending", "algo", "unknown_charged_back_pending"],
    // "Procesado" con un detalle que no conocemos no activa nada.
    ["processed", "algo", "processed"],
  ])("un intento %s/%s se lee como %s", (status, detail, expected) => {
    const [payment] =
      parseOrder(
        mpOrder(status, detail, { payments: [paid({ status, status_detail: detail })] }),
      ) ?? [];
    expect(payment?.status).toBe(expected);
  });

  it("devolución parcial: sigue aprobado y suma solo las devoluciones procesadas de ese cobro", () => {
    const [payment] =
      parseOrder(
        mpOrder("processed", "partially_refunded", {
          payments: [paid({ status_detail: "partially_refunded" })],
          refunds: [
            { transaction_id: "PAY01APROBADO", amount: "100.50", status: "processed" },
            { transaction_id: "PAY01APROBADO", amount: "200.00", status: "processed" },
            { transaction_id: "PAY01APROBADO", amount: "900.00", status: "failed" },
            { transaction_id: "PAY01OTRO", amount: "900.00", status: "processed" },
          ],
        }),
      ) ?? [];
    expect(payment).toMatchObject({ status: "approved", refundedCents: 30_050, approvedAt: null });
  });

  it("si dice parcial pero no dice cuánto, no adivina", () => {
    const [payment] =
      parseOrder(
        mpOrder("processed", "partially_refunded", {
          payments: [paid({ status_detail: "partially_refunded" })],
        }),
      ) ?? [];
    expect(payment).toMatchObject({ status: "partially_refunded", refundedCents: 0 });
  });

  it("devolución total, aunque solo la informe la orden", () => {
    const byPayment = mpOrder("refunded", "refunded", {
      payments: [paid({ status: "refunded", status_detail: "refunded" })],
    });
    const byOrder = mpOrder("refunded", "refunded", { payments: [paid()] });
    for (const order of [byPayment, byOrder]) {
      expect(parseOrder(order)?.[0]).toMatchObject({
        status: "refunded",
        refundedCents: 111_100,
      });
    }
  });

  it("contracargo: por el estado del cobro, por la lista de contracargos o por la orden", () => {
    const cases = [
      mpOrder("charged_back", "in_process", {
        payments: [paid({ status: "charged_back", status_detail: "in_process" })],
      }),
      mpOrder("processed", "accredited", {
        payments: [paid()],
        chargebacks: [{ transaction_id: "PAY01APROBADO", status: "in_process" }],
      }),
      mpOrder("charged_back", "settled", { payments: [paid()] }),
    ];
    for (const order of cases) expect(parseOrder(order)?.[0]?.status).toBe("charged_back");
  });

  it("un contracargo de otro cobro no arrastra a este, y un rechazado nunca es contracargo", () => {
    const payments = parseOrder(
      mpOrder("charged_back", "in_process", {
        payments: [
          paid(),
          paid({ id: "PAY01RECHAZADO", status: "failed", status_detail: "high_risk" }),
        ],
        chargebacks: [{ transaction_id: "PAY01OTRO" }],
      }),
    );
    expect(payments?.map((p) => p.status)).toEqual(["approved", "rejected"]);
  });

  it("con dos cobros, lo que diga la orden no arrastra al que no se devolvió", () => {
    const refunded = paid({ id: "PAY01DUPLICADO", status: "refunded", status_detail: "refunded" });
    for (const status of ["refunded", "charged_back"]) {
      const payments = parseOrder(mpOrder(status, status, { payments: [paid(), refunded] }));
      expect(payments?.map((p) => [p.id, p.status])).toEqual([
        ["PAY01APROBADO", "approved"],
        ["PAY01DUPLICADO", "refunded"],
      ]);
    }
  });

  it("una devolución informada como parcial nunca se lee como total", () => {
    const [payment] =
      parseOrder(
        mpOrder("refunded", "refunded", {
          payments: [paid({ status: "refunded", status_detail: "partially_refunded" })],
          refunds: [{ transaction_id: "PAY01APROBADO", amount: "1.00", status: "processed" }],
        }),
      ) ?? [];
    expect(payment).toMatchObject({ status: "approved", refundedCents: 100 });
  });

  it("una orden que dice cobrada y no trae el pago no se toma como sin pagar", () => {
    for (const status of ["processed", "refunded", "charged_back"]) {
      expect(parseOrder(mpOrder(status, status))).toBeNull();
      const onlyFailed = { payments: [paid({ status: "failed" })] };
      expect(parseOrder(mpOrder(status, status, onlyFailed))).toBeNull();
    }
    expect(parseOrder(mpOrder("canceled", "expired"))).toEqual([]);
  });

  it("una orden cobrada con un intento raro se informa, para que admin se entere", () => {
    for (const [attempt, status] of [
      ["estado_nuevo", "unknown_estado_nuevo"],
      ["processing", "in_process"],
    ]) {
      const raw = mpOrder("processed", "accredited", { payments: [paid({ status: attempt })] });
      expect(parseOrder(raw)).toMatchObject([{ status }]);
    }
  });

  it("una parcial informada solo en la orden tampoco se pierde ni se toma como total", () => {
    const noAmount = mpOrder("processed", "partially_refunded", { payments: [paid()] });
    expect(parseOrder(noAmount)).toMatchObject([{ status: "partially_refunded" }]);
    const withAmount = mpOrder("refunded", "partially_refunded", {
      payments: [paid()],
      refunds: [{ transaction_id: "PAY01APROBADO", amount: "1.00", status: "processed" }],
    });
    expect(parseOrder(withAmount)).toMatchObject([{ status: "approved", refundedCents: 100 }]);
  });

  it("una respuesta sin la forma esperada no se interpreta", () => {
    expect(parseOrder({ nada: true })).toBeNull();
    expect(parseOrder(null)).toBeNull();
  });

  it("convierte montos a centavos sin decimales de punto flotante", () => {
    expect(toCents(24.5)).toBe(2450);
    expect(toCents("24.50")).toBe(2450);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(null)).toBe(0);
  });
});

describe("llamadas a Mercado Pago", () => {
  const provider = createMercadoPagoProvider({
    accessToken: "token-de-prueba",
    webhookSecret: "s",
  });

  function answer(status: number, body: unknown) {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  afterEach(() => vi.unstubAllGlobals());

  it("crea la orden con nuestra orden como clave de idempotencia", async () => {
    const fetchMock = answer(201, {
      id: "ORD01PRUEBA",
      checkout_url: "https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=ORD01PRUEBA",
    });
    expect(await provider.createCheckout(input)).toEqual({
      mpOrderId: "ORD01PRUEBA",
      checkoutUrl: "https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=ORD01PRUEBA",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.mercadopago.com/v1/orders",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer token-de-prueba",
          "X-Idempotency-Key": input.orderId,
        }),
      }),
    );
  });

  it("si Mercado Pago rechaza o responde otra cosa, falla con un error propio", async () => {
    answer(400, { errors: [{ code: "property_value" }] });
    await expect(provider.createCheckout(input)).rejects.toThrow("(400: property_value)");
    answer(201, { id: "ORD01PRUEBA" });
    await expect(provider.createCheckout(input)).rejects.toThrow(PaymentProviderError);
  });

  it("consulta la orden y devuelve sus intentos", async () => {
    const fetchMock = answer(200, mpOrder("processed", "accredited", { payments: [paid()] }));
    expect((await provider.getPayments("ORD01PRUEBA"))?.[0]?.id).toBe("PAY01APROBADO");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.mercadopago.com/v1/orders/ORD01PRUEBA",
      expect.anything(),
    );
  });

  it("una orden desconocida es null; cualquier otra falla es un error", async () => {
    answer(404, { errors: [{ code: "order_not_found" }] });
    expect(await provider.getPayments("ORD01PRUEBA")).toBeNull();
    answer(400, { errors: [{ code: "invalid_path_param" }] });
    expect(await provider.getPayments("ORD01PRUEBA")).toBeNull();
    for (const status of [400, 401, 429, 500]) {
      answer(status, { errors: [{ code: "otra_cosa" }] });
      await expect(provider.getPayments("ORD01PRUEBA")).rejects.toThrow(PaymentProviderError);
    }
  });

  it("no consulta un id que no es de una orden", async () => {
    const fetchMock = answer(200, {});
    for (const id of ["123456", "ORD/../users/me", "ORD1?x=1", ""]) {
      expect(await provider.getPayments(id)).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("criterio 4: firma de los avisos", () => {
  const secret = "secreto-de-prueba";
  const sign = (manifest: string) => createHmac("sha256", secret).update(manifest).digest("hex");
  const ts = "1704908010";
  const dataId = "ORD01ABCDEF";
  const header = `ts=${ts},v1=${sign(`id:${dataId.toLowerCase()};request-id:abc-1;ts:${ts};`)}`;
  const valid = { xSignature: header, xRequestId: "abc-1", dataId };

  it("acepta el id firmado en minúsculas o tal como llegó", () => {
    expect(verifyMercadoPagoSignature(valid, secret)).toBe(true);
    const asReceived = `ts=${ts},v1=${sign(`id:${dataId};request-id:abc-1;ts:${ts};`)}`;
    expect(verifyMercadoPagoSignature({ ...valid, xSignature: asReceived }, secret)).toBe(true);
  });

  it("acepta espacios y otro orden en la cabecera", () => {
    const [tsPart, v1Part] = header.split(",");
    expect(
      verifyMercadoPagoSignature({ ...valid, xSignature: ` ${v1Part} , ${tsPart} ` }, secret),
    ).toBe(true);
  });

  it("rechaza otra orden, otro pedido, otra clave o una firma alterada", () => {
    const cases = [
      { ...valid, dataId: "ORD01ZZZZZZ" },
      { ...valid, xRequestId: "otro" },
      { ...valid, xSignature: header.replace(/.$/, (c) => (c === "0" ? "1" : "0")) },
    ];
    for (const signature of cases)
      expect(verifyMercadoPagoSignature(signature, secret)).toBe(false);
    expect(verifyMercadoPagoSignature(valid, "otra")).toBe(false);
  });

  it("rechaza cabeceras faltantes o mal formadas", () => {
    for (const xSignature of [null, "", "v1=abc", `ts=${ts}`, "ts=abc,v1=def", "basura"]) {
      expect(verifyMercadoPagoSignature({ ...valid, xSignature }, secret)).toBe(false);
    }
  });

  it("si falta el x-request-id, la parte se omite del manifiesto", () => {
    const withoutRequest = `ts=${ts},v1=${sign(`id:${dataId.toLowerCase()};ts:${ts};`)}`;
    expect(
      verifyMercadoPagoSignature({ xSignature: withoutRequest, xRequestId: null, dataId }, secret),
    ).toBe(true);
  });
});

describe("clave de un aviso", () => {
  const body = { action: "order.processed", date_created: "2026-11-29T15:00:00Z" };
  const date = body.date_created;

  it("junta el id del aviso (o la orden), el x-request-id, la acción y la fecha", () => {
    expect(eventKeyFor({ ...body, id: 99 }, "req-1", "ORD1")).toBe(
      `mp:99|req-1|order.processed|${date}`,
    );
    expect(eventKeyFor(body, "req-1", "ORD1")).toBe(`order:ORD1|req-1|order.processed|${date}`);
    expect(eventKeyFor({}, null, "ORD1")).toBe("order:ORD1|-|sin-accion|-");
  });

  it("dos cambios distintos de la misma orden no comparten clave", () => {
    const first = eventKeyFor({ ...body, id: "ORD1" }, "req-1", "ORD1");
    expect(eventKeyFor({ ...body, id: "ORD1" }, "req-2", "ORD1")).not.toBe(first);
    expect(
      eventKeyFor({ ...body, id: "ORD1", date_created: "2026-11-30T10:00:00Z" }, "req-1", "ORD1"),
    ).not.toBe(first);
  });
});
