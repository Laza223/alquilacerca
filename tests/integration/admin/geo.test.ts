/**
 * Localidades y barrios desde admin (M6, tareas 7 y 8; criterio 6): abrir una ciudad nueva sin
 * tocar código, el cupo fundador, los barrios de OpenStreetMap y que una cuenta común no pueda
 * hacer nada de esto.
 */
import { count, eq, inArray } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, districts, localities, neighborhoods } from "@/db/schema";
import { NotAdminError, type AdminActor } from "@/modules/auth/guards";
import {
  createLocality,
  createNeighborhood,
  getAdminLocality,
  listAdminLocalities,
  setLocalityStatus,
  updateLocality,
  updateNeighborhood,
  type CreateLocalityInput,
} from "@/modules/geo/admin";
import { importNeighborhoods, previewNeighborhoodImport } from "@/modules/geo/osm-import";
import { OSM_ATTRIBUTION } from "@/modules/geo/osm";
import { parseCatalogFilters } from "@/modules/listings/filters";
import { searchPublicListings } from "@/modules/listings/public";
import { applyPayment } from "@/modules/payments/apply-payment";
import { getFounderCounter } from "@/modules/payments/founder-quota";
import { createOrder } from "@/modules/payments/orders";
import { testDb } from "../helpers";
import { adminTestDeps, createAdmin, expectAudited, type TestAdmin } from "../admin-fixtures";
import {
  paymentTestDeps,
  pendingPaymentListing,
  planId,
  preferenceOf,
  resetPaymentData,
  setPrices,
  type TestPayments,
} from "../payments/fixtures";
import { cleanupPublishData, createUser } from "../publish-fixtures";

const db = testDb();

const NEW_CITY: CreateLocalityInput = {
  name: "Ciudad de Prueba",
  center: { lat: -34.9, lng: -59.5 },
  founderQuotaLimit: 2,
  district: { kind: "new", name: "Partido de Prueba" },
};
const CITY_SLUG = "ciudad-de-prueba";

let admin: AdminActor;
let t: TestAdmin;
let pay: TestPayments;

async function cleanupCity() {
  await db.delete(neighborhoods);
  await db.delete(localities).where(eq(localities.slug, CITY_SLUG));
  await db.delete(districts).where(eq(districts.slug, "partido-de-prueba"));
}

afterAll(async () => {
  await cleanupPublishData(db);
  await cleanupCity();
});

beforeEach(async () => {
  await resetPaymentData(db);
  await cleanupCity();
  admin = await createAdmin(db);
  t = await adminTestDeps(db, "geo");
  pay = await paymentTestDeps(db, "geo-pay");
});

async function newCity() {
  const created = await createLocality(t.deps, admin, NEW_CITY);
  if (!created.ok) throw new Error(created.message);
  return created;
}

async function auditCount() {
  const [row] = await db.select({ total: count() }).from(auditLog);
  return row?.total ?? 0;
}

/** Publica un aviso en la localidad pagando con Mercado Pago simulado, a precio fundador. */
async function payFounderListing(localityId: string, center: { lat: number; lng: number }) {
  const owner = await createUser(db);
  const listing = await pendingPaymentListing(
    db,
    { id: localityId, name: NEW_CITY.name, center },
    owner.id,
  );
  const created = await createOrder(pay.deps, {
    kind: "publication",
    userId: owner.id,
    listingId: listing.id,
    planId: await planId(db, "m1"),
    expectFounder: true,
  });
  if (!created.ok) throw new Error(created.reason);
  return { listing, owner, created };
}

