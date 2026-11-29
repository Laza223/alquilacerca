/**
 * El teléfono del dueño no sale por ninguna lectura pública (M4, criterio 2 y regla 1).
 * Un aviso con teléfono, DNI y calle conocidos pasa por todo lo que exporta `public.ts`, por las
 * alertas por email y por el contacto sin sesión: ninguno de esos valores aparece en la salida.
 * El HTML, la carga RSC de la ficha, el sitemap y las rutas `/api/*` se revisan además de punta
 * a punta en `tests/e2e/catalog-privacy.spec.ts`.
 */
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listings, savedSearches } from "@/db/schema";
import { sendAlerts } from "@/modules/alerts/delivery";
import { addFavorite } from "@/modules/alerts/favorites";
import { createSavedSearch } from "@/modules/alerts/saved-searches";
import { requestContact } from "@/modules/leads/contact";
import { parseCatalogFilters } from "@/modules/listings/filters";
import {
  countPublicListings,
  getHomeData,
  getListingPreview,
  getNearbyFeatured,
  getPriceRangeArs,
  getPublicListingPage,
  getSimilarListings,
  getZoneBreakdown,
  listAlertMatches,
  listFavoriteListings,
  listLocalitiesWithCounts,
  listSitemapListings,
  listSitemapZoneRows,
  searchPublicListings,
} from "@/modules/listings/public";
import { testDb } from "./helpers";
import {
  HASH_SECRET,
  clearEmails,
  emailDeps,
  passTurnstile,
  readEmails,
  resetInteractionData,
} from "./interaction-fixtures";
import {
  activeLocality,
  activeValues,
  cleanupPublishData,
  createUser,
  insertListing,
  type TestOwner,
} from "./publish-fixtures";

const db = testDb();
const EMAIL_DIR = ".tmp/test-emails-phone-leak";
const PHONE = "+5492323818283";
const DNI = "27818283";
const STREET = "Calle Secreta de Prueba 1234";
const zone = { provinceSlug: "buenos-aires", localitySlug: "lujan" };

/** Formas en que el número podría aparecer: completo, sin "+" y sin el prefijo del país. */
const PHONE_FORMS = [PHONE, PHONE.slice(1), PHONE.slice(4), "2323818283"];

let owner: TestOwner;
let tenant: TestOwner;
let code: number;
let listingId: string;

function expectNoPrivateData(output: unknown, where: string) {
  const json = JSON.stringify(output);
  for (const value of PHONE_FORMS)
    expect(json, `${where}: teléfono "${value}"`).not.toContain(value);
  expect(json, `${where}: DNI`).not.toContain(DNI);
  expect(json, `${where}: calle`).not.toContain(STREET);
  expect(json, `${where}: campo whatsapp`).not.toMatch(/whatsapp_?e164/i);
}

beforeAll(async () => {
  await resetInteractionData(db);
  await db.delete(savedSearches);
  await clearEmails(EMAIL_DIR);
  const lujan = await activeLocality(db);
  owner = await createUser(db, { profile: { whatsapp: PHONE, dni: DNI, firstName: "Marta" } });
  tenant = await createUser(db, { email: "inquilina.fuga@alquilacerca.test", profile: null });

  const created = await createSavedSearch(db, tenant.id, {
    localitySlug: "lujan",
    frequency: "instant",
  });
  if (!created.ok) throw new Error(created.message);
  await db
    .update(savedSearches)
    .set({ createdAt: sql`now() - interval '1 hour'` })
    .where(eq(savedSearches.id, created.id));

  const listing = await insertListing(db, lujan, {
    ...activeValues(owner.id),
    publishedAt: new Date(),
    featuredUntil: new Date(Date.now() + 86_400_000),
    streetText: STREET,
    showExactAddress: false,
    title: "Depto con teléfono conocido",
  });
  code = listing.code;
  listingId = listing.id;
  await addFavorite(db, tenant.id, code);
});

afterAll(async () => {
  await clearEmails(EMAIL_DIR);
  await cleanupPublishData(db);
});

describe("lectura pública", () => {
  it("ninguna función de public.ts devuelve el teléfono, el DNI ni la calle", async () => {
    const filters = parseCatalogFilters({}, zone);
    const outputs: Record<string, unknown> = {
      search: await searchPublicListings(db, filters),
      count: await countPublicListings(db, filters),
      localities: await listLocalitiesWithCounts(db),
      home: await getHomeData(db),
      page: await getPublicListingPage(db, code),
      preview: await getListingPreview(db, listingId),
      nearby: await getNearbyFeatured(db, code + 1, zone),
      similar: await getSimilarListings(db, zone, "apartment"),
      breakdown: await getZoneBreakdown(db, zone),
      sitemapListings: await listSitemapListings(db),
      sitemapZones: await listSitemapZoneRows(db),
      priceRange: await getPriceRangeArs(db),
      favorites: await listFavoriteListings(db, tenant.id),
      alertMatches: await listAlertMatches(db, filters, {
        savedSearchId: "00000000-0000-4000-8000-000000000000",
        publishedSince: new Date(0),
      }),
    };
    // El aviso de la prueba aparece en la ficha y en los favoritos: se revisó con datos reales.
    expect(JSON.stringify(outputs.page)).toContain("Depto con teléfono conocido");
    expect(JSON.stringify(outputs.favorites)).toContain("Depto con teléfono conocido");
    for (const [name, output] of Object.entries(outputs)) expectNoPrivateData(output, name);
  });

  it("el aviso ya no disponible en favoritos tampoco trae datos privados", async () => {
    await db.update(listings).set({ status: "paused" }).where(eq(listings.id, listingId));
    const favorites = await listFavoriteListings(db, tenant.id);
    expect(favorites.unavailable).toHaveLength(1);
    expectNoPrivateData(favorites, "favoritos no disponibles");
    await db.update(listings).set({ status: "active" }).where(eq(listings.id, listingId));
  });
});

describe("contacto y emails", () => {
  it("pedir el contacto sin sesión no devuelve el teléfono", async () => {
    const deps = {
      db,
      siteUrl: "http://localhost:3000",
      hashSecret: HASH_SECRET,
      verifyTurnstile: passTurnstile,
    };
    const result = await requestContact(deps, null, {
      code,
      turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
    });
    expect(result).toMatchObject({ ok: false, code: "login" });
    expectNoPrivateData(result, "contacto sin sesión");
  });

  it("el email de alerta no trae el teléfono, el DNI ni la calle", async () => {
    expect(await sendAlerts(emailDeps(db, EMAIL_DIR), "instant")).toMatchObject({ emails: 1 });
    const sent = await readEmails(EMAIL_DIR);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain("Depto con teléfono conocido");
    expectNoPrivateData(sent, "email de alerta");
  });
});
