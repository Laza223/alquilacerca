/**
 * Edición de un aviso publicado (M5, tarea 5; criterios 5 y 6, y el riesgo "edición usada para
 * reciclar avisos").
 */
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { listingPhotos, listings } from "@/db/schema";
import { deleteListingPhoto, saveListingEdit, type EditDeps } from "@/modules/listings/edit";
import { getPublicListingPage } from "@/modules/listings/public";
import { destinationPoint } from "@/modules/geo/public-point";
import { createLocalStorage } from "@/modules/media/storage-local";
import type { ObjectStorage } from "@/modules/media/storage";
import { testDb } from "./helpers";
import { clearEmails, emailDeps, readEmails, resetInteractionData } from "./interaction-fixtures";
import {
  activeLocality,
  activeValues,
  cleanupPublishData,
  createUser,
  insertListing,
  type TestLocality,
  type TestOwner,
} from "./publish-fixtures";

const db = testDb();
const EMAIL_DIR = ".tmp/test-emails-owner-edit";
const DAY = 24 * 60 * 60 * 1000;
const invalidated: number[] = [];
const deps: EditDeps = {
  ...emailDeps(db, EMAIL_DIR),
  invalidate: (code) => invalidated.push(code),
};
let storage: ObjectStorage;
let root: string;
let lujan: TestLocality;
let moreno: TestLocality;
let owner: TestOwner;

afterAll(async () => {
  await cleanupPublishData(db);
  if (root) await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  await resetInteractionData(db);
  await clearEmails(EMAIL_DIR);
  invalidated.length = 0;
  if (root) await rm(root, { recursive: true, force: true });
  root = await mkdtemp(path.join(os.tmpdir(), "alquilacerca-edicion-"));
  storage = createLocalStorage({ root, secret: "secreto-de-prueba", uploadPath: "/x" });
  lujan = await activeLocality(db);
  moreno = await activeLocality(db, "moreno");
  owner = await createUser(db, { email: "duenia-edicion@alquilacerca.test" });
});

async function photo(listingId: string, position: number, createdAt: Date) {
  const id = randomUUID();
  const storageKey = `photos/${listingId}/${id}`;
  await storage.put(storageKey, Buffer.from("foto"), "image/jpeg");
  await db.insert(listingPhotos).values({
    id,
    listingId,
    storageKey,
    status: "ready",
    position,
    width: 1600,
    height: 1200,
    bytes: 4,
    createdAt,
  });
  return id;
}

/** Un aviso publicado hace 10 días, con dos fotos de entonces. */
async function published(overrides: Partial<typeof listings.$inferInsert> = {}) {
  const publishedAt = new Date(Date.now() - 10 * DAY);
  const row = await insertListing(db, lujan, {
    ...activeValues(owner.id),
    publishedAt,
    ...overrides,
  });
  const photos = [
    await photo(row.id, 0, new Date(publishedAt.getTime() - DAY)),
    await photo(row.id, 1, new Date(publishedAt.getTime() - DAY)),
  ];
  return { ...row, photos };
}

async function current(id: string) {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  if (!row) throw new Error("Falta el aviso");
  return row;
}

const conditions = (priceAmount: number) => ({
  priceAmount,
  priceCurrency: "ARS",
  expensesAmount: null,
  noExpenses: true,
  guarantees: ["payslip"],
  availableFrom: null,
  adjustmentMonths: null,
  adjustmentIndex: null,
  contractMonths: null,
  depositMonths: null,
  advanceMonths: null,
});

function location(locality: TestLocality, point = locality.center) {
  return {
    localityId: locality.id,
    neighborhoodId: null,
    point,
    streetText: null,
    showExactAddress: false,
  };
}

const edit = (
  listingId: string,
  step: "location" | "features" | "conditions" | "title",
  data: unknown,
  confirmReview?: boolean,
) => saveListingEdit(deps, { userId: owner.id, listingId, step, data, confirmReview });

