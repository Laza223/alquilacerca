/**
 * Dónde se cruzan el panel del dueño (M5) y el de admin (M6): lo que es solo de admin no llega al
 * dueño, y una cuenta suspendida puede ocultar sus avisos pero no volver a mostrarlos ni
 * cambiarlos (D-121).
 */
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { listingPhotos, listings, userProfiles } from "@/db/schema";
import { updateAccountProfile } from "@/modules/auth/account-profile";
import { getProfile, saveOwnerProfile } from "@/modules/auth/profile";
import {
  deleteListing,
  pauseListing,
  republishListing,
  resumeListing,
  type OwnerActionDeps,
} from "@/modules/listings/actions";
import { deleteListingPhoto, saveListingEdit, type EditDeps } from "@/modules/listings/edit";
import { getOwnerListing, listOwnerListings } from "@/modules/listings/owner";
import { createLocalStorage } from "@/modules/media/storage-local";
import { reorderPhotos, requestUpload } from "@/modules/media/uploads";
import { testDb } from "./helpers";
import { emailDeps, passTurnstile, resetInteractionData } from "./interaction-fixtures";
import {
  activeLocality,
  activeValues,
  addReadyPhoto,
  cleanupPublishData,
  createUser,
  insertListing,
  TEST_KEYS,
  type TestLocality,
  type TestOwner,
} from "./publish-fixtures";

const db = testDb();
let root: string;
let deps: OwnerActionDeps;
let editDeps: EditDeps;
let lujan: TestLocality;
let owner: TestOwner;

afterAll(async () => {
  await cleanupPublishData(db);
  if (root) await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  await resetInteractionData(db);
  if (root) await rm(root, { recursive: true, force: true });
  root = await mkdtemp(path.join(os.tmpdir(), "alquilacerca-suspension-"));
  deps = {
    db,
    invalidate: () => {},
    storage: createLocalStorage({ root, secret: "secreto-de-prueba", uploadPath: "/x" }),
  };
  editDeps = { ...emailDeps(db, ".tmp/test-emails-suspension"), invalidate: () => {} };
  lujan = await activeLocality(db);
  owner = await createUser(db);
});

async function listing(overrides: Partial<typeof listings.$inferInsert> = {}) {
  const row = await insertListing(db, lujan, { ...activeValues(owner.id), ...overrides });
  await addReadyPhoto(db, row.id);
  return row;
}

async function current(id: string) {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  if (!row) throw new Error("Falta el aviso");
  return row;
}

async function suspend() {
  await db
    .update(userProfiles)
    .set({ bannedAt: new Date(), banReason: "prueba" })
    .where(eq(userProfiles.userId, owner.id));
}

const input = (listingId: string) => ({ userId: owner.id, listingId });

describe("lo que es solo de admin", () => {
  it("la nota interna de una baja no llega al dueño", async () => {
    const row = await listing({
      status: "rejected",
      rejectionReason: "other",
      rejectionNote: "NOTA-INTERNA denunciado por una persona",
    });

    const detail = await getOwnerListing(db, owner.id, row.id);
    const list = await listOwnerListings(db, owner.id);
    expect(detail?.rejectionReason).toBe("other");
    expect(JSON.stringify([detail, list])).not.toContain("NOTA-INTERNA");
  });
});

describe("cuenta suspendida (D-121)", () => {
  it("no reanuda un aviso pausado ni vuelve a publicar uno alquilado", async () => {
    const paused = await listing({ status: "paused", pausedAt: new Date() });
    const rented = await listing({ status: "rented", rentedAt: new Date() });
    await suspend();

    expect(await resumeListing(deps, input(paused.id))).toEqual({
      ok: false,
      reason: "account_suspended",
    });
    expect(await republishListing(deps, input(rented.id))).toEqual({
      ok: false,
      reason: "account_suspended",
    });
    expect((await current(paused.id)).status).toBe("paused");
    expect((await current(rented.id)).status).toBe("rented");
  });

  it("sí puede ocultar: pausar y eliminar", async () => {
    const first = await listing();
    const second = await listing();
    await suspend();

    expect(await pauseListing(deps, input(first.id))).toEqual({ ok: true });
    expect(await deleteListing(deps, input(second.id))).toEqual({ ok: true });
  });

  it("no cambia el WhatsApp ni el nombre que salen en sus avisos", async () => {
    await listing();
    await suspend();
    const before = await getProfile(db, owner.id);
    const other = { firstName: "Otro", lastName: "Nombre", hideName: false };

    expect(
      await updateAccountProfile(db, owner.id, { ...other, whatsapp: "11 5555 1234" }),
    ).toMatchObject({ ok: false });
    expect(
      await saveOwnerProfile(
        db,
        owner.id,
        { ...other, dni: null, whatsapp: "+5491166667777" },
        TEST_KEYS,
      ),
    ).toMatchObject({ ok: false, field: "_form" });

    expect(await getProfile(db, owner.id)).toEqual(before);
  });

  it("no cambia el texto ni las fotos de un aviso publicado", async () => {
    const row = await listing();
    await addReadyPhoto(db, row.id);
    const photos = await db.select().from(listingPhotos).where(eq(listingPhotos.listingId, row.id));
    await suspend();

    expect(
      await saveListingEdit(editDeps, {
        ...input(row.id),
        step: "title",
        data: { title: "Título cambiado estando suspendido", description: row.description },
      }),
    ).toEqual({ ok: false, kind: "account_suspended" });
    expect(
      await deleteListingPhoto(
        { ...editDeps, storage: deps.storage },
        { ...input(row.id), photoId: photos[0]!.id },
      ),
    ).toEqual({ ok: false, kind: "account_suspended" });
    expect(await reorderPhotos(db, row, photos.map((photo) => photo.id).reverse())).toEqual({
      ok: false,
    });
    expect(
      await requestUpload({ db, storage: deps.storage, verifyTurnstile: passTurnstile }, row, {
        contentType: "image/jpeg",
        bytes: 1000,
      }),
    ).toMatchObject({ ok: false, status: 403 });

    expect((await current(row.id)).title).toBe(row.title);
    expect(
      await db.select().from(listingPhotos).where(eq(listingPhotos.listingId, row.id)),
    ).toHaveLength(photos.length);
  });
});
