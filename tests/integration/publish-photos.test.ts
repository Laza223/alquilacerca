/**
 * Fotos (M2, tareas 7, 8 y 14; criterios 4, 6, 7 y 8): subida con permiso de un solo uso, foto sin
 * ubicación en el archivo guardado, tope de fotos, Turnstile antes de la primera y limpiezas.
 * Corre contra el almacenamiento local, que imita el permiso de R2.
 */
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import exifReader from "exif-reader";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { listingPhotos, listings } from "@/db/schema";
import type { ListingRow } from "@/modules/listings/drafts";
import { cleanupPhotos, deleteStaleDrafts } from "@/modules/media/cleanup";
import { createLocalStorage, type LocalStorage } from "@/modules/media/storage-local";
import {
  confirmUpload,
  deletePhoto,
  discardPendingPhotos,
  listDraftPhotos,
  reorderPhotos,
  requestUpload,
  type UploadDeps,
} from "@/modules/media/uploads";
import { testDb } from "./helpers";
import {
  cleanupPublishData,
  activeLocality,
  createUser,
  insertListing,
  resetPublishData,
  setSettings,
} from "./publish-fixtures";

const db = testDb();

afterAll(() => cleanupPublishData(db));
let root = "";
let storage: LocalStorage;
let deps: UploadDeps;
const turnstileTokens: string[] = [];

async function jpegWithGps(width = 2400, height = 1800) {
  return sharp({ create: { width, height, channels: 3, background: { r: 90, g: 140, b: 180 } } })
    .withExif({
      IFD0: { Make: "Celular de prueba" },
      IFD3: {
        GPSLatitudeRef: "S",
        GPSLatitude: "34/1 34/1 1234/100",
        GPSLongitudeRef: "W",
        GPSLongitude: "59/1 6/1 0/1",
      },
    })
    .jpeg()
    .toBuffer();
}

async function cleanJpeg(width = 1200, height = 900) {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 80 } } })
    .jpeg({ quality: 80 })
    .toBuffer();
}

/** Lo que hace el navegador con el permiso: un PUT con los encabezados que indica. */
async function browserPut(target: { url: string; headers: Record<string, string> }, body: Buffer) {
  const request = new Request(new URL(target.url, "http://localhost"), {
    method: "PUT",
    headers: { ...target.headers, "content-length": String(body.length) },
    body: new Uint8Array(body),
  });
  return storage.acceptUpload(request);
}

async function draft(): Promise<ListingRow> {
  const locality = await activeLocality(db);
  const owner = await createUser(db);
  return insertListing(db, locality, { ownerId: owner.id });
}

async function upload(listing: ListingRow, body: Buffer, options: { original?: boolean } = {}) {
  const permit = await requestUpload(deps, listing, {
    contentType: "image/jpeg",
    bytes: body.length,
    original: options.original ?? false,
    turnstileToken: "token-de-prueba",
  });
  if (!permit.ok) throw new Error(permit.message);
  expect((await browserPut(permit.upload, body)).status).toBe(200);
  return { permit, confirmed: await confirmUpload(deps, listing, permit.photoId) };
}

beforeEach(async () => {
  await resetPublishData(db);
  if (root) await rm(root, { recursive: true, force: true });
  root = await mkdtemp(path.join(os.tmpdir(), "alquilacerca-fotos-"));
  storage = createLocalStorage({
    root,
    secret: "secreto-de-prueba",
    uploadPath: "/api/uploads/local",
  });
  turnstileTokens.length = 0;
  deps = {
    db,
    storage,
    verifyTurnstile: async (token) => {
      turnstileTokens.push(token);
      return token === "token-de-prueba";
    },
  };
});

afterAll(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});

