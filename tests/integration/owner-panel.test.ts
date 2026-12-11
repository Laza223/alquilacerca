/**
 * Panel del dueño (M5): lectura de sus avisos y acciones de estado.
 * Criterios 1, 2, 3, 4 y 12.
 */
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  founderReservations,
  leads,
  listingDailyStats,
  listingPhotos,
  listings,
  orders,
} from "@/db/schema";
import { dayKey } from "@/lib/dates";
import {
  deleteListing,
  markListingRented,
  pauseListing,
  republishListing,
  resumeListing,
  type OwnerActionDeps,
} from "@/modules/listings/actions";
import { getOwnerListing, listOwnerListings } from "@/modules/listings/owner";
import { parseCatalogFilters } from "@/modules/listings/filters";
import { getPublicListingPage, searchPublicListings } from "@/modules/listings/public";
import { createLocalStorage } from "@/modules/media/storage-local";
import { testDb } from "./helpers";
import { resetInteractionData } from "./interaction-fixtures";
import { planId } from "./payments/fixtures";
import {
  activeLocality,
  activeValues,
  addReadyPhoto,
  cleanupPublishData,
  createUser,
  insertListing,
  type TestLocality,
  type TestOwner,
} from "./publish-fixtures";

const db = testDb();
const DAY = 24 * 60 * 60 * 1000;
const invalidated: number[] = [];
let root: string;
let deps: OwnerActionDeps;
let lujan: TestLocality;
let owner: TestOwner;
let stranger: TestOwner;

afterAll(async () => {
  await cleanupPublishData(db);
  if (root) await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  await resetInteractionData(db);
  invalidated.length = 0;
  if (root) await rm(root, { recursive: true, force: true });
  root = await mkdtemp(path.join(os.tmpdir(), "alquilacerca-panel-"));
  deps = {
    db,
    invalidate: (code) => invalidated.push(code),
    storage: createLocalStorage({ root, secret: "secreto-de-prueba", uploadPath: "/x" }),
  };
  lujan = await activeLocality(db);
  owner = await createUser(db);
  stranger = await createUser(db);
});

async function published(overrides: Partial<typeof listings.$inferInsert> = {}) {
  const row = await insertListing(db, lujan, { ...activeValues(owner.id), ...overrides });
  await addReadyPhoto(db, row.id);
  return row;
}

async function statusOf(id: string) {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  return row;
}

const input = (listingId: string, userId = owner.id) => ({ userId, listingId });

describe("lectura del panel", () => {
  it("un dueño solo ve sus avisos; el de otra persona da 'no encontrado' (criterio 1)", async () => {
    const mine = await published();
    const theirs = await insertListing(db, lujan, activeValues(stranger.id));

    const list = await listOwnerListings(db, owner.id);
    expect(list.map((item) => item.id)).toEqual([mine.id]);
    expect(await getOwnerListing(db, owner.id, theirs.id)).toBeNull();
    expect(await getOwnerListing(db, owner.id, "no-es-un-id")).toBeNull();

    const detail = await getOwnerListing(db, owner.id, mine.id);
    expect(detail?.state.label).toBe("Publicado");
    expect(detail?.path).toMatch(new RegExp(`-${mine.code}$`));
    expect(detail?.cover).not.toBeNull();
  });

  it("no lista los eliminados ni los borradores sin actividad que ya no se retoman", async () => {
    await published({ deletedAt: new Date() });
    await insertListing(db, lujan, {
      ownerId: owner.id,
      status: "draft",
      updatedAt: new Date(Date.now() - 60 * DAY),
    });
    const fresh = await insertListing(db, lujan, { ownerId: owner.id, status: "draft" });
    const list = await listOwnerListings(db, owner.id);
    expect(list.map((item) => item.id)).toEqual([fresh.id]);
    expect(list[0]?.state.label).toBe("Borrador");
  });

  it("los contactos son personas distintas en `leads` y las visitas suman por día (criterio 12)", async () => {
    const listing = await published();
    const a = await createUser(db, { profile: null });
    const b = await createUser(db, { profile: null });
    await db.insert(leads).values([
      { listingId: listing.id, userId: a.id, contactCount: 3 },
      { listingId: listing.id, userId: b.id, contactCount: 1 },
    ]);
    const now = new Date();
    await db.insert(listingDailyStats).values([
      { listingId: listing.id, date: dayKey(now), views: 5 },
      { listingId: listing.id, date: dayKey(new Date(now.getTime() - 2 * DAY)), views: 7 },
      { listingId: listing.id, date: dayKey(new Date(now.getTime() - 40 * DAY)), views: 100 },
    ]);

    const detail = await getOwnerListing(db, owner.id, listing.id, now);
    expect(detail?.contacts).toBe(2);
    expect(detail?.views).toBe(112);
    expect(detail?.dailyViews.at(-1)).toEqual({ date: dayKey(now), views: 5 });
    expect(detail?.dailyViews.reduce((sum, day) => sum + day.views, 0)).toBe(12);
  });
});

