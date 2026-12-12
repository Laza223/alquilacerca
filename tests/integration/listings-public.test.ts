/**
 * La prueba que vigila la lectura pública (CLAUDE.md, regla 1): nada de lo que devuelve
 * `src/modules/listings/public.ts` contiene el teléfono, el DNI, el apellido, el email,
 * la calle ni el punto exacto de ningún aviso de prueba, ni datos de moderación.
 */
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listings, localities, neighborhoods, provinces, user, userProfiles } from "@/db/schema";
import { demoOwnerPrivateValues } from "@/db/seed-demo";
import { demoOwners } from "@/db/seed-demo-data";
import { distanceMeters, ZONE_CIRCLE_RADIUS_M } from "@/modules/geo/public-point";
import { parseCatalogFilters } from "@/modules/listings/filters";
import {
  countPublicListings,
  getHomeData,
  getNearbyFeatured,
  getPriceRangeArs,
  getPublicListingPage,
  getSimilarListings,
  getZoneBreakdown,
  listListingPaths,
  listLocalitiesWithCounts,
  listSitemapListings,
  listSitemapZoneRows,
  PUBLIC_CARD_COLUMNS,
  PUBLIC_DETAIL_COLUMNS,
  searchPublicListings,
} from "@/modules/listings/public";
import { loadCatalog } from "./catalog-fixtures";
import { testDb } from "./helpers";

const db = testDb();
const LOCALITIES = [
  "lujan",
  "jauregui",
  "open-door",
  "general-rodriguez",
  "mercedes",
  "moreno",
  "pilar",
];

let publicJson = "";

/** Recorre todas las funciones públicas y junta lo que devuelven, como lo vería una página. */
async function collectPublicOutput(): Promise<unknown[]> {
  const out: unknown[] = [];
  out.push(await getHomeData(db));
  out.push(await listLocalitiesWithCounts(db));
  out.push(await getPriceRangeArs(db));
  out.push(await listSitemapListings(db));
  out.push(
    await listListingPaths(
      db,
      Array.from({ length: 400 }, (_, index) => index + 1),
    ),
  );
  out.push(await listSitemapZoneRows(db));
  for (const localitySlug of LOCALITIES) {
    const zone = { provinceSlug: "buenos-aires", localitySlug };
    out.push(await getZoneBreakdown(db, zone));
    out.push(await getSimilarListings(db, zone, "apartment"));
    for (let page = 1; page <= 3; page++) {
      out.push(
        await searchPublicListings(
          db,
          parseCatalogFilters({ localidad: localitySlug, pagina: String(page) }),
        ),
      );
    }
  }
  out.push(await searchPublicListings(db, parseCatalogFilters({})));
  const codes = await db.select({ code: listings.code }).from(listings);
  for (const { code } of codes) {
    const page = await getPublicListingPage(db, code);
    out.push(page);
    if (page && page.state !== "gone")
      out.push(await getNearbyFeatured(db, code, page.listing.zone));
  }
  return out;
}

beforeAll(async () => {
  await loadCatalog(db);
  publicJson = JSON.stringify(await collectPublicOutput());
}, 60_000);

afterAll(async () => {
  await db.$client.end();
});

