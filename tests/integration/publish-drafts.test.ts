/**
 * Borradores (M2, tareas 2 y 3): crear, guardar cada paso, retomar, asociar a la cuenta al
 * iniciar sesión y abrir desde otro dispositivo con el enlace del email.
 */
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { listings, neighborhoods, userProfiles } from "@/db/schema";
import { decryptText } from "@/lib/crypto";
import { normalizeArPhone } from "@/lib/phone";
import { saveOwnerProfile } from "@/modules/auth/profile";
import { distanceMeters } from "@/modules/geo/public-point";
import { roundPoint } from "@/modules/listings/location";
import {
  canAccessListing,
  claimDraft,
  createDraft,
  createResumeToken,
  findCurrentListing,
  getDraftProgress,
  needsLoginToContinue,
  parseDraftCookie,
  resolveResumeToken,
  saveConditionsStep,
  saveFeaturesStep,
  saveLocationStep,
  saveTitleStep,
  saveTypeStep,
  serializeDraftCookie,
  type DraftViewer,
} from "@/modules/listings/drafts";
import { testDb } from "./helpers";
import {
  cleanupPublishData,
  activeLocality,
  activeValues,
  addReadyPhoto,
  createUser,
  insertListing,
  resetPublishData,
  setSettings,
  TEST_KEYS,
} from "./publish-fixtures";

const db = testDb();

afterAll(() => cleanupPublishData(db));

async function newDraft(userId: string | null = null, deviceKey = "dispositivo-a") {
  const created = await createDraft(db, { propertyType: "apartment", userId, deviceKey });
  if (!created.ok) throw new Error("no se creó");
  const viewer: DraftViewer = {
    userId,
    cookie: parseDraftCookie(serializeDraftCookie({ id: created.id, token: created.token })),
  };
  const row = await findCurrentListing(db, viewer);
  if (!row) throw new Error("no se encontró");
  return { created, viewer, row };
}

async function reload(id: string) {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  if (!row) throw new Error("no existe");
  return row;
}

beforeEach(async () => {
  await resetPublishData(db);
});

describe("crear y retomar un borrador", () => {
  it("nace sin dueño, guarda solo la huella del token y se retoma con la cookie", async () => {
    const { created, row } = await newDraft();
    expect(row.status).toBe("draft");
    expect(row.ownerId).toBeNull();
    expect(row.localityId).toBeNull();
    expect(row.draftTokenHash).not.toBe(created.token);
    expect(JSON.stringify(row)).not.toContain(created.token);

    const again = await findCurrentListing(db, {
      userId: null,
      cookie: { id: created.id, token: created.token },
    });
    expect(again?.id).toBe(created.id);
  });

  it("sin el token correcto no se puede abrir", async () => {
    const { created } = await newDraft();
    expect(
      await findCurrentListing(db, { userId: null, cookie: { id: created.id, token: "otro" } }),
    ).toBeNull();
    expect(
      await findCurrentListing(db, { userId: null, cookie: { id: created.id, token: null } }),
    ).toBeNull();
  });

  it("respeta el tope de borradores por dispositivo y por día", async () => {
    await setSettings(db, { max_drafts_per_device_day: 2 });
    await newDraft(null, "dispositivo-tope");
    await newDraft(null, "dispositivo-tope");
    const third = await createDraft(db, {
      propertyType: "house",
      userId: null,
      deviceKey: "dispositivo-tope",
    });
    expect(third.ok).toBe(false);
    const other = await createDraft(db, {
      propertyType: "house",
      userId: null,
      deviceKey: "otro-dispositivo",
    });
    expect(other.ok).toBe(true);
  });

  it("un borrador sin actividad más allá del plazo no se retoma, aunque siga en la base", async () => {
    const { created, viewer } = await newDraft();
    await db
      .update(listings)
      .set({ updatedAt: sql`now() - interval '31 days'` })
      .where(eq(listings.id, created.id));
    expect(await findCurrentListing(db, viewer)).toBeNull();
  });
});

