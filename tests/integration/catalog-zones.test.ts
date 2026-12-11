/**
 * Zonas (criterios 5 y 8), visitas y el cargador de avisos de prueba.
 */
import { and, count, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listingDailyStats, listings, localities, neighborhoods } from "@/db/schema";
import { seedDemo } from "@/db/seed-demo";
import { isZoneIndexable, pageRobots } from "@/lib/seo";
import { resolveZone, searchZones } from "@/modules/geo/zones";
import { readMinListingsToIndex } from "@/modules/listings/indexing";
import { getZoneBreakdown, summarizeZone } from "@/modules/listings/public";
import { recordListingView } from "@/modules/listings/stats";
import { loadCatalog, setMinToIndex } from "./catalog-fixtures";
import { testDb } from "./helpers";

const db = testDb();
const ba = "buenos-aires";
const browser =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

beforeAll(async () => {
  await loadCatalog(db);
}, 60_000);

afterAll(async () => {
  await setMinToIndex(db, null);
  await db.$client.end();
});

describe("direcciones de zona (criterio 8)", () => {
  it("/buenos-aires/lujan/departamentos es el tipo y /buenos-aires/lujan/centro el barrio", async () => {
    const type = await resolveZone(db, {
      provinceSlug: ba,
      localitySlug: "lujan",
      segment: "departamentos",
    });
    expect(type).toMatchObject({ propertyType: "apartment", neighborhood: null });
    const neighborhood = await resolveZone(db, {
      provinceSlug: ba,
      localitySlug: "lujan",
      segment: "centro",
    });
    expect(neighborhood?.neighborhood?.name).toBe("Centro");
    expect(neighborhood?.propertyType).toBeNull();
    const both = await resolveZone(db, {
      provinceSlug: ba,
      localitySlug: "lujan",
      segment: "centro",
      typeSlug: "departamentos",
    });
    expect(both).toMatchObject({ propertyType: "apartment", neighborhood: { slug: "centro" } });
  });

  it("lo que no existe no resuelve", async () => {
    for (const request of [
      { provinceSlug: ba, localitySlug: "no-existe" },
      { provinceSlug: "cordoba", localitySlug: "lujan" },
      { provinceSlug: ba, localitySlug: "lujan", segment: "barrio-inventado" },
      { provinceSlug: ba, localitySlug: "lujan", segment: "departamentos", typeSlug: "casas" },
      { provinceSlug: ba, localitySlug: "lujan", segment: "centro", typeSlug: "castillos" },
    ]) {
      expect(await resolveZone(db, request), JSON.stringify(request)).toBeNull();
    }
  });

  it("una localidad inactiva resuelve marcada como inactiva (P-07)", async () => {
    const zone = await resolveZone(db, { provinceSlug: ba, localitySlug: "general-las-heras" });
    expect(zone?.locality.isActive).toBe(false);
  });

  it("la base no deja crear un barrio con nombre de tipo", async () => {
    const [lujan] = await db
      .select({ id: localities.id })
      .from(localities)
      .where(eq(localities.slug, "lujan"));
    await expect(
      db.insert(neighborhoods).values({ localityId: lujan!.id, name: "Casas", slug: "casas" }),
    ).rejects.toThrow();
  });
});

describe("buscador de zonas (tarea 6)", () => {
  it.each([
    ["lujan", "Luján"],
    ["Lujan", "Luján"],
    ["lujna", "Luján"],
    ["jauregui", "Jáuregui"],
    ["general rodrigez", "General Rodríguez"],
    ["opn door", "Open Door"],
    ["marcos", "Marcos Paz"],
  ])("“%s” encuentra %s", async (query, name) => {
    const results = await searchZones(db, query);
    expect(results[0]?.name, JSON.stringify(results)).toBe(name);
  });

  it("encuentra barrios con su localidad", async () => {
    const results = await searchZones(db, "barrio prueba norte");
    expect(
      results.some((r) => r.kind === "neighborhood" && r.path.endsWith("/barrio-prueba-norte")),
    ).toBe(true);
  });

  it("con menos de dos letras no busca", async () => {
    expect(await searchZones(db, "l")).toEqual([]);
  });
});

