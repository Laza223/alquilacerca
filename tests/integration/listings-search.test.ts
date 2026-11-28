/**
 * Criterios 1 y 2: cada filtro, solo y combinado, devuelve los avisos correctos sobre los
 * datos de prueba; y un aviso vencido no aparece en ningún listado aunque siga `active`.
 * El resultado esperado se calcula en JavaScript (un "oráculo") a partir de las filas.
 */
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listings, localities, neighborhoods } from "@/db/schema";
import { seededRandom } from "@/db/seed-demo-data";
import { PROPERTY_TYPE_SLUGS } from "@/lib/slugs";
import {
  parseCatalogFilters,
  type CatalogFilters,
  type SearchParamsInput,
} from "@/modules/listings/filters";
import { GUARANTEE_SLUGS, GUARANTEES, PROPERTY_TYPES } from "@/modules/listings/labels";
import {
  countPublicListings,
  getHomeData,
  getNearbyFeatured,
  getPublicListingPage,
  getSimilarListings,
  listLocalitiesWithCounts,
  listSitemapListings,
  searchPublicListings,
} from "@/modules/listings/public";
import { listingPageState } from "@/modules/listings/visibility";
import { loadCatalog } from "./catalog-fixtures";
import { testDb } from "./helpers";

const db = testDb();

type Row = Awaited<ReturnType<typeof loadRows>>[number];
let rows: Row[] = [];
let visible: Row[] = [];

async function loadRows() {
  return db
    .select({
      code: listings.code,
      status: listings.status,
      expiresAt: listings.expiresAt,
      rentedAt: listings.rentedAt,
      deletedAt: listings.deletedAt,
      localitySlug: localities.slug,
      neighborhoodSlug: neighborhoods.slug,
      propertyType: listings.propertyType,
      priceAmount: listings.priceAmount,
      priceCurrency: listings.priceCurrency,
      rooms: listings.rooms,
      petsAllowed: listings.petsAllowed,
      noExpenses: listings.noExpenses,
      guarantees: listings.guarantees,
      hasGarage: listings.hasGarage,
      areaM2: listings.areaM2,
      featuredUntil: listings.featuredUntil,
      publishedAt: listings.publishedAt,
    })
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId));
}

function matches(row: Row, f: CatalogFilters): boolean {
  if (f.localitySlug && row.localitySlug !== f.localitySlug) return false;
  if (f.localitySlug && f.neighborhoodSlug && row.neighborhoodSlug !== f.neighborhoodSlug)
    return false;
  if (f.propertyType && row.propertyType !== f.propertyType) return false;
  if (f.priceMin !== undefined || f.priceMax !== undefined) {
    if (row.priceCurrency !== (f.currency ?? "ARS")) return false;
    if (f.priceMin !== undefined && row.priceAmount! < f.priceMin) return false;
    if (f.priceMax !== undefined && row.priceAmount! > f.priceMax) return false;
  } else if (f.currency && row.priceCurrency !== f.currency) return false;
  if (f.minRooms !== undefined && (row.rooms ?? 0) < f.minRooms) return false;
  if (f.pets && row.petsAllowed !== true) return false;
  if (f.noExpenses && !row.noExpenses) return false;
  if (f.guarantees?.length && !f.guarantees.some((g) => row.guarantees.includes(g))) return false;
  if (f.garage && !row.hasGarage) return false;
  if (f.minArea !== undefined && (row.areaM2 ?? 0) < f.minArea) return false;
  return true;
}

async function allCodes(filters: CatalogFilters): Promise<number[]> {
  const codes: number[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await searchPublicListings(db, { ...filters, page });
    codes.push(...result.listings.map((l) => l.code));
    if (page >= result.totalPages) break;
  }
  return codes.sort((a, b) => a - b);
}

async function check(params: SearchParamsInput) {
  const filters = parseCatalogFilters(params);
  const expected = visible
    .filter((row) => matches(row, filters))
    .map((row) => row.code)
    .sort((a, b) => a - b);
  const label = JSON.stringify(params);
  expect(await allCodes(filters), label).toEqual(expected);
  expect(await countPublicListings(db, filters), label).toBe(expected.length);
  return expected.length;
}

beforeAll(async () => {
  await loadCatalog(db);
  rows = await loadRows();
  const now = new Date();
  visible = rows.filter((row) => listingPageState(row, now) === "visible");
}, 60_000);

afterAll(async () => {
  await db.$client.end();
});

