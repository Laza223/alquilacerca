/**
 * Reglas puras de pagos: estados de una orden, fechas al renovar y destacar (prueba 9), precios.
 */
import { describe, expect, it } from "vitest";
import {
  assertOrderTransition,
  canTransitionOrder,
  extendedFeatured,
  featuredFromPlan,
  InvalidOrderTransitionError,
  renewedExpiry,
} from "@/modules/payments/order-state";
import { launchDiscountPercent, launchLabel } from "@/modules/payments/price-math";
import {
  chargeFor,
  lowestListPrice,
  monthlyPrice,
  savingsVersus,
  type PlanOffer,
} from "@/modules/payments/pricing";
import { generateWithdrawalCode } from "@/modules/payments/withdrawals";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-11-29T12:00:00.000Z");
const at = (days: number) => new Date(now.getTime() + days * DAY);

describe("estados de una orden", () => {
  it("permite lo de la tabla y nada más", () => {
    expect(canTransitionOrder("pending", "paid")).toBe(true);
    expect(canTransitionOrder("expired", "paid")).toBe(true);
    expect(canTransitionOrder("cancelled", "paid")).toBe(true);
    expect(canTransitionOrder("paid", "refunded")).toBe(true);
    expect(canTransitionOrder("refunded", "refunded")).toBe(true);
    expect(canTransitionOrder("paid", "pending")).toBe(false);
    expect(canTransitionOrder("refunded", "paid")).toBe(false);
    expect(canTransitionOrder("pending", "refunded")).toBe(false);
    expect(() => assertOrderTransition("paid", "cancelled")).toThrow(InvalidOrderTransitionError);
  });
});

describe("prueba 9: fechas al renovar", () => {
  it("vigente: suma días al vencimiento", () => {
    expect(renewedExpiry(at(10), 30, now)).toEqual(at(40));
  });
  it("vencido o sin fecha: cuenta desde ahora", () => {
    expect(renewedExpiry(at(-5), 30, now)).toEqual(at(30));
    expect(renewedExpiry(null, 30, now)).toEqual(at(30));
  });
});

describe("destacado", () => {
  it("comprado: el mayor entre ahora y el actual, más los días", () => {
    expect(extendedFeatured(at(2), 5, now)).toEqual(at(7));
    expect(extendedFeatured(at(-2), 5, now)).toEqual(at(5));
  });
  it("incluido en el plan: toda la vigencia, nada o una cantidad de días", () => {
    expect(featuredFromPlan(null, null, at(60), now)).toEqual(at(60));
    expect(featuredFromPlan(null, at(90), at(60), now)).toEqual(at(90));
    expect(featuredFromPlan(0, at(3), at(60), now)).toEqual(at(3));
    expect(featuredFromPlan(0, null, at(60), now)).toBeNull();
    expect(featuredFromPlan(7, null, at(60), now)).toEqual(at(7));
  });
});

describe("precios", () => {
  const offer = (code: string, days: number, list: number, founder: number): PlanOffer => ({
    planId: code,
    code,
    durationDays: days,
    includedFeaturedDays: 0,
    isMostPopular: code === "m2",
    listPrice: list,
    founderPrice: founder,
  });
  const m1 = offer("m1", 30, 11_111, 1_111);
  const m2 = offer("m2", 60, 20_000, 2_000);

  it("cobra precio fundador solo si corresponde", () => {
    expect(chargeFor(m1, false)).toBe(11_111);
    expect(chargeFor(m1, true)).toBe(1_111);
  });
  it("precio por mes y ahorro frente al plan más corto, en pesos enteros", () => {
    expect(monthlyPrice(20_000, 60)).toBe(10_000);
    expect(savingsVersus(m2, m1, false)).toBe(2_222);
    expect(savingsVersus(m1, m1, false)).toBe(0);
    expect(savingsVersus(offer("x", 60, 30_000, 3_000), m1, false)).toBe(0);
  });
  it("el descuento de estreno anunciado es el menor entre los planes, redondeado hacia abajo", () => {
    expect(launchDiscountPercent([m1, m2])).toBe(90);
    expect(
      launchDiscountPercent([offer("a", 30, 10_000, 1_000), offer("b", 60, 30_000, 1_000)]),
    ).toBe(90);
    expect(launchDiscountPercent([offer("c", 30, 3_000, 1_001)])).toBe(66);
    expect(launchDiscountPercent([])).toBe(0);
  });
  it("sin rebaja, el nombre de la promo no promete un porcentaje", () => {
    expect(launchLabel(90)).toBe("90% OFF de estreno");
    expect(launchLabel(launchDiscountPercent([offer("d", 30, 500, 500)]))).toBe(
      "Precio de estreno",
    );
  });
  it("«desde $X» es el menor precio de lista", () => {
    expect(lowestListPrice([m2, m1])).toBe(11_111);
    expect(lowestListPrice([])).toBeNull();
  });
});

describe("código de arrepentimiento", () => {
  it("es corto y sin letras que se confunden", () => {
    for (let i = 0; i < 50; i += 1) {
      expect(generateWithdrawalCode()).toMatch(/^ARR-[2-9A-HJKMNP-Z]{6}$/);
    }
  });
});