describe("pausar y reanudar", () => {
  it("pausar no cambia el vencimiento y saca el aviso del catálogo (criterio 4)", async () => {
    const listing = await published();
    const before = (await statusOf(listing.id))!.expiresAt;

    expect(await pauseListing(deps, input(listing.id))).toEqual({ ok: true });
    const after = (await statusOf(listing.id))!;
    expect(after.status).toBe("paused");
    expect(after.expiresAt?.getTime()).toBe(before?.getTime());
    expect(after.pausedAt).not.toBeNull();
    expect(invalidated).toEqual([listing.code]);
    expect((await getPublicListingPage(db, listing.code))?.state).toBe("gone");

    expect(await resumeListing(deps, input(listing.id))).toEqual({ ok: true });
    const resumed = (await statusOf(listing.id))!;
    expect(resumed.status).toBe("active");
    expect(resumed.expiresAt?.getTime()).toBe(before?.getTime());
    expect(resumed.lastCheckinAt).not.toBeNull();
  });

  it("un doble toque no aplica nada dos veces", async () => {
    const listing = await published();
    expect(await pauseListing(deps, input(listing.id))).toEqual({ ok: true });
    expect(await pauseListing(deps, input(listing.id))).toEqual({
      ok: false,
      reason: "not_allowed",
    });
    const entries = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, listing.id), eq(auditLog.action, "listing_paused")));
    expect(entries).toHaveLength(1);
    expect(entries[0]?.actorId).toBe(owner.id);
  });

  it("dos toques a la vez: solo uno aplica (el UPDATE vuelve a exigir el estado de partida)", async () => {
    const listing = await published();
    const results = await Promise.all([
      pauseListing(deps, input(listing.id)),
      pauseListing(deps, input(listing.id)),
      pauseListing(deps, input(listing.id)),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const entries = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, listing.id), eq(auditLog.action, "listing_paused")));
    expect(entries).toHaveLength(1);
  });

  it("no se reanuda un aviso con la vigencia vencida", async () => {
    const listing = await published({ status: "paused", expiresAt: new Date(Date.now() - DAY) });
    expect(await resumeListing(deps, input(listing.id))).toEqual({
      ok: false,
      reason: "expired",
    });
    expect((await statusOf(listing.id))!.status).toBe("paused");
  });

  it("otra persona no puede pausar el aviso", async () => {
    const listing = await published();
    expect(await pauseListing(deps, input(listing.id, stranger.id))).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect((await statusOf(listing.id))!.status).toBe("active");
  });
});