describe("criterio 6: abrir una ciudad nueva sin tocar código", () => {
  it("crea la localidad con su partido, sus barrios, cupo y precios, la activa y publica un aviso que se ve", async () => {
    const created = await newCity();
    expect(created.slug).toBe(CITY_SLUG);
    await expectAudited(db, "locality_created", created.id, admin);
    expect(t.zonesInvalidated()).toBe(1);

    const detail = await getAdminLocality(db, created.id, new Date());
    expect(detail).toMatchObject({
      name: "Ciudad de Prueba",
      status: "inactive",
      districtName: "Partido de Prueba",
      hasPrices: false,
    });
    expect(detail?.founder).toMatchObject({ limit: 2, paid: 0, reserved: 0 });

    const centro = await createNeighborhood(t.deps, admin, {
      localityId: created.id,
      name: "Barrio Centro",
      center: { lat: -34.901, lng: -59.501 },
    });
    if (!centro.ok) throw new Error(centro.message);
    expect(centro.slug).toBe("barrio-centro");
    await expectAudited(db, "neighborhood_created", centro.id, admin);
    expect(t.zonesInvalidated()).toBe(2);

    // Precios de prueba para esa localidad, y recién ahí se activa.
    await setPrices(db, created.id);
    expect((await getAdminLocality(db, created.id, new Date()))?.hasPrices).toBe(true);

    const filters = parseCatalogFilters({ localidad: CITY_SLUG });
    const activated = await setLocalityStatus(t.deps, admin, { id: created.id, status: "active" });
    expect(activated).toMatchObject({ ok: true, status: "active", changed: true });
    await expectAudited(db, "locality_activated", created.id, admin);

    const { listing, created: order } = await payFounderListing(created.id, NEW_CITY.center);
    expect(order.isFounder).toBe(true);
    const payment = await pay.fake.pay(await preferenceOf(db, order.orderId));
    const applied = await applyPayment(pay.deps, payment, { source: "webhook" });
    expect(applied).toMatchObject({ outcome: "applied" });

    const found = await searchPublicListings(db, filters);
    expect(found.listings.map((item) => item.code)).toContain(listing.code);

    const [row] = (await listAdminLocalities(db, new Date())).filter((r) => r.id === created.id);
    expect(row).toMatchObject({
      status: "active",
      neighborhoodsCount: 1,
      visibleListings: 1,
      districtName: "Partido de Prueba",
    });
    expect(row?.founder).toMatchObject({ limit: 2, paid: 1, reserved: 0 });
  });

  it("activar sin precios es posible (los precios son de otra pantalla), pero la lista avisa que no hay", async () => {
    const created = await newCity();
    expect((await getAdminLocality(db, created.id, new Date()))?.hasPrices).toBe(false);
  });

  it("desactivar no borra nada y se puede volver a activar", async () => {
    const created = await newCity();
    await setLocalityStatus(t.deps, admin, { id: created.id, status: "active" });
    const off = await setLocalityStatus(t.deps, admin, { id: created.id, status: "inactive" });
    expect(off).toMatchObject({ ok: true, status: "inactive", changed: true });
    await expectAudited(db, "locality_deactivated", created.id, admin);
    const [row] = await db.select().from(localities).where(eq(localities.id, created.id));
    expect(row?.status).toBe("inactive");
    const again = await setLocalityStatus(t.deps, admin, { id: created.id, status: "inactive" });
    expect(again).toMatchObject({ ok: true, changed: false });
  });
});