describe("guardar cada paso", () => {
  it("guarda ubicación, características, condiciones y título, y el progreso avanza", async () => {
    const locality = await activeLocality(db);
    const [neighborhood] = await db
      .insert(neighborhoods)
      .values({ localityId: locality.id, name: "Barrio Prueba", slug: "barrio-prueba-m2" })
      .returning();
    const { created } = await newDraft();
    let row = await reload(created.id);
    expect((await getDraftProgress(db, row)).firstIncomplete).toBe("location");

    const pin = roundPoint({ lat: locality.center.lat + 0.002, lng: locality.center.lng - 0.002 });
    expect(
      await saveLocationStep(db, row, {
        localityId: locality.id,
        neighborhoodId: neighborhood!.id,
        point: pin,
        streetText: "Mitre 123",
        showExactAddress: false,
      }),
    ).toEqual({ ok: true });
    row = await reload(created.id);
    expect(row.exactPoint?.lat).toBeCloseTo(pin.lat, 6);
    expect(row.exactPoint?.lng).toBeCloseTo(pin.lng, 6);
    const offset = distanceMeters(pin, row.publicPoint!);
    expect(offset).toBeGreaterThanOrEqual(79.9);
    expect(offset).toBeLessThanOrEqual(250.1);

    // Volver a guardar sin mover el pin no cambia el punto público.
    const firstPublic = row.publicPoint;
    await saveLocationStep(db, row, {
      localityId: locality.id,
      neighborhoodId: neighborhood!.id,
      point: pin,
      streetText: "Mitre 123",
      showExactAddress: false,
    });
    row = await reload(created.id);
    expect(row.publicPoint).toEqual(firstPublic);

    expect(
      await saveFeaturesStep(db, row, {
        rooms: 3,
        bedrooms: 2,
        bathrooms: 1,
        areaM2: 70,
        hasGarage: true,
        hasOutdoor: false,
        petsAllowed: true,
        furnished: false,
      }),
    ).toEqual({ ok: true });
    expect(
      await saveConditionsStep(db, await reload(created.id), {
        priceAmount: 520000,
        priceCurrency: "ARS",
        expensesAmount: 60000,
        noExpenses: false,
        guarantees: ["payslip", "surety_insurance"],
        availableFrom: null,
        adjustmentMonths: 3,
        adjustmentIndex: "ipc",
        contractMonths: 24,
        depositMonths: 1,
        advanceMonths: 1,
      }),
    ).toEqual({ ok: true });
    await addReadyPhoto(db, created.id);
    expect(
      await saveTitleStep(db, await reload(created.id), {
        title: "Depto 3 ambientes en Barrio Prueba",
        description: "Luminoso.",
      }),
    ).toEqual({ ok: true });

    row = await reload(created.id);
    expect(row).toMatchObject({ rooms: 3, priceAmount: 520000, expensesAmount: 60000 });
    expect((await getDraftProgress(db, row)).firstIncomplete).toBe("owner");
  });

  it("rechaza una localidad inactiva o un barrio de otra localidad", async () => {
    const lujan = await activeLocality(db);
    const moreno = await activeLocality(db, "moreno");
    const [otherNeighborhood] = await db
      .insert(neighborhoods)
      .values({ localityId: moreno.id, name: "Barrio de Moreno", slug: "barrio-de-moreno-m2" })
      .returning();
    const { row } = await newDraft();
    const result = await saveLocationStep(db, row, {
      localityId: lujan.id,
      neighborhoodId: otherNeighborhood!.id,
      point: lujan.center,
      streetText: null,
      showExactAddress: false,
    });
    expect(result).toEqual({ ok: false, fieldErrors: { neighborhoodId: expect.any(String) } });
  });

  it("devuelve los errores por campo", async () => {
    const { row } = await newDraft();
    const result = await saveFeaturesStep(db, row, { rooms: 2 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors)).toContain("bedrooms");
  });

  it("cambiar de vivienda a Local borra las características que ya no aplican", async () => {
    const { created, row } = await newDraft();
    await saveFeaturesStep(db, row, {
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: null,
      hasGarage: true,
      hasOutdoor: false,
      petsAllowed: true,
      furnished: false,
    });
    await saveTypeStep(db, await reload(created.id), { propertyType: "house" });
    expect((await reload(created.id)).rooms).toBe(2);
    await saveTypeStep(db, await reload(created.id), { propertyType: "shop" });
    const shop = await reload(created.id);
    expect(shop).toMatchObject({ propertyType: "shop", rooms: null, petsAllowed: null });
    await saveFeaturesStep(db, shop, {
      areaM2: 80,
      bathrooms: 1,
      hasStorefront: true,
      hasStorage: false,
      allowedUse: "Comercio",
    });
    expect((await reload(created.id)).attributes).toEqual({
      has_storefront: true,
      has_storage: false,
      allowed_use: "Comercio",
    });
  });

  it("un aviso que ya no es borrador no se edita", async () => {
    const locality = await activeLocality(db);
    const { created, row } = await newDraft();
    await db
      .update(listings)
      .set({ status: "pending_review", localityId: locality.id })
      .where(eq(listings.id, created.id));
    expect(await saveTypeStep(db, row, { propertyType: "house" })).toMatchObject({ ok: false });
  });
});