describe("cambios libres", () => {
  it("el precio se guarda al momento y la ficha lo muestra sin revisión (criterio 5)", async () => {
    const listing = await published();
    expect(await edit(listing.id, "conditions", conditions(520_000))).toEqual({
      ok: true,
      review: false,
    });
    const row = await current(listing.id);
    expect(row.status).toBe("active");
    expect(row.priceAmount).toBe(520_000);
    expect(invalidated).toEqual([listing.code]);
    const page = await getPublicListingPage(db, listing.code);
    expect(page?.state === "visible" ? page.listing.priceAmount : null).toBe(520_000);
  });

  it("título nuevo sin datos de contacto ni palabras de inmobiliaria: libre", async () => {
    const listing = await published();
    expect(
      await edit(listing.id, "title", { title: "Depto luminoso con balcón", description: "Lindo" }),
    ).toEqual({ ok: true, review: false });
  });

  it("también se edita un aviso pausado o alquilado", async () => {
    const paused = await published({ status: "paused" });
    expect(await edit(paused.id, "conditions", conditions(300_000))).toEqual({
      ok: true,
      review: false,
    });
    expect((await current(paused.id)).status).toBe("paused");
  });

  it("valida igual que el quiz", async () => {
    const listing = await published();
    const result = await edit(listing.id, "conditions", conditions(0));
    expect(result).toMatchObject({ ok: false, kind: "invalid" });
  });
});

describe("cambios que piden revisión", () => {
  it("cambiar la localidad pide confirmación y después saca el aviso del catálogo (criterio 6)", async () => {
    const listing = await published();
    const first = await edit(listing.id, "location", location(moreno));
    expect(first).toMatchObject({ ok: false, kind: "needs_confirmation" });
    // El pin también se mueve: admin ve las dos marcas, con la distancia.
    expect(first.ok ? [] : "reasons" in first ? first.reasons : []).toContain(
      "Cambiaste la localidad.",
    );
    expect((await current(listing.id)).localityId).toBe(lujan.id);

    expect(await edit(listing.id, "location", location(moreno), true)).toEqual({
      ok: true,
      review: true,
    });
    const row = await current(listing.id);
    expect(row.status).toBe("pending_review");
    expect(row.reviewOrigin).toBe("edit");
    expect(row.localityId).toBe(moreno.id);
    expect(row.reviewStartedAt).not.toBeNull();
    expect(row.reviewFlags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "edit_locality",
          detail: { from: lujan.id, to: moreno.id },
        }),
      ]),
    );
    expect((await getPublicListingPage(db, listing.code))?.state).toBe("gone");

    const emails = await readEmails(EMAIL_DIR);
    expect(emails.map((email) => email.template).sort()).toEqual([
      "admin_review_needed",
      "admin_review_needed",
      "review_started",
    ]);
    expect(emails.find((email) => email.template === "review_started")?.text).toContain(
      "Cambiaste datos de tu publicación",
    );
  });

  it("mover el pin en pasos chicos se mide contra el lugar aprobado", async () => {
    const listing = await published();
    const step1 = destinationPoint(lujan.center, 200, 0);
    const step2 = destinationPoint(lujan.center, 400, 0);
    expect(await edit(listing.id, "location", location(lujan, step1))).toEqual({
      ok: true,
      review: false,
    });
    // Desde el último guardado son 200 metros, pero desde el lugar aprobado son 400.
    expect(await edit(listing.id, "location", location(lujan, step2))).toMatchObject({
      ok: false,
      kind: "needs_confirmation",
    });
  });

  it("cambiar el tipo se guarda junto con las características y pide revisión", async () => {
    const listing = await published();
    const house = {
      propertyType: "house",
      rooms: 4,
      bedrooms: 3,
      bathrooms: 2,
      areaM2: 120,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
    };
    expect(await edit(listing.id, "features", house)).toMatchObject({
      kind: "needs_confirmation",
      reasons: ["Cambiaste el tipo de propiedad."],
    });
    expect(await edit(listing.id, "features", house, true)).toEqual({ ok: true, review: true });
    const row = await current(listing.id);
    expect(row.propertyType).toBe("house");
    expect(row.rooms).toBe(4);
    // Las mismas características sin cambiar el tipo: libre.
    const other = await published();
    expect(
      await edit(other.id, "features", { ...house, propertyType: undefined, rooms: 3 }),
    ).toEqual({ ok: true, review: false });
  });

  it("un teléfono en la descripción pide revisión", async () => {
    const listing = await published();
    expect(
      await edit(listing.id, "title", {
        title: "Depto luminoso",
        description: "Llamame al 11 2345 6789",
      }),
    ).toMatchObject({ kind: "needs_confirmation", reasons: [expect.stringContaining("teléfono")] });

    // Confirmado, va a revisión por el texto, pero el ancla de fotos y pin no se renueva: una
    // revisión por el texto no aprueba fotos nuevas ni un pin movido de a poco.
    expect(
      await edit(
        listing.id,
        "title",
        { title: "Depto luminoso", description: "Llamame al 11 2345 6789" },
        true,
      ),
    ).toEqual({ ok: true, review: true });
    const row = await current(listing.id);
    expect(row.editBaseline).toEqual({
      exactPoint: listing.exactPoint,
      photosAt: listing.publishedAt!.toISOString(),
    });
  });

  it("con el aviso pausado, alquilado o vencido el cambio sensible no se guarda", async () => {
    for (const overrides of [
      { status: "paused" as const },
      { status: "rented" as const, rentedAt: new Date() },
      { expiresAt: new Date(Date.now() - DAY) },
    ]) {
      const listing = await published(overrides);
      expect(await edit(listing.id, "location", location(moreno), true)).toEqual({
        ok: false,
        kind: "review_needs_active",
      });
      expect((await current(listing.id)).localityId).toBe(lujan.id);
    }
  });
});