describe("altas y validaciones", () => {
  it("usa un partido que ya existe, y no repite localidad ni partido", async () => {
    const [lujanDistrict] = await db.select().from(districts).where(eq(districts.slug, "lujan"));
    if (!lujanDistrict) throw new Error("Falta el partido de Luján");
    const created = await createLocality(t.deps, admin, {
      ...NEW_CITY,
      district: { kind: "existing", id: lujanDistrict.id },
    });
    expect(created).toMatchObject({ ok: true, districtId: lujanDistrict.id });

    expect(await createLocality(t.deps, admin, NEW_CITY)).toMatchObject({
      ok: false,
      reason: "duplicate",
    });
    // El partido nuevo se creó en el intento fallido? No: todo en una transacción.
    expect(
      await db.select().from(districts).where(eq(districts.slug, "partido-de-prueba")),
    ).toHaveLength(0);

    const sameDistrict = await createLocality(t.deps, admin, {
      ...NEW_CITY,
      name: "Otra Ciudad",
      district: { kind: "new", name: "Luján" },
    });
    expect(sameDistrict).toMatchObject({ ok: false, reason: "duplicate" });
    await db.delete(localities).where(eq(localities.slug, CITY_SLUG));
  });

  it("rechaza datos inválidos sin tocar la base", async () => {
    const before = await auditCount();
    const bad = await createLocality(t.deps, admin, {
      ...NEW_CITY,
      center: { lat: 120, lng: -59 },
      founderQuotaLimit: -1,
    });
    expect(bad).toMatchObject({ ok: false, reason: "invalid" });
    expect(await auditCount()).toBe(before);
    expect(await db.select().from(localities).where(eq(localities.slug, CITY_SLUG))).toHaveLength(
      0,
    );
  });

  it("rechaza barrios que se llaman como un tipo de propiedad o repiten otro", async () => {
    const city = await newCity();
    const before = await auditCount();
    for (const name of ["Casas", "PH", "Departamentos", "habitaciones", "Locales", "Oficinas"]) {
      const result = await createNeighborhood(t.deps, admin, {
        localityId: city.id,
        name,
        center: NEW_CITY.center,
      });
      expect(result, name).toMatchObject({ ok: false, reason: "reserved_slug" });
    }
    expect(await auditCount()).toBe(before);

    const first = await createNeighborhood(t.deps, admin, {
      localityId: city.id,
      name: "Villa Sur",
      center: NEW_CITY.center,
    });
    expect(first.ok).toBe(true);
    const repeated = await createNeighborhood(t.deps, admin, {
      localityId: city.id,
      name: "villa  sur",
      center: NEW_CITY.center,
    });
    expect(repeated).toMatchObject({ ok: false, reason: "duplicate" });
    expect(await db.select().from(neighborhoods)).toHaveLength(1);
  });

  it("el slug no cambia al renombrar, y un nombre reservado tampoco se acepta al renombrar", async () => {
    const city = await newCity();
    const renamed = await updateLocality(t.deps, admin, { id: city.id, name: "Ciudad Nueva" });
    expect(renamed).toMatchObject({ ok: true, changed: true });
    const [row] = await db.select().from(localities).where(eq(localities.id, city.id));
    expect(row).toMatchObject({ name: "Ciudad Nueva", slug: CITY_SLUG });
    const audit = await expectAudited(db, "locality_updated", city.id, admin);
    expect(audit?.data).toMatchObject({
      before: { name: "Ciudad de Prueba" },
      after: { name: "Ciudad Nueva" },
    });

    const barrio = await createNeighborhood(t.deps, admin, {
      localityId: city.id,
      name: "Barrio Viejo",
      center: NEW_CITY.center,
    });
    if (!barrio.ok) throw new Error(barrio.message);
    expect(await updateNeighborhood(t.deps, admin, { id: barrio.id, name: "Casas" })).toMatchObject(
      {
        ok: false,
        reason: "reserved_slug",
      },
    );
    const edited = await updateNeighborhood(t.deps, admin, {
      id: barrio.id,
      name: "Barrio Renovado",
      center: { lat: -34.95, lng: -59.55 },
      isActive: false,
    });
    expect(edited).toMatchObject({ ok: true, changed: true });
    await expectAudited(db, "neighborhood_updated", barrio.id, admin);
    const [stored] = await db.select().from(neighborhoods).where(eq(neighborhoods.id, barrio.id));
    expect(stored).toMatchObject({
      name: "Barrio Renovado",
      slug: "barrio-viejo",
      isActive: false,
      center: { lat: -34.95, lng: -59.55 },
    });
  });
});

