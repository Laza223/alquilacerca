import { normalizeEmail } from "@/lib/hash";
/**
 * Confirmar la vista previa (M2, tareas 10 a 12; criterios 10, 11 y 13): los siete controles
 * antes de cobrar, probados de a uno, el paso a `pending_payment` o `pending_review`, los emails
 * de revisión y la vista previa igual a la ficha pública.
 */
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { blockedIdentities, listings, userProfiles } from "@/db/schema";
import { fingerprint } from "@/lib/crypto";
import type { ListingRow } from "@/modules/listings/drafts";
import type { ReviewFlagCode } from "@/modules/listings/pre-payment-checks";
import { getListingPreview, getPublicListingPage } from "@/modules/listings/public";
import { submitListing } from "@/modules/listings/submit";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { testDb } from "./helpers";
import {
  cleanupPublishData,
  activeLocality,
  activeValues,
  addReadyPhoto,
  createUser,
  insertListing,
  resetPublishData,
  TEST_KEYS,
  type TestLocality,
  type TestOwner,
} from "./publish-fixtures";

const db = testDb();

afterAll(() => cleanupPublishData(db));
const EMAIL_DIR = ".tmp/test-emails-submit";
const deps: NotificationDeps = {
  db,
  transport: { kind: "file", dir: EMAIL_DIR, from: "AlquilaCerca <hola@alquilacerca.test>" },
  siteUrl: "http://localhost:3000",
  adminEmails: ["admin@alquilacerca.test", "otra.admin@alquilacerca.test"],
};

let lujan: TestLocality;
let moreno: TestLocality;
let owner: TestOwner;

async function emails() {
  const files = await readdir(EMAIL_DIR).catch(() => []);
  return Promise.all(
    files.map(
      async (file) =>
        JSON.parse(await readFile(path.join(EMAIL_DIR, file), "utf8")) as {
          template: string;
          to: string;
          text: string;
        },
    ),
  );
}

async function readyDraft(overrides: Partial<typeof listings.$inferInsert> = {}) {
  const row = await insertListing(db, lujan, { ownerId: owner.id, ...overrides });
  await addReadyPhoto(db, row.id);
  return row;
}

async function submittedFlags(row: ListingRow): Promise<ReviewFlagCode[]> {
  const result = await submitListing(deps, row, row.ownerId!);
  if (!result.ok) throw new Error(`No se envió: ${result.reason}`);
  return result.flags.map((flag) => flag.code);
}

async function status(id: string) {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  return row!;
}

beforeEach(async () => {
  await resetPublishData(db);
  await rm(EMAIL_DIR, { recursive: true, force: true });
  lujan = await activeLocality(db);
  moreno = await activeLocality(db, "moreno");
  owner = await createUser(db, { profile: { dni: "30111222", whatsapp: "+5492323111222" } });
});

describe("aviso limpio", () => {
  it("pasa a pending_payment sin marcas y sin emails de revisión", async () => {
    const row = await readyDraft();
    const result = await submitListing(deps, row, owner.id);
    expect(result).toEqual({ ok: true, status: "pending_payment", flags: [], transitioned: true });
    expect(await status(row.id)).toMatchObject({
      status: "pending_payment",
      reviewFlags: null,
      reviewOrigin: null,
    });
    expect(await emails()).toEqual([]);
  });

  it("un borrador incompleto no se envía y dice qué paso falta", async () => {
    const row = await insertListing(db, lujan, { ownerId: owner.id });
    expect(await submitListing(deps, row, owner.id)).toEqual({
      ok: false,
      reason: "incomplete",
      step: "photos",
    });
    const noTitle = await readyDraft({ title: null });
    expect(await submitListing(deps, noTitle, owner.id)).toMatchObject({ step: "title" });
  });

  it("sin los datos del dueño no se envía", async () => {
    const other = await createUser(db, { profile: null });
    const row = await readyDraft({ ownerId: other.id });
    expect(await submitListing(deps, row, other.id)).toMatchObject({ step: "owner" });
  });

  it("otra cuenta no puede enviar el aviso", async () => {
    const intruder = await createUser(db);
    const row = await readyDraft();
    expect(await submitListing(deps, row, intruder.id)).toEqual({
      ok: false,
      reason: "not_allowed",
    });
  });
});