describe("filtros (criterio 1)", () => {
  const single: SearchParamsInput[] = [
    {},
    { localidad: "lujan" },
    { localidad: "lujan", barrio: "centro" },
    { localidad: "pilar", barrio: "barrio-prueba-norte" },
    ...PROPERTY_TYPES.map((type) => ({ tipo: PROPERTY_TYPE_SLUGS[type] })),
    { precio_max: "400000" },
    { precio_min: "500000" },
    { moneda: "usd" },
    { moneda: "usd", precio_max: "500" },
    ...[1, 2, 3, 4].map((n) => ({ ambientes: String(n) })),
    { mascotas: "1" },
    { sin_expensas: "1" },
    ...GUARANTEES.map((g) => ({ garantia: GUARANTEE_SLUGS[g] })),
    { garantia: ["recibo", "caucion"] },
    { cochera: "1" },
    { tipo: "locales", superficie_min: "60" },
  ];

  it.each(single)("filtro solo %j", async (params) => {
    await check(params);
  });

  it("combinaciones al azar (200) coinciden con el oráculo", async () => {
    const random = seededRandom(42);
    const pick = <T>(values: T[]) => values[Math.floor(random() * values.length)]!;
    let nonEmpty = 0;
    for (let i = 0; i < 200; i++) {
      const params: SearchParamsInput = {};
      if (random() < 0.6)
        params.localidad = pick(["lujan", "pilar", "moreno", "mercedes", "open-door"]);
      if (params.localidad && random() < 0.4)
        params.barrio = pick(["centro", "barrio-prueba-norte", "barrio-prueba-sur"]);
      if (random() < 0.5) params.tipo = pick(Object.values(PROPERTY_TYPE_SLUGS));
      if (random() < 0.4) params.precio_max = String(pick([200000, 400000, 700000, 1200000]));
      if (random() < 0.2) params.precio_min = String(pick([100000, 300000]));
      if (random() < 0.1) params.moneda = "usd";
      if (random() < 0.4) params.ambientes = String(pick([1, 2, 3, 4]));
      if (random() < 0.3) params.mascotas = "1";
      if (random() < 0.3) params.sin_expensas = "1";
      if (random() < 0.3) params.garantia = pick(Object.values(GUARANTEE_SLUGS));
      if (random() < 0.3) params.cochera = "1";
      if (random() < 0.2) params.superficie_min = String(pick([30, 80]));
      if (random() < 0.3) params.orden = pick(["menor-precio", "mayor-precio"]);
      if ((await check(params)) > 0) nonEmpty++;
    }
    expect(nonEmpty).toBeGreaterThan(40);
  }, 120_000);

  it("orden por defecto: destacados primero, después más recientes", async () => {
    const result = await searchPublicListings(db, parseCatalogFilters({ localidad: "lujan" }));
    const flags = result.listings.map((l) => l.isFeatured);
    const firstNonFeatured = flags.indexOf(false);
    expect(flags.slice(firstNonFeatured).every((f) => !f)).toBe(true);
    const plain = result.listings.filter((l) => !l.isFeatured).map((l) => l.publishedAt);
    expect([...plain].sort().reverse()).toEqual(plain);
  });

  it("orden por precio, de menor a mayor (pesos primero)", async () => {
    const result = await searchPublicListings(
      db,
      parseCatalogFilters({ orden: "menor-precio", moneda: "ars", precio_min: "1" }),
    );
    const prices = result.listings.map((l) => l.priceAmount);
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
  });

  it("pagina de a 20", async () => {
    const result = await searchPublicListings(db, parseCatalogFilters({}));
    expect(result.listings).toHaveLength(20);
    expect(result.totalPages).toBe(Math.ceil(visible.length / 20));
  });
});

describe("vencimiento por fecha (criterio 2)", () => {
  it("un aviso `active` con vigencia vencida no aparece en ningún lado", async () => {
    const expired = rows.find(
      (row) => row.status === "active" && row.expiresAt! < new Date() && !row.deletedAt,
    );
    expect(expired).toBeDefined();
    const code = expired!.code;
    const [{ status }] = (
      await db.execute<{ status: string }>(sql`select status from listings where code = ${code}`)
    ).rows as [{ status: string }];
    expect(status).toBe("active");

    const everything = JSON.stringify([
      await allCodes(parseCatalogFilters({})),
      await allCodes(parseCatalogFilters({ localidad: expired!.localitySlug })),
      await allCodes(
        parseCatalogFilters({
          localidad: expired!.localitySlug,
          tipo: PROPERTY_TYPE_SLUGS[expired!.propertyType],
        }),
      ),
      (await getHomeData(db)).recent.map((l) => l.code),
      (await getHomeData(db)).featured.map((l) => l.code),
      (
        await getSimilarListings(
          db,
          { provinceSlug: "buenos-aires", localitySlug: expired!.localitySlug },
          expired!.propertyType,
        )
      ).map((l) => l.code),
      (
        await getNearbyFeatured(db, visible[0]!.code, {
          provinceSlug: "buenos-aires",
          localitySlug: expired!.localitySlug,
        })
      ).map((l) => l.code),
      (await listSitemapListings(db)).map((l) => l.path),
    ]);
    expect(everything).not.toMatch(new RegExp(`(^|[^0-9])${code}([^0-9]|$)`));
    expect((await getPublicListingPage(db, code))?.state).toBe("gone");

    const counts = await listLocalitiesWithCounts(db);
    const expectedCount = visible.filter(
      (row) => row.localitySlug === expired!.localitySlug,
    ).length;
    expect(counts.find((c) => c.slug === expired!.localitySlug)?.count).toBe(expectedCount);
  });

  it("alquilado reciente: solo su ficha, con cartel; alquilado viejo, eliminado y pausado: nada", async () => {
    for (const row of rows) {
      const state = listingPageState(row, new Date());
      const page = await getPublicListingPage(db, row.code);
      if (row.publishedAt === null) expect(page).toBeNull();
      else expect(page?.state, `aviso ${row.code} (${row.status})`).toBe(state);
    }
  });
});
