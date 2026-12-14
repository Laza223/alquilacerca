import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appSettings, localities } from "@/db/schema";
import { countSeedRows, seed } from "@/db/seed";
import { getSetting, MissingSettingError } from "@/modules/settings";
import { testDb, truncate } from "./helpers";

const db = testDb();

const settings = {
  _comment: "se ignora",
  otp_limit_email: { max: 5, windowMinutes: 60 },
  otp_limit_device: { max: 10, windowMinutes: 60 },
  contact_limit_hour: null,
};

beforeAll(async () => {
  await truncate(db, ["app_settings", "neighborhoods", "localities", "districts", "provinces"]);
});

afterAll(async () => {
  await db.$client.end();
});

describe("datos iniciales", () => {
  it("se cargan dos veces sin duplicar nada (criterio 10)", async () => {
    await seed(db, settings);
    const first = await countSeedRows(db);
    const firstSettings = await db.select().from(appSettings);

    const report = await seed(db, settings);
    const second = await countSeedRows(db);
    const secondSettings = await db.select().from(appSettings);

    expect(first).toEqual({ provinces: 1, districts: 7, localities: 14 });
    expect(second).toEqual(first);
    expect(secondSettings).toHaveLength(firstSettings.length);
    expect(report.settingsInserted).toEqual([]);
  });

  it("las 14 localidades quedan activas, con su partido y su centro", async () => {
    const rows = await db.select().from(localities);
    expect(rows.map((r) => r.slug).sort()).toEqual([
      "carlos-keen",
      "cortinez",
      "general-rodriguez",
      "jauregui",
      "lujan",
      "marcos-paz",
      "mercedes",
      "merlo",
      "moreno",
      "olivera",
      "open-door",
      "pilar",
      "pueblo-nuevo",
      "torres",
    ]);
    for (const row of rows) {
      expect(row.status).toBe("active");
      expect(row.activatedAt).toBeInstanceOf(Date);
      expect(row.center?.lat).toBeLessThan(-34);
      expect(row.center?.lng).toBeLessThan(-58);
    }
  });

  it("las ciudades llevan publicaciones gratis y las localidades chicas no", async () => {
    const quota = Object.fromEntries(
      (await db.select().from(localities)).map((row) => [row.slug, row.founderQuotaLimit]),
    );
    for (const city of [
      "lujan",
      "mercedes",
      "general-rodriguez",
      "moreno",
      "pilar",
      "marcos-paz",
      "merlo",
    ]) {
      expect(quota[city], city).toBe(3);
    }
    for (const small of [
      "jauregui",
      "open-door",
      "torres",
      "pueblo-nuevo",
      "carlos-keen",
      "olivera",
      "cortinez",
    ]) {
      expect(quota[small], small).toBe(0);
    }
  });

  it("no pisa un valor que admin ya cambió", async () => {
    await db
      .update(appSettings)
      .set({ value: { max: 2, windowMinutes: 30 } })
      .where(eq(appSettings.key, "otp_limit_email"));
    await seed(db, settings);
    expect(await getSetting("otp_limit_email", db)).toEqual({ max: 2, windowMinutes: 30 });
  });

  it("no carga las claves sin valor, y leerlas falla en vez de inventar un número", async () => {
    await expect(getSetting("contact_limit_hour", db)).rejects.toBeInstanceOf(MissingSettingError);
  });

  it("rechaza claves desconocidas y valores inválidos", async () => {
    await expect(seed(db, { clave_rara: 1 })).rejects.toThrow(/desconocida/);
    await expect(seed(db, { otp_limit_device: 3 })).rejects.toThrow(/inválido/);
  });
});
