/**
 * Favoritos, búsquedas guardadas y envío de alertas (M4, tareas 8 a 10; criterio 11).
 */
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { alertDeliveries, localities, savedSearches } from "@/db/schema";
import { sendAlerts } from "@/modules/alerts/delivery";
import { addFavorite, listFavoriteCodes, removeFavorite } from "@/modules/alerts/favorites";
import {
  countLocalitySubscribers,
  createSavedSearch,
  deleteSavedSearch,
  listSavedSearches,
  setSavedSearchActive,
  unsubscribeSavedSearch,
} from "@/modules/alerts/saved-searches";
import { listFavoriteListings } from "@/modules/listings/public";
import { consumeActionToken, peekActionToken } from "@/modules/notifications/action-tokens";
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
const EMAIL_DIR = ".tmp/test-emails-alerts";
const deps = emailDeps(db, EMAIL_DIR);
const PHONE = "+5492323765432";

let lujan: TestLocality;
let owner: TestOwner;
let tenant: TestOwner;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetInteractionData(db);
  await db.delete(savedSearches);
  await clearEmails(EMAIL_DIR);
  lujan = await activeLocality(db);
  owner = await createUser(db, { profile: { whatsapp: PHONE } });
  tenant = await createUser(db, { email: "inquilina@alquilacerca.test", profile: null });
});

/** Un aviso publicado ahora (después de crear las alertas de la prueba). */
async function newListing(overrides: Parameters<typeof insertListing>[2] = {}) {
  return insertListing(db, lujan, {
    ...activeValues(owner.id),
    publishedAt: new Date(),
    ...overrides,
  });
}

async function alertFor(input: Record<string, unknown>, userId = tenant.id) {
  const result = await createSavedSearch(db, userId, {
    localitySlug: "lujan",
    frequency: "instant",
    ...input,
  });
  if (!result.ok) throw new Error(result.message);
  // La alerta se creó "hace una hora": los avisos de la prueba son posteriores.
  await db
    .update(savedSearches)
    .set({ createdAt: sql`now() - interval '1 hour'` })
    .where(eq(savedSearches.id, result.id));
  return result.id;
}

describe("favoritos", () => {
  it("guardar y quitar son idempotentes", async () => {
    const listing = await newListing();
    expect(await addFavorite(db, tenant.id, listing.code)).toBe(true);
    expect(await addFavorite(db, tenant.id, listing.code)).toBe(true);
    expect(await listFavoriteCodes(db, tenant.id)).toEqual([listing.code]);
    await removeFavorite(db, tenant.id, listing.code);
    await removeFavorite(db, tenant.id, listing.code);
    expect(await listFavoriteCodes(db, tenant.id)).toEqual([]);
  });

  it("no se guarda un aviso que no está visible", async () => {
    const expired = await newListing({ expiresAt: new Date(Date.now() - 1000) });
    expect(await addFavorite(db, tenant.id, expired.code)).toBe(false);
    expect(await addFavorite(db, tenant.id, 999_999)).toBe(false);
  });

  it("los que dejan de estar disponibles aparecen aparte, sin fotos ni datos privados", async () => {
    const visible = await newListing({ title: "Sigue publicado" });
    const later = await newListing({ title: "Después se alquiló" });
    await addFavorite(db, tenant.id, visible.code);
    await addFavorite(db, tenant.id, later.code);
    await db.execute(
      sql`update listings set status = 'rented', rented_at = now() where id = ${later.id}`,
    );
    const result = await listFavoriteListings(db, tenant.id);
    expect(result.available.map((card) => card.code)).toEqual([visible.code]);
    expect(result.unavailable).toEqual([
      expect.objectContaining({ code: later.code, title: "Después se alquiló" }),
    ]);
    expect(Object.keys(result.unavailable[0]!).sort()).toEqual([
      "code",
      "propertyType",
      "title",
      "zone",
    ]);
    expect(JSON.stringify(result)).not.toContain(PHONE.slice(1));
  });
});