describe("asociar el borrador a la cuenta", () => {
  it("al iniciar sesión el borrador pasa a la cuenta, una sola vez", async () => {
    const owner = await createUser(db);
    const { created, viewer } = await newDraft();
    const row = await reload(created.id);
    const loggedIn = { ...viewer, userId: owner.id };

    const [first, second] = await Promise.all([
      claimDraft(db, row, loggedIn),
      claimDraft(db, row, loggedIn),
    ]);
    expect([first, second].filter(Boolean)).toHaveLength(1);
    expect((await reload(created.id)).ownerId).toBe(owner.id);
  });

  it("después de asociarlo, el token solo ya no alcanza", async () => {
    const owner = await createUser(db);
    const { created, viewer } = await newDraft();
    await claimDraft(db, await reload(created.id), { ...viewer, userId: owner.id });
    expect(await findCurrentListing(db, viewer)).toBeNull();
    expect((await findCurrentListing(db, { ...viewer, userId: owner.id }))?.id).toBe(created.id);
  });

  it("otra cuenta no puede quedarse con un borrador ajeno", async () => {
    const owner = await createUser(db);
    const intruder = await createUser(db);
    const { created, viewer } = await newDraft();
    await claimDraft(db, await reload(created.id), { ...viewer, userId: owner.id });
    const row = await reload(created.id);
    expect(canAccessListing(row, { ...viewer, userId: intruder.id })).toBe(false);
    expect(await claimDraft(db, row, { ...viewer, userId: intruder.id })).toBe(false);
  });

  it("sin cookie, la cuenta retoma su último borrador", async () => {
    const owner = await createUser(db);
    const { created } = await newDraft(owner.id);
    expect((await findCurrentListing(db, { userId: owner.id, cookie: null }))?.id).toBe(created.id);
  });

  it("sin cookie, la cuenta retoma también su aviso listo para pagar (para pagar desde otro navegador)", async () => {
    const owner = await createUser(db);
    const { created } = await newDraft(owner.id);
    await db
      .update(listings)
      .set({
        status: "pending_payment",
        localityId: (await activeLocality(db)).id,
        updatedAt: new Date(Date.now() - 90 * 86_400_000),
      })
      .where(eq(listings.id, created.id));
    expect((await findCurrentListing(db, { userId: owner.id, cookie: null }))?.id).toBe(created.id);

    await db.update(listings).set({ status: "pending_review" }).where(eq(listings.id, created.id));
    expect(await findCurrentListing(db, { userId: owner.id, cookie: null })).toBeNull();
  });
});

describe("enlace del email para seguir desde otro dispositivo", () => {
  it("apunta al borrador mientras esté vigente", async () => {
    const owner = await createUser(db);
    const { created } = await newDraft(owner.id);
    const token = await createResumeToken(db, created.id);
    expect(await resolveResumeToken(db, token)).toEqual({
      listingId: created.id,
      ownerId: owner.id,
    });
    expect(await resolveResumeToken(db, `${token}x`)).toBeNull();
    const later = new Date(Date.now() + 31 * 86_400_000);
    expect(await resolveResumeToken(db, token, later)).toBeNull();
  });

  it("desde otro dispositivo, con la misma cuenta y sin la cookie del primero, abre el borrador", async () => {
    const owner = await createUser(db);
    const { created, viewer } = await newDraft();
    await claimDraft(db, await reload(created.id), { ...viewer, userId: owner.id });
    const token = await createResumeToken(db, created.id);
    const target = await resolveResumeToken(db, token);
    const otherDevice: DraftViewer = {
      userId: owner.id,
      cookie: { id: target!.listingId, token: null },
    };
    expect((await findCurrentListing(db, otherDevice))?.id).toBe(created.id);
    // Sin sesión, el mismo enlace no alcanza.
    expect(await findCurrentListing(db, { ...otherDevice, userId: null })).toBeNull();
  });
});