describe("qué se puede editar", () => {
  it("solo el dueño, y no un aviso en revisión ni uno sin pagar", async () => {
    const listing = await published();
    const stranger = await createUser(db);
    expect(
      await saveListingEdit(deps, {
        userId: stranger.id,
        listingId: listing.id,
        step: "conditions",
        data: conditions(1),
      }),
    ).toEqual({ ok: false, kind: "not_found" });

    const inReview = await published({ status: "pending_review" });
    expect(await edit(inReview.id, "conditions", conditions(1_000))).toEqual({
      ok: false,
      kind: "not_editable",
    });
    const unpaid = await insertListing(db, lujan, { ownerId: owner.id, status: "pending_payment" });
    expect(await edit(unpaid.id, "conditions", conditions(1_000))).toEqual({
      ok: false,
      kind: "not_editable",
    });
  });
});

describe("fotos", () => {
  const remove = (listingId: string, photoId: string, confirmReview?: boolean) =>
    deleteListingPhoto(
      { ...deps, storage },
      { userId: owner.id, listingId, photoId, confirmReview },
    );

  it("reemplazar todas las fotos de a una pide revisión: compara cuáles, no cuántas", async () => {
    const listing = await published();
    // Sube dos nuevas: el aviso sigue teniendo cuatro.
    await photo(listing.id, 2, new Date());
    await photo(listing.id, 3, new Date());

    expect(await remove(listing.id, listing.photos[0]!)).toEqual({ ok: true, review: false });
    expect(await remove(listing.id, listing.photos[1]!)).toMatchObject({
      kind: "needs_confirmation",
      reasons: ["Te quedás sin ninguna de las fotos con las que se publicó."],
    });
    // Nada cambió: la foto sigue.
    expect(
      await db.select().from(listingPhotos).where(eq(listingPhotos.id, listing.photos[1]!)),
    ).toHaveLength(1);

    expect(await remove(listing.id, listing.photos[1]!, true)).toEqual({ ok: true, review: true });
    const row = await current(listing.id);
    expect(row.status).toBe("pending_review");
    expect(row.reviewFlags).toEqual([expect.objectContaining({ code: "edit_photos_replaced" })]);
    expect(await storage.head(`photos/${listing.id}/${listing.photos[1]}`)).toBeNull();
  });

  it("nunca deja el aviso sin fotos", async () => {
    const listing = await published();
    await remove(listing.id, listing.photos[0]!);
    expect(await remove(listing.id, listing.photos[1]!, true)).toEqual({
      ok: false,
      kind: "last_photo",
    });
  });
});