describe("una foto con ubicación", () => {
  it("queda guardada sin datos de ubicación (plan B: la original)", async () => {
    const original = await jpegWithGps();
    expect(exifReader((await sharp(original).metadata()).exif!).GPSInfo).toBeDefined();

    const listing = await draft();
    const { permit, confirmed } = await upload(listing, original, { original: true });
    expect(confirmed.ok).toBe(true);

    const [row] = await db.select().from(listingPhotos).where(eq(listingPhotos.id, permit.photoId));
    const stored = await storage.get(row!.storageKey);
    const meta = await sharp(stored!).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(1600);
    expect(row).toMatchObject({ status: "ready", width: meta.width, height: meta.height });
    expect(row!.bytes).toBe(stored!.length);
  });

  it("una foto ya limpia se guarda tal cual, sin recomprimir", async () => {
    const clean = await cleanJpeg();
    const listing = await draft();
    const { permit } = await upload(listing, clean);
    const [row] = await db.select().from(listingPhotos).where(eq(listingPhotos.id, permit.photoId));
    expect((await storage.get(row!.storageKey))!.equals(clean)).toBe(true);
  });
});

describe("permiso de subida", () => {
  it("no sirve para un archivo de otro tamaño", async () => {
    const listing = await draft();
    const body = await cleanJpeg();
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
      turnstileToken: "token-de-prueba",
    });
    if (!permit.ok) throw new Error(permit.message);
    const bigger = Buffer.concat([body, Buffer.alloc(10)]);
    expect((await browserPut(permit.upload, bigger)).status).toBe(403);
    // Aunque el almacenamiento aceptara otro tamaño, la confirmación compara con lo pedido.
    await storage.put(`photos/${listing.id}/${permit.photoId}`, bigger, "image/jpeg");
    const confirmed = await confirmUpload(deps, listing, permit.photoId);
    expect(confirmed).toMatchObject({ ok: false, code: "size_mismatch" });
    expect(await storage.head(`photos/${listing.id}/${permit.photoId}`)).toBeNull();
    expect(
      await db.select().from(listingPhotos).where(eq(listingPhotos.id, permit.photoId)),
    ).toEqual([]);
  });

  it("no sirve para subir dos veces ni con otro tipo", async () => {
    const listing = await draft();
    const body = await cleanJpeg();
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
      turnstileToken: "token-de-prueba",
    });
    if (!permit.ok) throw new Error(permit.message);
    const wrongType = {
      ...permit.upload,
      headers: { ...permit.upload.headers, "Content-Type": "image/png" },
    };
    expect((await browserPut(wrongType, body)).status).toBe(403);
    expect((await browserPut(permit.upload, body)).status).toBe(200);
    expect((await browserPut(permit.upload, await cleanJpeg(1201, 900))).status).not.toBe(200);
    expect((await browserPut(permit.upload, body)).status).toBe(412);
  });

  it("un permiso vencido no sirve", async () => {
    const listing = await draft();
    const body = await cleanJpeg();
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
      turnstileToken: "token-de-prueba",
    });
    if (!permit.ok) throw new Error(permit.message);
    const request = new Request(new URL(permit.upload.url, "http://localhost"), {
      method: "PUT",
      headers: permit.upload.headers,
      body: new Uint8Array(body),
    });
    expect((await storage.acceptUpload(request, new Date(Date.now() + 11 * 60_000))).status).toBe(
      403,
    );
  });

  it("la fila pending existe antes de que llegue el archivo", async () => {
    const listing = await draft();
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: 1000,
      turnstileToken: "token-de-prueba",
    });
    if (!permit.ok) throw new Error(permit.message);
    const [row] = await db.select().from(listingPhotos).where(eq(listingPhotos.id, permit.photoId));
    expect(row).toMatchObject({ status: "pending", bytes: 1000 });
    expect(await confirmUpload(deps, listing, permit.photoId)).toMatchObject({ code: "missing" });
  });
});

