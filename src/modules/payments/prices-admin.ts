/**
 * Planes y precios desde admin (docs/plan/m6-admin.md, tarea 9; docs/designs/pagos.md, "Calcular
 * el precio"). Cambiar un precio afecta a las órdenes nuevas: el monto de una orden vive en la
 * orden, así que las ya creadas no se tocan.
 *
 * Cada cambio corre en una transacción que vuelve a comprobar que quien lo hace es admin y deja
 * su entrada en `audit_log` con el antes y el después.
 */
import { and, asc, eq, isNull } from "drizzle-orm";
import type { Database, Executor } from "@/db/client";
import { featuredPacks, localities, planPrices, plans } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";

export type PricesDeps = { db: Database; adminEmails: readonly string[] };

export type PriceFailureReason = "not_found" | "invalid" | "default_required" | "days_taken";
export type PriceFailure = { ok: false; reason: PriceFailureReason; message: string };
export type PriceResult = { ok: true } | PriceFailure;

const MESSAGES: Record<PriceFailureReason, string> = {
  not_found: "No encontramos eso. Recargá la pantalla.",
  invalid: "Revisá los datos.",
  default_required:
    "El precio por defecto no se borra: sin él, las localidades sin precio propio no podrían publicar.",
  days_taken: "Ya hay un paquete con esa cantidad de días.",
};

function failure(reason: PriceFailureReason, message = MESSAGES[reason]): PriceFailure {
  return { ok: false, reason, message };
}

export type PriceCell = { listPrice: number; founderPrice: number };

export type PricingTable = {
  plans: {
    id: string;
    code: string;
    durationDays: number;
    /** Nulo: toda la vigencia. 0: sin destacado. */
    includedFeaturedDays: number | null;
    isActive: boolean;
    position: number;
    /** Nulo: sin precio por defecto. */
    defaultPrice: PriceCell | null;
    localityPrices: { localityId: string; localityName: string; price: PriceCell }[];
  }[];
  localities: { id: string; name: string; status: string }[];
  packs: { id: string; days: number; price: number | null; isActive: boolean }[];
};

export async function getPricingTable(db: Executor): Promise<PricingTable> {
  const [planRows, priceRows, localityRows, packRows] = await Promise.all([
    db.select().from(plans).orderBy(asc(plans.position)),
    db.select().from(planPrices),
    db
      .select({ id: localities.id, name: localities.name, status: localities.status })
      .from(localities)
      .orderBy(asc(localities.name)),
    db.select().from(featuredPacks).orderBy(asc(featuredPacks.days)),
  ]);
  const localityName = new Map(localityRows.map((row) => [row.id, row.name]));
  return {
    plans: planRows.map((plan) => {
      const own = priceRows.filter((price) => price.planId === plan.id);
      const fallback = own.find((price) => price.localityId === null);
      return {
        id: plan.id,
        code: plan.code,
        durationDays: plan.durationDays,
        includedFeaturedDays: plan.includedFeaturedDays,
        isActive: plan.isActive,
        position: plan.position,
        defaultPrice: fallback
          ? { listPrice: fallback.listPrice, founderPrice: fallback.founderPrice }
          : null,
        localityPrices: own
          .flatMap((price) =>
            price.localityId
              ? [
                  {
                    localityId: price.localityId,
                    localityName: localityName.get(price.localityId) ?? "—",
                    price: { listPrice: price.listPrice, founderPrice: price.founderPrice },
                  },
                ]
              : [],
          )
          .sort((a, b) => a.localityName.localeCompare(b.localityName, "es")),
      };
    }),
    localities: localityRows,
    packs: packRows.map((pack) => ({
      id: pack.id,
      days: pack.days,
      price: pack.price,
      isActive: pack.isActive,
    })),
  };
}

