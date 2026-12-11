/**
 * Lo que muestran P-30 (plan y pago) y P-20 (inicio de publicación). Solo lee: no reserva nada.
 */
import { and, eq, min } from "drizzle-orm";
import type { Database } from "@/db/client";
import { localities, planPrices, plans } from "@/db/schema";
import { founderEligibility, getFounderCounter } from "./founder-quota";
import { launchDiscountPercent } from "./price-math";
import { loadPlanOffers, type PlanOffer } from "./pricing";

export type FounderView =
  /** Paga precio fundador. `available` es lo que muestra "quedan N cupos fundador". */
  | { state: "eligible"; available: number }
  /** Los últimos cupos están reservados por otras personas: puede pagar lista o esperar. */
  | { state: "reserved_by_others" }
  /** Sin cupos (ya pagados), o la persona ya usó uno en la localidad: precio de lista, sin aviso. */
  | { state: "none" };

export type PlanPageData =
  | { kind: "no_prices"; localityName: string }
  | { kind: "ready"; localityName: string; offers: PlanOffer[]; founder: FounderView };

export async function loadPlanPage(
  db: Database,
  input: { listingId: string; localityId: string; userId: string },
  now: Date = new Date(),
): Promise<PlanPageData> {
  const [locality] = await db
    .select({ name: localities.name })
    .from(localities)
    .where(eq(localities.id, input.localityId));
  const localityName = locality?.name ?? "";
  const offers = await loadPlanOffers(db, input.localityId);
  if (!offers.length) return { kind: "no_prices", localityName };

  const eligibility = await founderEligibility(db, input, now);
  let founder: FounderView;
  if (eligibility.eligible) {
    // Si el aviso ya tiene su reserva, su cupo no cuenta como "quedan": se muestra al menos 1.
    const available = Math.max(eligibility.counter.available, eligibility.reservation ? 1 : 0);
    founder = { state: "eligible", available };
  } else if (eligibility.reason === "reserved_by_others") {
    founder = { state: "reserved_by_others" };
  } else {
    founder = { state: "none" };
  }
  return { kind: "ready", localityName, offers, founder };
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

/** Cupos fundador que quedan en una localidad, para P-20. `null` si no hay precios cargados. */
export async function founderSpotsLeft(
  db: Database,
  localityId: string,
  now: Date = new Date(),
): Promise<{ available: number; localityName: string; discountPercent: number } | null> {
  const offers = await loadPlanOffers(db, localityId);
  if (!offers.length) return null;
  const [counter, [locality]] = await Promise.all([
    getFounderCounter(db, localityId, now),
    db.select({ name: localities.name }).from(localities).where(eq(localities.id, localityId)),
  ]);
  return {
    available: counter.available,
    localityName: locality?.name ?? "",
    discountPercent: launchDiscountPercent(offers),
  };
}