describe("lectura pública de avisos", () => {
  it("devuelve avisos (si no, la prueba no probaría nada)", () => {
    expect(publicJson.length).toBeGreaterThan(10_000);
    expect(publicJson).toContain("/propiedad/");
  });

  it("no contiene teléfonos, DNI, apellidos ni emails de los dueños", async () => {
    const profiles = await db
      .select({
        whatsapp: userProfiles.whatsappE164,
        lastName: userProfiles.lastName,
        dniEncrypted: userProfiles.dniEncrypted,
        dniHash: userProfiles.dniHash,
        email: user.email,
      })
      .from(userProfiles)
      .innerJoin(user, eq(user.id, userProfiles.userId));
    expect(profiles.length).toBe(demoOwners.length);
    for (const profile of profiles) {
      const phone = profile.whatsapp!;
      for (const value of [
        phone,
        phone.replace("+", ""),
        phone.slice(-10),
        profile.lastName!,
        profile.email,
        profile.dniEncrypted!,
        profile.dniHash!,
      ]) {
        expect(publicJson, `aparece "${value}"`).not.toContain(value);
      }
    }
    for (const owner of demoOwners) {
      expect(publicJson).not.toContain(owner.dni);
      expect(publicJson).not.toContain(demoOwnerPrivateValues(owner).dniEncrypted);
    }
  });

  it("no contiene la calle ni el punto exacto, salvo con la dirección exacta activada", async () => {
    const rows = await db
      .select({
        code: listings.code,
        street: listings.streetText,
        show: listings.showExactAddress,
        exact: listings.exactPoint,
      })
      .from(listings);
    let checked = 0;
    for (const row of rows) {
      if (row.show) continue;
      checked++;
      expect(publicJson, `calle del aviso ${row.code}`).not.toContain(row.street!);
      const lat = String(row.exact!.lat);
      const lng = String(row.exact!.lng);
      expect(
        publicJson.includes(lat) && publicJson.includes(lng),
        `punto exacto del aviso ${row.code}`,
      ).toBe(false);
    }
    expect(checked).toBeGreaterThan(60);
  });

  it("no contiene datos de moderación", () => {
    expect(publicJson).not.toContain("Nota interna de moderación");
    expect(publicJson).not.toContain("broker_keywords");
    for (const key of [
      "reviewFlags",
      "rejectionNote",
      "rejectionReason",
      "draftTokenHash",
      "ownerId",
    ]) {
      expect(publicJson).not.toContain(`"${key}"`);
    }
  });

  it("la lista de columnas no incluye campos privados", () => {
    const forbidden = [
      "exactPoint",
      "streetText",
      "whatsappE164",
      "dniEncrypted",
      "dniHash",
      "lastName",
      "email",
      "reviewFlags",
      "rejectionNote",
      "ownerId",
      "id",
    ];
    for (const key of forbidden) {
      expect(Object.keys(PUBLIC_CARD_COLUMNS)).not.toContain(key);
      expect(Object.keys(PUBLIC_DETAIL_COLUMNS)).not.toContain(key);
    }
  });

  it("el punto exacto y la calle solo se piden dentro de un CASE con show_exact_address", () => {
    const query = db
      .select(PUBLIC_DETAIL_COLUMNS)
      .from(listings)
      .innerJoin(localities, eq(localities.id, listings.localityId))
      .innerJoin(provinces, eq(provinces.id, localities.provinceId))
      .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
      .leftJoin(userProfiles, eq(userProfiles.userId, listings.ownerId))
      .toSQL().sql;
    const exactUses = query.match(/"exact_point"/g) ?? [];
    const streetUses = query.match(/"street_text"/g) ?? [];
    expect(exactUses).toHaveLength(1);
    expect(streetUses).toHaveLength(1);
    expect(query).toMatch(
      /case when "listings"\."show_exact_address" then "listings"\."exact_point" end/,
    );
    expect(query).toMatch(
      /case when "listings"\."show_exact_address" then "listings"\."street_text" end/,
    );
  });

  it("con la dirección exacta activada, la ficha sí muestra la calle", async () => {
    const [row] = await db
      .select({ code: listings.code, street: listings.streetText })
      .from(listings)
      .where(sql`${listings.showExactAddress} and ${listings.status} = 'active'`)
      .limit(1);
    const page = await getPublicListingPage(db, row!.code);
    expect(page?.state).toBe("visible");
    if (page && page.state !== "gone") expect(page.listing.exactLocation?.street).toBe(row!.street);
  });
});

describe("direcciones para IndexNow", () => {
  it("son las mismas que usa el mapa del sitio, también para un aviso que ya no está", async () => {
    const sitemap = await listSitemapListings(db);
    const codes = sitemap.map((item) => Number(item.path.split("-").at(-1)));
    const paths = await listListingPaths(db, codes);
    expect(new Set(paths)).toEqual(new Set(sitemap.map((item) => item.path)));
    const [hidden] = await db
      .select({ code: listings.code })
      .from(listings)
      .where(sql`${listings.status} <> 'active' and ${listings.code} is not null`)
      .limit(1);
    if (hidden?.code) expect(await listListingPaths(db, [hidden.code])).toHaveLength(1);
    expect(await listListingPaths(db, [])).toEqual([]);
  });
});

describe("mapa de zona (criterio 4)", () => {
  it("el círculo de 400 m contiene la propiedad sin tenerla en el centro, y el punto no cambia", async () => {
    const rows = await db
      .select({ code: listings.code, exact: listings.exactPoint, show: listings.showExactAddress })
      .from(listings)
      .where(eq(listings.status, "active"));
    for (const row of rows) {
      const first = await getPublicListingPage(db, row.code);
      if (!first || first.state === "gone") continue;
      const second = await getPublicListingPage(db, row.code);
      if (!second || second.state === "gone") throw new Error("cambió el estado");
      expect(second.listing.publicPoint).toEqual(first.listing.publicPoint);
      const distance = distanceMeters(row.exact!, first.listing.publicPoint);
      expect(distance).toBeLessThan(ZONE_CIRCLE_RADIUS_M);
      expect(distance).toBeGreaterThan(75);
    }
  });
});

describe("cantidades", () => {
  it("el conteo coincide con el listado", async () => {
    const filters = parseCatalogFilters({ localidad: "lujan" });
    const result = await searchPublicListings(db, filters);
    expect(await countPublicListings(db, filters)).toBe(result.total);
  });
});