describe("datos del dueño", () => {
  it("guarda el DNI cifrado y con huella, y el WhatsApp normalizado", async () => {
    const owner = await createUser(db, { profile: null });
    const whatsapp = normalizeArPhone("02323 15 654321");
    if (!whatsapp.ok) throw new Error("teléfono");
    const result = await saveOwnerProfile(
      db,
      owner.id,
      {
        firstName: "Ana",
        lastName: "Pérez",
        dni: "30123456",
        whatsapp: whatsapp.e164,
        hideName: true,
      },
      TEST_KEYS,
    );
    expect(result).toEqual({ ok: true });
    const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, owner.id));
    expect(profile?.whatsappE164).toBe("+5492323654321");
    expect(profile?.dniEncrypted).not.toContain("30123456");
    expect(profile?.dniHash).not.toContain("30123456");
    expect(decryptText(profile!.dniEncrypted!, TEST_KEYS)).toBe("30123456");
    expect(profile?.hideName).toBe(true);
  });

  it("pide el DNI la primera vez y después lo deja igual si no se cambia", async () => {
    const owner = await createUser(db, { profile: null });
    const base = {
      firstName: "Ana",
      lastName: "Pérez",
      whatsapp: "+5492323654321",
      hideName: false,
    };
    expect(await saveOwnerProfile(db, owner.id, { ...base, dni: null }, TEST_KEYS)).toMatchObject({
      ok: false,
      field: "dni",
    });
    await saveOwnerProfile(db, owner.id, { ...base, dni: "30123456" }, TEST_KEYS);
    const [before] = await db.select().from(userProfiles).where(eq(userProfiles.userId, owner.id));
    await saveOwnerProfile(db, owner.id, { ...base, firstName: "Ana María", dni: null }, TEST_KEYS);
    const [after] = await db.select().from(userProfiles).where(eq(userProfiles.userId, owner.id));
    expect(after?.dniHash).toBe(before?.dniHash);
    expect(after?.firstName).toBe("Ana María");
  });
});

describe("sesión vencida a mitad de la publicación", () => {
  async function owned() {
    const user = await createUser(db);
    const { created, viewer } = await newDraft(user.id);
    return { id: created.id, viewer };
  }

  it("con la cookie de una publicación con dueño y sin sesión, hay que entrar", async () => {
    const { viewer } = await owned();
    const loggedOut = { userId: null, cookie: viewer.cookie };
    expect(await findCurrentListing(db, loggedOut)).toBeNull();
    expect(await needsLoginToContinue(db, loggedOut)).toBe(true);
  });

  it("con sesión, sin cookie o sin dueño, no", async () => {
    const { viewer } = await owned();
    const anonymous = await newDraft(null, "dispositivo-b");
    expect(await needsLoginToContinue(db, viewer)).toBe(false);
    expect(await needsLoginToContinue(db, { userId: null, cookie: null })).toBe(false);
    expect(await needsLoginToContinue(db, anonymous.viewer)).toBe(false);
  });

  it("si ya no queda nada por seguir (publicada o borrada), tampoco", async () => {
    const user = await createUser(db);
    const locality = await activeLocality(db);
    const published = await insertListing(db, locality, activeValues(user.id));
    const deleted = await insertListing(db, locality, { ownerId: user.id, deletedAt: new Date() });
    for (const { id } of [published, deleted]) {
      const loggedOut = { userId: null, cookie: { id, token: null } };
      expect(await needsLoginToContinue(db, loggedOut)).toBe(false);
    }
  });
});