describe("búsquedas guardadas", () => {
  it("se crean con los filtros de la alerta y se describen en palabras", async () => {
    await alertFor({ propertyType: "apartment", maxPrice: 500_000, minRooms: 2, pets: true });
    const [alert] = await listSavedSearches(db, tenant.id);
    expect(alert).toMatchObject({ isActive: true, frequency: "instant" });
    expect(alert!.description).toEqual([
      "Departamentos en Luján",
      "hasta $500.000",
      "2 ambientes o más",
      "acepta mascotas",
    ]);
    expect(alert!.url).toBe(
      "/buenos-aires/lujan/departamentos?moneda=ars&precio_max=500000&ambientes=2&mascotas=1",
    );
  });

  it("una alerta igual no se duplica: se reactiva con la frecuencia nueva", async () => {
    const first = await alertFor({ propertyType: "house" });
    await setSavedSearchActive(db, tenant.id, first, false);
    const again = await createSavedSearch(db, tenant.id, {
      localitySlug: "lujan",
      propertyType: "house",
      frequency: "daily",
    });
    expect(again).toEqual({ ok: true, id: first, created: false });
    const [alert] = await listSavedSearches(db, tenant.id);
    expect(alert).toMatchObject({ isActive: true, frequency: "daily" });
  });

  it("tiene un tope por cuenta que sale de app_settings", async () => {
    await alertFor({ propertyType: "house" });
    await alertFor({ propertyType: "ph" });
    await alertFor({ propertyType: "room" });
    expect(
      await createSavedSearch(db, tenant.id, { localitySlug: "lujan", frequency: "daily" }),
    ).toMatchObject({ ok: false, code: "limit" });
  });

  it("una zona que no existe se rechaza; una localidad inactiva se acepta y cuenta la demanda", async () => {
    expect(
      await createSavedSearch(db, tenant.id, { localitySlug: "no-existe", frequency: "daily" }),
    ).toMatchObject({ ok: false, code: "locality" });
    const [inactive] = await db
      .insert(localities)
      .values({
        provinceId: sql`(select province_id from localities where id = ${lujan.id})`,
        districtId: sql`(select district_id from localities where id = ${lujan.id})`,
        name: "Pueblo Prueba",
        slug: "pueblo-prueba",
        status: "inactive",
      })
      .returning({ id: localities.id });
    await alertFor({ localitySlug: "pueblo-prueba" });
    const other = await createUser(db, { profile: null });
    await alertFor({ localitySlug: "pueblo-prueba", frequency: "daily" }, other.id);
    expect(await countLocalitySubscribers(db, inactive!.id)).toBe(2);
    await db.delete(localities).where(eq(localities.id, inactive!.id));
  });

  it("solo la dueña de la alerta la pausa o la borra", async () => {
    const id = await alertFor({});
    const stranger = await createUser(db, { profile: null });
    expect(await setSavedSearchActive(db, stranger.id, id, false)).toBe(false);
    expect(await deleteSavedSearch(db, stranger.id, id)).toBe(false);
    expect(await deleteSavedSearch(db, tenant.id, id)).toBe(true);
    expect(await listSavedSearches(db, tenant.id)).toEqual([]);
  });
});