function isPositiveInt(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function priceWhere(planId: string, localityId: string | null) {
  return and(
    eq(planPrices.planId, planId),
    localityId === null ? isNull(planPrices.localityId) : eq(planPrices.localityId, localityId),
  );
}

async function currentPrice(
  tx: Executor,
  planId: string,
  localityId: string | null,
): Promise<PriceCell | null> {
  const [row] = await tx
    .select({ listPrice: planPrices.listPrice, founderPrice: planPrices.founderPrice })
    .from(planPrices)
    .where(priceWhere(planId, localityId));
  return row ?? null;
}

export type SetPlanPriceInput = {
  planId: string;
  /** Nulo: el precio por defecto. */
  localityId: string | null;
  listPrice: number;
  founderPrice: number;
};

/** Pone (o reemplaza) el precio de un plan, por defecto o para una localidad. */
export async function setPlanPrice(
  deps: PricesDeps,
  actor: AdminActor,
  input: SetPlanPriceInput,
): Promise<PriceResult> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    if (
      !isPositiveInt(input.listPrice) ||
      !isPositiveInt(input.founderPrice) ||
      input.founderPrice > input.listPrice
    ) {
      return failure(
        "invalid",
        "Los precios son enteros mayores a cero y el fundador no supera al de lista.",
      );
    }
    const [plan] = await tx
      .select({ code: plans.code })
      .from(plans)
      .where(eq(plans.id, input.planId));
    if (!plan) return failure("not_found");
    if (input.localityId) {
      const [locality] = await tx
        .select({ id: localities.id })
        .from(localities)
        .where(eq(localities.id, input.localityId));
      if (!locality) return failure("not_found");
    }
    const before = await currentPrice(tx, input.planId, input.localityId);
    const now = new Date();
    await tx
      .insert(planPrices)
      .values({
        planId: input.planId,
        localityId: input.localityId,
        listPrice: input.listPrice,
        founderPrice: input.founderPrice,
      })
      .onConflictDoUpdate({
        target: [planPrices.planId, planPrices.localityId],
        set: { listPrice: input.listPrice, founderPrice: input.founderPrice, updatedAt: now },
      });
    await recordAudit(tx, {
      actorId: actor.id,
      action: "plan_price_set",
      entityType: "plan",
      entityId: input.planId,
      data: {
        plan: plan.code,
        localityId: input.localityId,
        before,
        after: { listPrice: input.listPrice, founderPrice: input.founderPrice },
      },
    });
    return { ok: true } as const;
  });
}

/** Borra el precio propio de una localidad: vuelve a regir el por defecto. */
export async function removePlanPrice(
  deps: PricesDeps,
  actor: AdminActor,
  input: { planId: string; localityId: string | null },
): Promise<PriceResult> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    if (input.localityId === null) return failure("default_required");
    const before = await currentPrice(tx, input.planId, input.localityId);
    if (!before) return failure("not_found");
    await tx.delete(planPrices).where(priceWhere(input.planId, input.localityId));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "plan_price_removed",
      entityType: "plan",
      entityId: input.planId,
      data: { localityId: input.localityId, before, after: null },
    });
    return { ok: true } as const;
  });
}

/** Días de Destacado que incluye un plan. Nulo: toda la vigencia. 0: ninguno. */
export async function setPlanFeaturedDays(
  deps: PricesDeps,
  actor: AdminActor,
  input: { planId: string; includedFeaturedDays: number | null },
): Promise<PriceResult> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const days = input.includedFeaturedDays;
    if (days !== null && (!Number.isSafeInteger(days) || days < 0)) return failure("invalid");
    const [plan] = await tx
      .select({
        code: plans.code,
        durationDays: plans.durationDays,
        before: plans.includedFeaturedDays,
      })
      .from(plans)
      .where(eq(plans.id, input.planId))
      .for("update");
    if (!plan) return failure("not_found");
    if (days !== null && days > plan.durationDays) {
      return failure("invalid", "No puede superar los días de vigencia del plan.");
    }
    await tx
      .update(plans)
      .set({ includedFeaturedDays: days, updatedAt: new Date() })
      .where(eq(plans.id, input.planId));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "plan_featured_days_set",
      entityType: "plan",
      entityId: input.planId,
      data: { plan: plan.code, before: plan.before, after: days },
    });
    return { ok: true } as const;
  });
}

export type SetFeaturedPackInput = {
  packId: string;
  days: number;
  /** Nulo: el paquete no se vende. */
  price: number | null;
  isActive: boolean;
};

/** Días, precio y si está a la venta de un paquete de Destacado. */
export async function setFeaturedPack(
  deps: PricesDeps,
  actor: AdminActor,
  input: SetFeaturedPackInput,
): Promise<PriceResult> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    if (!isPositiveInt(input.days) || (input.price !== null && !isPositiveInt(input.price))) {
      return failure("invalid", "Los días y el precio son enteros mayores a cero.");
    }
    const [before] = await tx
      .select()
      .from(featuredPacks)
      .where(eq(featuredPacks.id, input.packId))
      .for("update");
    if (!before) return failure("not_found");
    const [clash] = await tx
      .select({ id: featuredPacks.id })
      .from(featuredPacks)
      .where(eq(featuredPacks.days, input.days));
    if (clash && clash.id !== input.packId) return failure("days_taken");
    await tx
      .update(featuredPacks)
      .set({
        days: input.days,
        price: input.price,
        isActive: input.isActive,
        updatedAt: new Date(),
      })
      .where(eq(featuredPacks.id, input.packId));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "featured_pack_set",
      entityType: "featured_pack",
      entityId: input.packId,
      data: {
        before: { days: before.days, price: before.price, isActive: before.isActive },
        after: { days: input.days, price: input.price, isActive: input.isActive },
      },
    });
    return { ok: true } as const;
  });
}