describe("'Ya lo alquilé' y volver a publicar", () => {
  it("saca el aviso del catálogo y la ficha muestra 'Alquilado' (criterio 2)", async () => {
    const listing = await published();
    expect(await markListingRented(deps, input(listing.id))).toEqual({ ok: true });

    const row = (await statusOf(listing.id))!;
    expect(row.status).toBe("rented");
    expect(row.rentedAt).not.toBeNull();
    expect(invalidated).toContain(listing.code);
    const search = await searchPublicListings(db, {
      ...parseCatalogFilters({}),
      localitySlug: "lujan",
    });
    expect(search.listings.map((card) => card.code)).not.toContain(listing.code);
    expect((await getPublicListingPage(db, listing.code))?.state).toBe("rented");

    const [audit] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, listing.id), eq(auditLog.action, "listing_rented")));
    expect(audit?.data).toMatchObject({ from: "active", to: "rented", source: "panel" });
  });

  it("un aviso alquilado se vuelve a publicar mientras dure la vigencia (criterio 3)", async () => {
    const listing = await published({ status: "rented", rentedAt: new Date() });
    expect(await republishListing(deps, input(listing.id))).toEqual({ ok: true });
    expect((await statusOf(listing.id))!.status).toBe("active");
    expect((await getPublicListingPage(db, listing.code))?.state).toBe("visible");

    const old = await published({
      status: "rented",
      rentedAt: new Date(),
      expiresAt: new Date(Date.now() - DAY),
    });
    expect(await republishListing(deps, input(old.id))).toEqual({ ok: false, reason: "expired" });
    expect((await statusOf(old.id))!.status).toBe("rented");
  });

  it("volver a publicar por encima del límite se permite y queda anotado para admin", async () => {
    for (let i = 0; i < 3; i++) await published();
    const listing = await published({ status: "rented", rentedAt: new Date() });
    expect(await republishListing(deps, input(listing.id))).toEqual({ ok: true });
    const [audit] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, listing.id), eq(auditLog.action, "listing_republished")));
    expect(audit?.data).toMatchObject({ overActiveLimit: true });
  });

  it("no se marca alquilado un aviso que no está publicado ni pausado", async () => {
    const listing = await published({ status: "expired" });
    expect(await markListingRented(deps, input(listing.id))).toEqual({
      ok: false,
      reason: "not_allowed",
    });
  });
});

describe("eliminar", () => {
  it("un borrador se borra del todo, con sus fotos", async () => {
    const draft = await insertListing(db, lujan, { ownerId: owner.id, status: "draft" });
    await addReadyPhoto(db, draft.id);
    expect(await deleteListing(deps, input(draft.id))).toEqual({ ok: true });
    expect(await statusOf(draft.id)).toBeUndefined();
    expect(
      await db.select().from(listingPhotos).where(eq(listingPhotos.listingId, draft.id)),
    ).toHaveLength(0);
  });

  it("un aviso publicado queda dado de baja: deja de verse y conserva sus cobros", async () => {
    const listing = await published();
    expect(await deleteListing(deps, input(listing.id))).toEqual({ ok: true });
    const row = (await statusOf(listing.id))!;
    expect(row.deletedAt).not.toBeNull();
    expect((await getPublicListingPage(db, listing.code))?.state).toBe("gone");
    expect(await getOwnerListing(db, owner.id, listing.id)).toBeNull();
    expect(await deleteListing(deps, input(listing.id))).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("libera la reserva de cupo y cancela la orden pendiente de un aviso sin pagar", async () => {
    const listing = await insertListing(db, lujan, {
      ownerId: owner.id,
      status: "pending_payment",
    });
    const future = new Date(Date.now() + DAY);
    await db.insert(orders).values({
      userId: owner.id,
      listingId: listing.id,
      kind: "renewal",
      planId: await planId(db, "m1"),
      localityId: lujan.id,
      listPrice: 1000,
      amount: 1000,
      days: 30,
      status: "pending",
      checkoutExpiresAt: future,
    });
    await db.insert(founderReservations).values({
      localityId: lujan.id,
      listingId: listing.id,
      userId: owner.id,
      kind: "review_hold",
      expiresAt: future,
    });

    expect(await deleteListing(deps, input(listing.id))).toEqual({ ok: true });
    const [reservation] = await db
      .select()
      .from(founderReservations)
      .where(eq(founderReservations.listingId, listing.id));
    expect(reservation!.expiresAt.getTime()).toBeLessThanOrEqual(Date.now());
    const [cancelled] = await db.select().from(orders).where(eq(orders.listingId, listing.id));
    expect(cancelled?.status).toBe("cancelled");
  });
});