describe("cada control, por separado, manda a revisión con su marca", () => {
  it("teléfono bloqueado", async () => {
    await db
      .insert(blockedIdentities)
      .values({ kind: "phone", value: "+5492323111222", reason: "prueba" });
    expect(await submittedFlags(await readyDraft())).toEqual(["blocked_identity"]);
  });

  it("DNI bloqueado (por su huella)", async () => {
    await db
      .insert(blockedIdentities)
      .values({ kind: "dni", value: fingerprint("30111222", TEST_KEYS), reason: "prueba" });
    expect(await submittedFlags(await readyDraft())).toEqual(["blocked_identity"]);
  });

  it("email bloqueado", async () => {
    await db
      .insert(blockedIdentities)
      .values({ kind: "email", value: owner.email.toLowerCase(), reason: "prueba" });
    expect(await submittedFlags(await readyDraft())).toEqual(["blocked_identity"]);
  });

  it("la cuenta ya tiene el máximo de avisos activos", async () => {
    for (const price of [300_000, 310_000, 320_000]) {
      await insertListing(db, moreno, { ...activeValues(owner.id), priceAmount: price });
    }
    expect(await submittedFlags(await readyDraft())).toEqual(["active_limit"]);
  });

  it("el teléfono ya tiene el máximo de avisos activos en otras cuentas", async () => {
    for (const price of [300_000, 310_000, 320_000]) {
      const sibling = await createUser(db, { profile: { whatsapp: "+5492323111222" } });
      await insertListing(db, moreno, { ...activeValues(sibling.id), priceAmount: price });
    }
    expect(await submittedFlags(await readyDraft())).toContain("active_limit");
  });

  it("los avisos vencidos no cuentan para el límite", async () => {
    for (const price of [300_000, 310_000, 320_000]) {
      await insertListing(db, moreno, {
        ...activeValues(owner.id),
        priceAmount: price,
        expiresAt: new Date(Date.now() - 1000),
      });
    }
    expect(await submittedFlags(await readyDraft())).toEqual([]);
  });

  it("el DNI ya figura en otra cuenta", async () => {
    await createUser(db, { profile: { dni: "30111222", whatsapp: "+5492323999888" } });
    expect(await submittedFlags(await readyDraft())).toEqual(["duplicate_dni"]);
  });

  it("palabras de inmobiliaria", async () => {
    const row = await readyDraft({ description: "Atiende PalabraPrueba, consultas al dueño." });
    expect(await submittedFlags(row)).toEqual(["broker_keywords"]);
  });

  it("teléfono en la descripción", async () => {
    const row = await readyDraft({ description: "Escribime al 2323 15 123456." });
    expect(await submittedFlags(row)).toEqual(["contact_in_text"]);
  });

  it("dirección en el texto sin haber activado mostrarla", async () => {
    const row = await readyDraft({ title: "Depto sobre Av. Mitre 1234" });
    expect(await submittedFlags(row)).toEqual(["contact_in_text"]);
    const shown = await readyDraft({
      title: "Depto sobre Av. Mitre 1234",
      showExactAddress: true,
      streetText: "Av. Mitre 1234",
    });
    expect(await submittedFlags(shown)).toEqual([]);
  });

  it("duplicado de otro aviso activo del mismo dueño, misma zona y precio", async () => {
    await insertListing(db, lujan, { ...activeValues(owner.id), priceAmount: 450_000 });
    expect(await submittedFlags(await readyDraft({ priceAmount: 450_000 }))).toEqual([
      "duplicate_listing",
    ]);
  });

  it("precio muy por debajo de avisos parecidos de la zona", async () => {
    for (const price of [1_000_000, 1_100_000, 950_000]) {
      const other = await createUser(db);
      await insertListing(db, lujan, { ...activeValues(other.id), priceAmount: price });
    }
    expect(await submittedFlags(await readyDraft({ priceAmount: 300_000 }))).toEqual([
      "price_outlier",
    ]);
  });

  it("sin suficientes avisos para comparar, el precio no se marca", async () => {
    const other = await createUser(db);
    await insertListing(db, lujan, { ...activeValues(other.id), priceAmount: 2_000_000 });
    expect(await submittedFlags(await readyDraft({ priceAmount: 100_000 }))).toEqual([]);
  });
});