describe("topes y verificación anti-bot", () => {
  it("pide Turnstile solo antes de la primera foto", async () => {
    const listing = await draft();
    const body = await cleanJpeg();
    const withoutToken = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
    });
    expect(withoutToken).toMatchObject({ ok: false, code: "captcha" });
    await upload(listing, body);
    const second = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
    });
    expect(second.ok).toBe(true);
  });

  it("la foto número once se rechaza con un mensaje claro", async () => {
    const listing = await draft();
    const body = await cleanJpeg(400, 300);
    for (let i = 0; i < 10; i++) await upload(listing, body);
    const eleventh = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
    });
    expect(eleventh).toMatchObject({ ok: false, code: "max_photos" });
    if (!eleventh.ok) expect(eleventh.message).toMatch(/10 fotos.*máximo/);
  });

  it("dos pedidos a la vez no se pasan del tope", async () => {
    await setSettings(db, { max_photos_per_listing: 2 });
    const listing = await draft();
    const body = await cleanJpeg(400, 300);
    await upload(listing, body);
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        requestUpload(deps, listing, { contentType: "image/jpeg", bytes: body.length }),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("rechaza archivos más pesados que el tope, con uno mayor para la original", async () => {
    const listing = await draft();
    expect(
      await requestUpload(deps, listing, {
        contentType: "image/jpeg",
        bytes: 3_000_000,
        turnstileToken: "token-de-prueba",
      }),
    ).toMatchObject({ ok: false, code: "too_large" });
    expect(
      (
        await requestUpload(deps, listing, {
          contentType: "image/jpeg",
          bytes: 3_000_000,
          original: true,
          turnstileToken: "token-de-prueba",
        })
      ).ok,
    ).toBe(true);
    expect(
      await requestUpload(deps, listing, { contentType: "image/heic", bytes: 1000 }),
    ).toMatchObject({ ok: false, code: "invalid" });
  });

  it("un archivo que no es una foto se descarta al confirmar", async () => {
    const listing = await draft();
    const fake = Buffer.from("esto no es una foto");
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: fake.length,
      turnstileToken: "token-de-prueba",
    });
    if (!permit.ok) throw new Error(permit.message);
    await browserPut(permit.upload, fake);
    expect(await confirmUpload(deps, listing, permit.photoId)).toMatchObject({
      code: "invalid_image",
    });
    expect(await storage.head(`photos/${listing.id}/${permit.photoId}`)).toBeNull();
  });
});