describe("envío de alertas", () => {
  it("un aviso nuevo que coincide genera un solo email aunque la tarea corra dos veces", async () => {
    const id = await alertFor({ propertyType: "apartment" });
    const listing = await newListing({ title: "Depto nuevo en Luján" });
    expect(await sendAlerts(deps, "instant")).toMatchObject({ emails: 1 });
    expect(await sendAlerts(deps, "instant")).toMatchObject({ emails: 0 });
    const sent = await readEmails(EMAIL_DIR);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ template: "alert_match", to: "inquilina@alquilacerca.test" });
    expect(sent[0]!.subject).toBe("Hay una propiedad nueva en Luján");
    expect(sent[0]!.text).toContain("Depto nuevo en Luján");
    expect(sent[0]!.html).toContain(`-${listing.code}`);
    expect(sent[0]!.html).not.toContain(PHONE.slice(1));
    const deliveries = await db.select().from(alertDeliveries);
    expect(deliveries).toEqual([
      expect.objectContaining({ savedSearchId: id, listingId: listing.id }),
    ]);
  });

  it("filtra igual que el catálogo: tipo, precio y moneda, ambientes y mascotas", async () => {
    await alertFor({ propertyType: "apartment", maxPrice: 500_000, minRooms: 2, pets: true });
    await newListing({ title: "Coincide" });
    await newListing({ title: "Caro", priceAmount: 600_000 });
    await newListing({ title: "En dólares", priceCurrency: "USD", priceAmount: 400 });
    await newListing({ title: "Monoambiente", rooms: 1 });
    await newListing({ title: "Sin mascotas", petsAllowed: false });
    await newListing({ title: "Casa", propertyType: "house" });
    await sendAlerts(deps, "instant");
    const [email] = await readEmails(EMAIL_DIR);
    expect(email!.text).toContain("Coincide");
    for (const title of ["Caro", "En dólares", "Monoambiente", "Sin mascotas", "Casa"]) {
      expect(email!.text).not.toContain(title);
    }
  });

  it("no avisa por avisos publicados antes de crear la alerta", async () => {
    await insertListing(db, lujan, {
      ...activeValues(owner.id),
      publishedAt: new Date(Date.now() - 2 * 3_600_000),
    });
    await alertFor({});
    expect(await sendAlerts(deps, "instant")).toMatchObject({ emails: 0 });
  });

  it("una alerta pausada no recibe nada, y cada frecuencia sale en su tarea", async () => {
    const paused = await alertFor({ propertyType: "apartment" });
    await setSavedSearchActive(db, tenant.id, paused, false);
    await alertFor({ frequency: "daily" });
    await newListing();
    expect(await sendAlerts(deps, "instant")).toMatchObject({ searches: 0, emails: 0 });
    expect(await sendAlerts(deps, "daily")).toMatchObject({ searches: 1, emails: 1 });
  });

  it("varios avisos nuevos van juntos en un email", async () => {
    await alertFor({});
    for (let i = 0; i < 7; i++) await newListing({ title: `Aviso ${i}` });
    await sendAlerts(deps, "daily");
    await sendAlerts(deps, "instant");
    const sent = await readEmails(EMAIL_DIR);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toBe("Hay 7 propiedades nuevas en Luján");
    expect(sent[0]!.text).toContain("Y 2 propiedades más.");
  });

  it("si el email falla, libera la reserva y la corrida siguiente reintenta", async () => {
    await alertFor({});
    await newListing();
    const broken = { ...deps, transport: { ...deps.transport, dir: "package.json/no-es-carpeta" } };
    expect(await sendAlerts(broken, "instant")).toMatchObject({ emails: 0, failed: 1 });
    expect(await db.select().from(alertDeliveries)).toEqual([]);
    expect(await sendAlerts(deps, "instant")).toMatchObject({ emails: 1 });
  });

  it("el enlace de baja funciona sin sesión y una sola vez", async () => {
    const id = await alertFor({});
    await newListing();
    await sendAlerts(deps, "instant");
    const [email] = await readEmails(EMAIL_DIR);
    const token = email!.html.match(/\/a\/([A-Za-z0-9_-]+)/)![1]!;

    expect(await peekActionToken(db, token)).toEqual({ action: "unsubscribe_alert", entityId: id });
    const [stillActive] = await listSavedSearches(db, tenant.id);
    expect(stillActive!.isActive).toBe(true);

    const consumed = await consumeActionToken(db, token);
    expect(consumed).toEqual({ action: "unsubscribe_alert", entityId: id });
    expect(await unsubscribeSavedSearch(db, consumed!.entityId)).toBe(true);
    const [after] = await listSavedSearches(db, tenant.id);
    expect(after!.isActive).toBe(false);
    expect(await consumeActionToken(db, token)).toBeNull();

    await newListing();
    expect(await sendAlerts(deps, "instant")).toMatchObject({ searches: 0 });
  });
});