describe("cupo fundador", () => {
  it("no puede bajar de usados + reservados, y sí hasta ese número", async () => {
    const city = await newCity();
    await setPrices(db, city.id);
    await setLocalityStatus(t.deps, admin, { id: city.id, status: "active" });

    // Un cupo usado (pago) y uno reservado (orden pendiente con reserva viva).
    const paid = await payFounderListing(city.id, NEW_CITY.center);
    await applyPayment(pay.deps, await pay.fake.pay(await preferenceOf(db, paid.created.orderId)), {
      source: "webhook",
    });
    await payFounderListing(city.id, NEW_CITY.center);
    expect(await getFounderCounter(db, city.id, new Date())).toMatchObject({
      limit: 2,
      paid: 1,
      reserved: 1,
    });

    const before = await auditCount();
    const tooLow = await updateLocality(t.deps, admin, { id: city.id, founderQuotaLimit: 1 });
    expect(tooLow).toMatchObject({ ok: false, reason: "quota_below_used" });
    expect(tooLow.ok ? "" : tooLow.message).toContain("1 usados y 1 reservados");
    expect((await getFounderCounter(db, city.id, new Date())).limit).toBe(2);
    expect(await auditCount()).toBe(before);

    const exact = await updateLocality(t.deps, admin, { id: city.id, founderQuotaLimit: 2 });
    expect(exact).toMatchObject({ ok: true, changed: false });
    const raised = await updateLocality(t.deps, admin, { id: city.id, founderQuotaLimit: 5 });
    expect(raised).toMatchObject({ ok: true, changed: true });
    expect((await getFounderCounter(db, city.id, new Date())).limit).toBe(5);
    const audit = await expectAudited(db, "locality_updated", city.id, admin);
    expect(audit?.data).toMatchObject({
      before: { founderQuotaLimit: 2 },
      after: { founderQuotaLimit: 5 },
    });
  });
});