describe("subidas que se cortaron", () => {
  /** Un permiso pedido cuyo archivo nunca llegó: lo que deja un corte o una recarga. */
  async function interrupted(listing: ListingRow, body: Buffer, replaces?: string) {
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
      turnstileToken: "token-de-prueba",
      replaces,
    });
    if (!permit.ok) throw new Error(permit.message);
    return permit.photoId;
  }

  async function photoIds(listingId: string) {
    const rows = await db
      .select({ id: listingPhotos.id })
      .from(listingPhotos)
      .where(eq(listingPhotos.listingId, listingId));
    return rows.map((row) => row.id).sort();
  }

  it("el reintento reemplaza a la que quedó a medias: no ocupan dos lugares", async () => {
    await setSettings(db, { max_photos_per_listing: 2 });
    const listing = await draft();
    const body = await cleanJpeg(400, 300);
    const ready = (await upload(listing, body)).permit.photoId;
    const cut = await interrupted(listing, body);
    const retried = await interrupted(listing, body, cut);
    expect(await photoIds(listing.id)).toEqual([ready, retried].sort());
  });

  it("si la que se reemplaza era la única, no vuelve a pedir la verificación", async () => {
    const listing = await draft();
    const body = await cleanJpeg(400, 300);
    const cut = await interrupted(listing, body);
    const retried = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
      replaces: cut,
    });
    expect(retried.ok).toBe(true);
  });

  it("reemplazar no saca una foto lista ni una de otra publicación", async () => {
    const listing = await draft();
    const other = await draft();
    const body = await cleanJpeg(400, 300);
    const ready = (await upload(listing, body)).permit.photoId;
    const foreign = await interrupted(other, body);
    const first = await interrupted(listing, body, ready);
    const second = await interrupted(listing, body, foreign);
    expect(await photoIds(listing.id)).toEqual([ready, first, second].sort());
    expect(await photoIds(other.id)).toEqual([foreign]);
  });

  it("si la descartaron mientras subía, el archivo que llega tarde no queda suelto", async () => {
    const listing = await draft();
    const body = await cleanJpeg(400, 300);
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
      turnstileToken: "token-de-prueba",
    });
    if (!permit.ok) throw new Error(permit.message);
    await discardPendingPhotos(deps, listing, [permit.photoId]);
    await browserPut(permit.upload, body);
    expect(await confirmUpload(deps, listing, permit.photoId)).toMatchObject({ code: "not_found" });
    expect(await storage.head(`photos/${listing.id}/${permit.photoId}`)).toBeNull();
  });

  it("si la descartan mientras se está confirmando, tampoco queda el archivo", async () => {
    const listing = await draft();
    // Con ubicación, para que la confirmación vuelva a escribir el archivo ya limpio.
    const body = await jpegWithGps();
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
      original: true,
      turnstileToken: "token-de-prueba",
    });
    if (!permit.ok) throw new Error(permit.message);
    await browserPut(permit.upload, body);
    const discardsMidway = {
      ...deps,
      storage: {
        ...storage,
        get: async (key: string) => {
          const file = await storage.get(key);
          await discardPendingPhotos(deps, listing, [permit.photoId]);
          return file;
        },
      },
    };
    expect(await confirmUpload(discardsMidway, listing, permit.photoId)).toMatchObject({
      code: "not_found",
    });
    expect(await storage.head(`photos/${listing.id}/${permit.photoId}`)).toBeNull();
  });

  it("descartar no borra una que se terminó de confirmar en el medio", async () => {
    const listing = await draft();
    const body = await cleanJpeg(400, 300);
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
      turnstileToken: "token-de-prueba",
    });
    if (!permit.ok) throw new Error(permit.message);
    let flipped: Promise<{ id: string }[]> = Promise.resolve([]);
    const confirmsMidway = {
      ...deps,
      storage: {
        ...storage,
        delete: async (key: string) => {
          // Lo que hace `confirmUpload` al terminar. Con la fila tomada tiene que esperar.
          flipped = db
            .update(listingPhotos)
            .set({ status: "ready" })
            .where(and(eq(listingPhotos.id, permit.photoId), eq(listingPhotos.status, "pending")))
            .returning({ id: listingPhotos.id })
            .then((rows) => rows);
          await Promise.race([flipped, new Promise((resolve) => setTimeout(resolve, 300))]);
          await storage.delete(key);
        },
      },
    };
    await discardPendingPhotos(confirmsMidway, listing, [permit.photoId]);
    const confirmed = (await flipped).length > 0;
    const rows = await db.select().from(listingPhotos).where(eq(listingPhotos.id, permit.photoId));
    // Si la confirmación llegó a marcarla, la fila tiene que seguir.
    expect(confirmed && rows.length === 0).toBe(false);
  });

  it("confirmar un número que no es de ninguna fila no borra un archivo que otra usa", async () => {
    const listing = await draft();
    const name = "0b1f6c9e-4a2d-4c3b-9a51-2f3d8e7c6a10";
    const storageKey = `photos/${listing.id}/${name}`;
    await storage.put(storageKey, await cleanJpeg(400, 300), "image/jpeg");
    await db.insert(listingPhotos).values({ listingId: listing.id, storageKey, position: 0 });
    expect(await confirmUpload(deps, listing, name)).toMatchObject({ code: "not_found" });
    expect(await storage.head(storageKey)).not.toBeNull();
  });

  it("descartar las que quedaron a medias borra solo las pendientes que se piden", async () => {
    const listing = await draft();
    const other = await draft();
    const body = await cleanJpeg(400, 300);
    const ready = (await upload(listing, body)).permit.photoId;
    const orphan = await interrupted(listing, body);
    const inFlight = await interrupted(listing, body);
    const foreign = await interrupted(other, body);

    // La que ya terminó no se borra: se devuelve, para que la pantalla la muestre.
    expect(await discardPendingPhotos(deps, listing, [ready, orphan, foreign, "x"])).toEqual({
      removed: 1,
      ready: [expect.objectContaining({ id: ready, width: 400, height: 300 })],
    });
    expect(await photoIds(listing.id)).toEqual([ready, inFlight].sort());
    expect(await photoIds(other.id)).toEqual([foreign]);
  });
});

