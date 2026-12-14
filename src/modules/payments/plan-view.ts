/**
 * Lo que muestran P-30 (plan y pago) y P-20 (inicio de publicación). Solo lee: no reserva nada.
 */
import { and, eq, min } from "drizzle-orm";
import type { Database } from "@/db/client";
import { localities, planPrices, plans } from "@/db/schema";
import { founderEligibility, getFounderCounter } from "./founder-quota";
import { GIFT_PLAN_CODE } from "./price-math";
import { loadPlanOffers, type PlanOffer } from "./pricing";

export type PlanPageData =
  | { kind: "no_prices"; localityName: string }
  | {
      kind: "ready";
      localityName: string;
      offers: PlanOffer[];
      /** El plan de regalo, si este dueño puede publicar gratis. */
      gift: { offer: PlanOffer; available: number } | null;
    };

export async function loadPlanPage(
  db: Database,
  input: { localityId: string; userId: string },
): Promise<PlanPageData> {
  const [locality] = await db
    .select({ name: localities.name })
    .from(localities)
    .where(eq(localities.id, input.localityId));
  const localityName = locality?.name ?? "";
  const offers = await loadPlanOffers(db, input.localityId);
  if (!offers.length) return { kind: "no_prices", localityName };

  const offer = offers.find((candidate) => candidate.code === GIFT_PLAN_CODE);
  const eligibility = offer ? await founderEligibility(db, input) : null;
  const gift =
    offer && eligibility?.eligible ? { offer, available: eligibility.counter.available } : null;
  return { kind: "ready", localityName, offers, gift };
}

/**
 * "Desde $X" de P-20: el menor precio de lista cargado (de cualquier localidad o por defecto), o
 * `null` si todavía no hay precios.
 */
export async function lowestPublishedPrice(db: Database): Promise<number | null> {
  const [row] = await db
    .select({ value: min(planPrices.listPrice) })
    .from(planPrices)
    .innerJoin(plans, and(eq(plans.id, planPrices.planId), eq(plans.isActive, true)));
  return row?.value ?? null;
}

/** Publicaciones gratis que quedan en una localidad, para P-20. `null` si no hay regalo. */
export async function founderSpotsLeft(
  db: Database,
  localityId: string,
): Promise<{ available: number; localityName: string } | null> {
  const offers = await loadPlanOffers(db, localityId);
  if (!offers.some((offer) => offer.code === GIFT_PLAN_CODE)) return null;
  const [counter, [locality]] = await Promise.all([
    getFounderCounter(db, localityId),
    db.select({ name: localities.name }).from(localities).where(eq(localities.id, localityId)),
  ]);
  return { available: counter.available, localityName: locality?.name ?? "" };
}
