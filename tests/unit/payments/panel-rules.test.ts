/** Reglas puras del panel del dueño sobre cobros (M5): qué paquete de destacado entra y P-31. */
import { describe, expect, it } from "vitest";
import { featuredFits, refundedFeatured, refundedRenewal } from "@/modules/payments/order-state";
import { pendingOutcomeFor, retryPathFor } from "@/modules/payments/result-view";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-08T12:00:00.000Z");
const at = (days: number) => new Date(now.getTime() + days * DAY);

describe("paquetes de destacado que entran en la vigencia (criterio 8)", () => {
  it("con 7 días de vigencia entra el de 5 y no los de 10 ni 15", () => {
    expect(featuredFits(null, at(7), 5, now)).toBe(true);
    expect(featuredFits(null, at(7), 10, now)).toBe(false);
    expect(featuredFits(null, at(7), 15, now)).toBe(false);
  });

  it("cuenta desde el destacado que ya está corriendo", () => {
    expect(featuredFits(at(3), at(7), 5, now)).toBe(false);
    expect(featuredFits(at(2), at(7), 5, now)).toBe(true);
    // Un destacado vencido no suma: cuenta desde ahora.
    expect(featuredFits(at(-4), at(7), 5, now)).toBe(true);
  });

  it("un paquete que termina justo cuando vence el aviso entra", () => {
    expect(featuredFits(null, at(5), 5, now)).toBe(true);
  });

  it("un aviso vencido o sin vigencia no admite ninguno", () => {
    expect(featuredFits(null, at(-1), 5, now)).toBe(false);
    expect(featuredFits(null, null, 5, now)).toBe(false);
  });
});

describe("página de resultado según el tipo de orden", () => {
  it("vuelve a intentar en la pantalla de donde salió el pago", () => {
    expect(retryPathFor("publication", "x")).toBe("/publicar/plan");
    expect(retryPathFor("renewal", "abc")).toBe("/mi-cuenta/avisos/abc/renovar");
    expect(retryPathFor("featured", "abc")).toBe("/mi-cuenta/avisos/abc/destacar");
  });

  it("dice qué pasa solo cuando se confirma", () => {
    expect(pendingOutcomeFor("renewal")).toBe("se renueva tu publicación");
    expect(pendingOutcomeFor("featured")).toBe("tu publicación pasa a destacada");
    expect(pendingOutcomeFor("publication")).toBe("tu publicación se publica sola");
  });
});

describe("devolución de una renovación o un destacado (D-118)", () => {
  it("saca solo los días de la renovación y los de destacado que traía", () => {
    expect(
      refundedRenewal(
        { expiresAt: at(70), featuredUntil: at(15) },
        { days: 60, includedFeaturedDays: 15 },
      ),
    ).toEqual({ expiresAt: at(10), featuredUntil: at(0) });
  });

  it('un destacado de "toda la vigencia" no pasa del vencimiento nuevo', () => {
    expect(
      refundedRenewal(
        { expiresAt: at(70), featuredUntil: at(70) },
        { days: 60, includedFeaturedDays: null },
      ),
    ).toEqual({ expiresAt: at(10), featuredUntil: at(10) });
  });

  it("sin destacado en el plan, el destacado comprado aparte queda", () => {
    expect(
      refundedRenewal(
        { expiresAt: at(40), featuredUntil: at(5) },
        { days: 30, includedFeaturedDays: 0 },
      ),
    ).toEqual({ expiresAt: at(10), featuredUntil: at(5) });
  });

  it("un destacado devuelto resta solo sus días", () => {
    expect(refundedFeatured(at(8), 5)).toEqual(at(3));
    expect(refundedFeatured(null, 5)).toBeNull();
  });
});