describe("ordenar y borrar", () => {
  it("la primera del orden es la portada; borrar quita archivo y fila", async () => {
    const listing = await draft();
    const body = await cleanJpeg(400, 300);
    const a = (await upload(listing, body)).permit.photoId;
    const b = (await upload(listing, body)).permit.photoId;
    expect((await reorderPhotos(db, listing, [b, a])).ok).toBe(true);
    expect((await listDraftPhotos(db, listing.id)).map((photo) => photo.id)).toEqual([b, a]);
    expect((await reorderPhotos(db, listing, [b])).ok).toBe(false);

    expect((await deletePhoto(deps, listing, b)).ok).toBe(true);
    expect(await storage.head(`photos/${listing.id}/${b}`)).toBeNull();
    expect((await listDraftPhotos(db, listing.id)).map((photo) => photo.id)).toEqual([a]);
  });
});

describe("limpiezas", () => {
  it("borra al día siguiente una foto que nunca se confirmó, y no toca las listas", async () => {
    const listing = await draft();
    const body = await cleanJpeg(400, 300);
    const kept = (await upload(listing, body)).permit.photoId;
    const permit = await requestUpload(deps, listing, {
      contentType: "image/jpeg",
      bytes: body.length,
    });
    if (!permit.ok) throw new Error(permit.message);
    await browserPut(permit.upload, body);

    expect((await cleanupPhotos(deps)).pending).toBe(0);
    const tomorrow = new Date(Date.now() + 25 * 3_600_000);
    expect((await cleanupPhotos(deps, tomorrow)).pending).toBe(1);
    expect(await storage.head(`photos/${listing.id}/${permit.photoId}`)).toBeNull();
    expect(await storage.head(`photos/${listing.id}/${kept}`)).not.toBeNull();
    expect((await cleanupPhotos(deps, tomorrow)).pending).toBe(0);
  });

  it("borra un borrador de más de 30 días con sus fotos, y no uno reciente", async () => {
    const old = await draft();
    const recent = await draft();
    const body = await cleanJpeg(400, 300);
    const oldPhoto = (await upload(old, body)).permit.photoId;
    await upload(recent, body);
    await db
      .update(listings)
      .set({ updatedAt: sql`now() - interval '31 days'` })
      .where(eq(listings.id, old.id));

    expect(await deleteStaleDrafts(deps)).toEqual({ drafts: 1, photos: 1 });
    expect(await storage.head(`photos/${old.id}/${oldPhoto}`)).toBeNull();
    expect(await db.select().from(listings).where(eq(listings.id, old.id))).toEqual([]);
    expect(await db.select().from(listings).where(eq(listings.id, recent.id))).toHaveLength(1);
    expect(await deleteStaleDrafts(deps)).toEqual({ drafts: 0, photos: 0 });
  });

  it("borra los archivos de un aviso eliminado por el dueño", async () => {
    const listing = await draft();
    const photo = (await upload(listing, await cleanJpeg(400, 300))).permit.photoId;
    await db.update(listings).set({ deletedAt: new Date() }).where(eq(listings.id, listing.id));
    expect((await cleanupPhotos(deps)).deletedListings).toBe(1);
    expect(await storage.head(`photos/${listing.id}/${photo}`)).toBeNull();
  });
});