describe("indexación de zonas (criterio 5)", () => {
  it("con menos avisos que el mínimo no se indexa; con más, sí", async () => {
    const rows = await getZoneBreakdown(db, { provinceSlug: ba, localitySlug: "lujan" });
    const locality = summarizeZone(rows);
    const small = summarizeZone(rows, {
      neighborhoodSlug: "barrio-prueba-sur",
      propertyType: "house",
    });
    expect(locality.count).toBeGreaterThan(small.count);

    const min = small.count + 1;
    await setMinToIndex(db, min);
    const value = await readMinListingsToIndex(db);
    expect(value).toBe(min);
    expect(pageRobots(isZoneIndexable(small.count, value), true)).toEqual({
      index: false,
      follow: true,
    });
    expect(pageRobots(isZoneIndexable(locality.count, value), true)).toEqual({
      index: true,
      follow: true,
    });
  });

  it("sin la configuración cargada no se indexa y no se cae", async () => {
    await setMinToIndex(db, null);
    expect(await readMinListingsToIndex(db)).toBeNull();
    expect(isZoneIndexable(1000, null)).toBe(false);
  });
});

describe("visitas (tarea 15)", () => {
  it("cuenta personas por día y descarta programas y avisos que no se ven", async () => {
    const [visible] = await db
      .select({ id: listings.id, code: listings.code })
      .from(listings)
      .where(
        and(
          eq(listings.status, "active"),
          sql`${listings.expiresAt} > now()`,
          sql`${listings.deletedAt} is null`,
        ),
      )
      .limit(1);
    const [hidden] = await db
      .select({ code: listings.code })
      .from(listings)
      .where(eq(listings.status, "paused"))
      .limit(1);
    const now = new Date("2026-11-28T02:30:00Z"); // 27/11 en Buenos Aires

    expect(await recordListingView(db, visible!.code, { userAgent: browser }, now)).toBe(true);
    expect(await recordListingView(db, visible!.code, { userAgent: browser }, now)).toBe(true);
    expect(
      await recordListingView(
        db,
        visible!.code,
        { userAgent: "Googlebot/2.1 (+http://www.google.com/bot.html)" },
        now,
      ),
    ).toBe(false);
    expect(await recordListingView(db, hidden!.code, { userAgent: browser }, now)).toBe(false);

    const stats = await db
      .select()
      .from(listingDailyStats)
      .where(eq(listingDailyStats.listingId, visible!.id));
    expect(stats).toHaveLength(1);
    expect(stats[0]).toMatchObject({ date: "2026-11-27", views: 2 });
  });
});

describe("cargador de avisos de prueba (tarea 3)", () => {
  it("se puede correr dos veces sin duplicar y deja avisos en las 7 localidades", async () => {
    const first = await seedDemo(db);
    const [{ value: before }] = (await db.select({ value: count() }).from(listings)) as [
      { value: number },
    ];
    const second = await seedDemo(db);
    const [{ value: after }] = (await db.select({ value: count() }).from(listings)) as [
      { value: number },
    ];
    expect(second).toEqual(first);
    expect(after).toBe(before);

    const perLocality = await db
      .select({ slug: localities.slug, n: count() })
      .from(listings)
      .innerJoin(localities, eq(localities.id, listings.localityId))
      .where(and(eq(listings.status, "active"), sql`${listings.expiresAt} > now()`))
      .groupBy(localities.slug);
    expect(perLocality.filter((row) => row.n > 0)).toHaveLength(7);

    // Los avisos reales que vengan después no chocan con los códigos de prueba.
    const result = await db.execute<{ next: string; max: string }>(
      sql`select nextval('listing_code_seq') as next, (select max(code) from listings) as max`,
    );
    const row = result.rows[0]!;
    expect(Number(row.next)).toBeGreaterThan(Number(row.max));
  });
});