describe("alertas que no frenan la publicación (D-159)", () => {
  it("guarda las marcas y deja publicar, sin emails de revisión", async () => {
    const row = await readyDraft({ description: "palabraprueba" });
    const result = await submitListing(deps, row, owner.id);
    expect(result).toMatchObject({ ok: true, status: "pending_payment", transitioned: true });
    const saved = await status(row.id);
    expect(saved).toMatchObject({ status: "pending_payment", reviewOrigin: "pre_payment" });
    expect(saved.reviewFlags).toEqual([
      { code: "broker_keywords", detail: { words: ["palabraprueba"] } },
    ]);
    expect(await emails()).toHaveLength(0);
  });
});

describe("en revisión: identidad bloqueada", () => {
  async function blockedDraft() {
    await db
      .insert(blockedIdentities)
      .values({ kind: "email", value: normalizeEmail(owner.email) })
      .onConflictDoNothing();
    return readyDraft();
  }

  it("guarda el origen, la fecha y las marcas, y avisa al dueño y a admin una sola vez", async () => {
    const row = await blockedDraft();
    const first = await submitListing(deps, row, owner.id);
    expect(first).toMatchObject({ ok: true, status: "pending_review", transitioned: true });
    const saved = await status(row.id);
    expect(saved).toMatchObject({ status: "pending_review", reviewOrigin: "pre_payment" });
    expect(saved.reviewStartedAt).toBeInstanceOf(Date);

    const again = await submitListing(deps, saved, owner.id);
    expect(again).toMatchObject({ ok: true, status: "pending_review", transitioned: false });
    const sent = await emails();
    expect(sent.filter((email) => email.template === "review_started")).toHaveLength(1);
    expect(sent.filter((email) => email.template === "review_started")[0]?.to).toBe(owner.email);
    expect(sent.filter((email) => email.template === "admin_review_needed")).toHaveLength(2);
  });

  it("dos confirmaciones a la vez envían el aviso una sola vez", async () => {
    const row = await blockedDraft();
    const results = await Promise.all([
      submitListing(deps, row, owner.id),
      submitListing(deps, row, owner.id),
    ]);
    expect(results.filter((result) => result.ok && result.transitioned)).toHaveLength(1);
    expect((await emails()).filter((email) => email.template === "review_started")).toHaveLength(1);
  });
});

describe("vista previa", () => {
  it("es igual a la ficha pública del mismo aviso", async () => {
    const row = await readyDraft({ streetText: "Calle Privada 123", showExactAddress: false });
    const preview = await getListingPreview(db, row.id);
    expect(preview).not.toBeNull();

    await db
      .update(listings)
      .set({ ...activeValues(owner.id) })
      .where(eq(listings.id, row.id));
    const page = await getPublicListingPage(db, row.code);
    expect(page?.state).toBe("visible");
    if (page?.state !== "visible") return;

    const strip = (value: object) => ({ ...value, publishedAt: "", updatedAt: "" });
    expect(strip(preview!)).toEqual(strip(page.listing));
  });

  it("no muestra datos privados del dueño ni la calle", async () => {
    const row = await readyDraft({ streetText: "Calle Privada 123", showExactAddress: false });
    const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, owner.id));
    const json = JSON.stringify(await getListingPreview(db, row.id));
    expect(json).not.toContain(profile!.whatsappE164!);
    expect(json).not.toContain(profile!.dniEncrypted!);
    expect(json).not.toContain(profile!.dniHash!);
    expect(json).not.toContain(profile!.lastName!);
    expect(json).not.toContain("Calle Privada");
    expect(json).not.toContain(String(lujan.center.lat));
    expect(json).not.toContain(owner.email);
  });

  it("sin ubicación no hay vista previa", async () => {
    const row = await readyDraft({ localityId: null, exactPoint: null, publicPoint: null });
    expect(await getListingPreview(db, row.id)).toBeNull();
  });
});
