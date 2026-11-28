/**
 * La regla de qué aviso se ve (ver docs/designs/datos.md, "Reglas que se calculan al consultar").
 * Es un filtro por fecha: no depende de que ninguna tarea programada haya corrido.
 */
import { and, eq, gt, isNull, sql, type SQL } from "drizzle-orm";
import { listings } from "@/db/schema";

/** Días que la ficha de un aviso alquilado sigue en pie, con el cartel "Alquilado". */
export const RENTED_PAGE_DAYS = 30;

/** Visible en el catálogo: `active`, con vigencia futura y sin baja voluntaria. */
export function visibleListing(): SQL {
  return and(
    eq(listings.status, "active"),
    gt(listings.expiresAt, sql`now()`),
    isNull(listings.deletedAt),
  ) as SQL;
}

/** Alquilado hace menos de `RENTED_PAGE_DAYS`: solo su ficha, con el cartel. */
export function rentedStillShown(): SQL {
  return and(
    eq(listings.status, "rented"),
    gt(listings.rentedAt, sql`now() - make_interval(days => ${RENTED_PAGE_DAYS})`),
    isNull(listings.deletedAt),
  ) as SQL;
}

/** Destacado: `featured_until` futuro. */
export function featuredNow(): SQL {
  return sql`coalesce(${listings.featuredUntil} > now(), false)`;
}

export type ListingPageState = "visible" | "rented" | "gone";

type StateInput = {
  status: string;
  expiresAt: Date | string | null;
  rentedAt: Date | string | null;
  deletedAt: Date | string | null;
};

const time = (value: Date | string | null) =>
  value === null ? null : (value instanceof Date ? value : new Date(value)).getTime();

/** Qué muestra la ficha: el aviso, el aviso con "Alquilado", o "ya no está disponible". */
export function listingPageState(row: StateInput, now: Date = new Date()): ListingPageState {
  if (row.deletedAt !== null) return "gone";
  const nowMs = now.getTime();
  if (row.status === "active") {
    const expires = time(row.expiresAt);
    return expires !== null && expires > nowMs ? "visible" : "gone";
  }
  if (row.status === "rented") {
    const rented = time(row.rentedAt);
    return rented !== null && rented > nowMs - RENTED_PAGE_DAYS * 24 * 60 * 60 * 1000
      ? "rented"
      : "gone";
  }
  return "gone";
}