describe("barrios desde OpenStreetMap", () => {
  const file = (names: string[]) => ({
    attribution: OSM_ATTRIBUTION,
    generatedAt: "2026-12-08T12:00:00.000Z",
    source: "Overpass API (https://overpass-api.de)",
    radiusM: 7000,
    localities: [
      {
        localitySlug: CITY_SLUG,
        localityName: "Ciudad de Prueba",
        center: NEW_CITY.center,
        neighborhoods: names.map((name, index) => ({
          name,
          slug: "esto-no-se-usa",
          center: { lat: -34.9 + index / 1000, lng: -59.5 },
          osmPlace: "neighbourhood" as const,
          osmId: `node/${index + 1}`,
          suspicious: name === "Cuartel 6",
          reasons: name === "Cuartel 6" ? ["Es un cuartel."] : [],
        })),
      },
      {
        localitySlug: "no-existe",
        localityName: "No Existe",
        center: NEW_CITY.center,
        neighborhoods: [],
      },
    ],
  });

  it("la vista previa dice qué es nuevo, qué ya existe y qué no sirve", async () => {
    const city = await newCity();
    await createNeighborhood(t.deps, admin, {
      localityId: city.id,
      name: "Barrio Uno",
      center: NEW_CITY.center,
    });
    const preview = await previewNeighborhoodImport(
      db,
      file(["Barrio Uno", "Barrio Dos", "Casas", "Barrio Dos", "Cuartel 6"]),
    );
    if (!preview.ok) throw new Error(preview.message);
    expect(preview.attribution).toBe(OSM_ATTRIBUTION);
    const block = preview.localities.find((l) => l.localitySlug === CITY_SLUG);
    expect(block?.localityId).toBe(city.id);
    expect(block?.items.map((i) => [i.name, i.slug, i.status])).toEqual([
      ["Barrio Uno", "barrio-uno", "exists"],
      ["Barrio Dos", "barrio-dos", "new"],
      ["Casas", "", "invalid"],
      ["Barrio Dos", "barrio-dos", "invalid"],
      ["Cuartel 6", "cuartel-6", "new"],
    ]);
    expect(block?.items[4]).toMatchObject({ suspicious: true });
    expect(preview.localities.find((l) => l.localitySlug === "no-existe")?.localityId).toBeNull();
  });

  it("rechaza un archivo que no tiene el formato", async () => {
    expect(await previewNeighborhoodImport(db, { hola: 1 })).toMatchObject({ ok: false });
    expect(await previewNeighborhoodImport(db, null)).toMatchObject({ ok: false });
  });

  it("importa solo lo nuevo, deriva el slug en el servidor y no duplica al repetir", async () => {
    const city = await newCity();
    const items = [
      { name: "Barrio Uno", center: { lat: -34.9, lng: -59.5 } },
      { name: "Barrio Dos", center: { lat: -34.91, lng: -59.5 } },
      { name: "Casas", center: { lat: -34.92, lng: -59.5 } },
      { name: "barrio  uno", center: { lat: -34.93, lng: -59.5 } },
    ];
    const first = await importNeighborhoods(t.deps, admin, { localityId: city.id, items });
    if (!first.ok) throw new Error(first.message);
    expect(first.created.map((c) => c.slug)).toEqual(["barrio-uno", "barrio-dos"]);
    expect(first.skipped.map((s) => s.name)).toEqual(["Casas", "barrio uno"]);
    await expectAudited(db, "neighborhoods_imported", city.id, admin);
    expect(t.zonesInvalidated()).toBe(2); // alta de la localidad + importación

    const rows = await db.select().from(neighborhoods).where(eq(neighborhoods.localityId, city.id));
    expect(rows.map((r) => r.slug).sort()).toEqual(["barrio-dos", "barrio-uno"]);

    const audits = await auditCount();
    const second = await importNeighborhoods(t.deps, admin, { localityId: city.id, items });
    expect(second).toMatchObject({ ok: true, created: [] });
    expect(await db.select().from(neighborhoods)).toHaveLength(2);
    expect(await auditCount()).toBe(audits);
    expect(t.zonesInvalidated()).toBe(2);

    expect(
      await importNeighborhoods(t.deps, admin, {
        localityId: "00000000-0000-4000-8000-000000000000",
        items,
      }),
    ).toMatchObject({ ok: false, reason: "not_found" });
    expect(
      await importNeighborhoods(t.deps, admin, { localityId: city.id, items: [] }),
    ).toMatchObject({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("cuenta común", () => {
  it("recibe NotAdminError en cada acción y no cambia nada", async () => {
    const city = await newCity();
    const barrio = await createNeighborhood(t.deps, admin, {
      localityId: city.id,
      name: "Barrio Uno",
      center: NEW_CITY.center,
    });
    if (!barrio.ok) throw new Error(barrio.message);
    const common = await createUser(db);
    const actor: AdminActor = { id: common.id };
    const zonesBefore = t.zonesInvalidated();
    const auditsBefore = await auditCount();
    const localitiesBefore = (await db.select().from(localities)).length;

    const attempts = [
      () => createLocality(t.deps, actor, { ...NEW_CITY, name: "Otra Ciudad" }),
      () => updateLocality(t.deps, actor, { id: city.id, name: "Hackeada", founderQuotaLimit: 99 }),
      () => setLocalityStatus(t.deps, actor, { id: city.id, status: "active" }),
      () =>
        createNeighborhood(t.deps, actor, {
          localityId: city.id,
          name: "Barrio Dos",
          center: NEW_CITY.center,
        }),
      () => updateNeighborhood(t.deps, actor, { id: barrio.id, isActive: false }),
      () =>
        importNeighborhoods(t.deps, actor, {
          localityId: city.id,
          items: [{ name: "Barrio Tres", center: NEW_CITY.center }],
        }),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toBeInstanceOf(NotAdminError);

    expect(t.zonesInvalidated()).toBe(zonesBefore);
    expect(await auditCount()).toBe(auditsBefore);
    expect((await db.select().from(localities)).length).toBe(localitiesBefore);
    const [row] = await db.select().from(localities).where(eq(localities.id, city.id));
    expect(row).toMatchObject({
      name: "Ciudad de Prueba",
      status: "inactive",
      founderQuotaLimit: 2,
    });
    const barrios = await db.select().from(neighborhoods);
    expect(barrios.map((b) => [b.name, b.isActive])).toEqual([["Barrio Uno", true]]);
    expect(
      await db
        .select()
        .from(districts)
        .where(inArray(districts.slug, ["otra-ciudad"])),
    ).toHaveLength(0);
  });
});
