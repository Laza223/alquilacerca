/**
 * Precios (ver docs/designs/pagos.md, "Calcular el precio").
 *
 * El precio de un plan sale de `plan_prices` para la localidad o, si no hay, del precio por
 * defecto (`locality_id` nulo). Un plan sin precio no se ofrece; una localidad sin ningún precio
 * no permite publicar. Los precios no viven en el código: los carga el comando de datos iniciales
 * (y en M6, admin).
 */
import { and, asc, eq, isNull, or } from "drizzle-orm";
import type { Executor } from "@/db/client";
import { featuredPacks, planPrices, plans } from "@/db/schema";

export type PlanOffer = {
  planId: string;
  code: string;
  durationDays: number;
  includedFeaturedDays: number | null;
  isMostPopular: boolean;
  listPrice: number;
  founderPrice: number;
};

/** Planes activos con su precio para la localidad, en el orden de la tabla. */
export async function loadPlanOffers(db: Executor, localityId: string): Promise<PlanOffer[]> {
  const rows = await db
    .select({
      planId: plans.id,
      code: plans.code,
      durationDays: plans.durationDays,
      includedFeaturedDays: plans.includedFeaturedDays,
      isMostPopular: plans.isMostPopular,
      position: plans.position,
      localityId: planPrices.localityId,
      listPrice: planPrices.listPrice,
      founderPrice: planPrices.founderPrice,
    })
    .from(plans)
    .innerJoin(
      planPrices,
      and(
        eq(planPrices.planId, plans.id),
        or(eq(planPrices.localityId, localityId), isNull(planPrices.localityId)),
      ),
    )
    .where(eq(plans.isActive, true))
    .orderBy(asc(plans.position));

  const byPlan = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const current = byPlan.get(row.planId);
    // El precio de la localidad gana sobre el precio por defecto.
    if (!current || (current.localityId === null && row.localityId !== null)) {
      byPlan.set(row.planId, row);
    }
  }
  return [...byPlan.values()]
    .sort((a, b) => a.position - b.position)
    .map((row) => ({
      planId: row.planId,
      code: row.code,
      durationDays: row.durationDays,
      includedFeaturedDays: row.includedFeaturedDays,
      isMostPopular: row.isMostPopular,
      listPrice: row.listPrice,
      founderPrice: row.founderPrice,
    }));
}

/** Lo que se cobra por un plan: precio fundador solo si corresponde. */
export function chargeFor(offer: PlanOffer, founder: boolean): number {
  return founder ? offer.founderPrice : offer.listPrice;
}

/** Precio por mes redondeado al peso, para la tarjeta del plan. */
export function monthlyPrice(amount: number, durationDays: number): number {
  return Math.round((amount * 30) / durationDays);
}

/**
 * Ahorro frente a pagar el plan más corto mes a mes, en pesos enteros. Cero si no hay ahorro.
 */
export function savingsVersus(offer: PlanOffer, base: PlanOffer, founder: boolean): number {
  if (offer.planId === base.planId) return 0;
  const months = offer.durationDays / base.durationDays;
  const baseline = Math.round(chargeFor(base, founder) * months);
  return Math.max(0, baseline - chargeFor(offer, founder));
}

/** El menor precio de lista entre los planes: lo que muestra "desde $X". */
export function lowestListPrice(offers: readonly PlanOffer[]): number | null {
  if (!offers.length) return null;
  return Math.min(...offers.map((offer) => offer.listPrice));
}

export type FeaturedPackOffer = { packId: string; days: number; price: number };

/** Paquetes de destacado a la venta (con precio y activos). */
export async function loadFeaturedPacks(db: Executor): Promise<FeaturedPackOffer[]> {
  const rows = await db
    .select({ packId: featuredPacks.id, days: featuredPacks.days, price: featuredPacks.price })
    .from(featuredPacks)
    .where(eq(featuredPacks.isActive, true))
    .orderBy(asc(featuredPacks.days));
  return rows.flatMap((row) => (row.price === null ? [] : [{ ...row, price: row.price }]));
}
