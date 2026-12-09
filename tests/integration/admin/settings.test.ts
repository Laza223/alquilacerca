/**
 * Configuración desde admin (M6, tarea 14; criterio 8): cambiar un valor cambia el comportamiento
 * sin reiniciar nada, los valores inválidos o incoherentes se rechazan, un cambio hecho sobre una
 * versión vieja no pisa al de otro admin, y toda mutación queda auditada con antes y después.
 * Los valores son de prueba: no son los del sitio.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { appSettings, auditLog } from "@/db/schema";
import { NotAdminError, type AdminActor } from "@/modules/auth/guards";
import { loadCheckSubject, runPrePaymentChecks } from "@/modules/listings/pre-payment-checks";
import { listSettings, updateSetting, type UpdateSettingDeps } from "@/modules/settings/admin";
import { getSetting } from "@/modules/settings";
import { settingKeys, type SettingKey } from "@/modules/settings/definitions";
import { testDb } from "../helpers";
import { adminTestDeps, createAdmin, expectAudited, type TestAdmin } from "../admin-fixtures";
import {
  activeLocality,
  activeValues,
  addReadyPhoto,
  cleanupPublishData,
  createUser,
  insertListing,
  resetPublishData,
  setSettings,
  type TestLocality,
} from "../publish-fixtures";

const db = testDb();

let admin: AdminActor;
let t: TestAdmin;
let invalidations = 0;
let deps: UpdateSettingDeps;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPublishData(db);
  admin = await createAdmin(db);
  t = await adminTestDeps(db, "settings");
  invalidations = 0;
  deps = {
    db,
    adminEmails: t.deps.adminEmails,
    invalidateSettings: () => {
      invalidations += 1;
    },
  };
});

async function item(key: SettingKey) {
  const groups = await listSettings(db);
  const found = groups.flatMap((group) => group.items).find((entry) => entry.key === key);
  if (!found) throw new Error(`No aparece ${key}`);
  return found;
}

async function change(key: SettingKey, value: unknown) {
  const current = await item(key);
  return updateSetting(deps, admin, { key, value, expectedUpdatedAt: current.updatedAt });
}

async function stored(key: SettingKey) {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, key));
  return row;
}

async function auditCount() {
  return (await db.select().from(auditLog).where(eq(auditLog.action, "setting_updated"))).length;
}

describe("listSettings", () => {
  it("muestra todas las claves definidas, agrupadas, con su explicación y su valor legible", async () => {
    await setSettings(db, { max_photo_bytes: 2_000_000 });
    const groups = await listSettings(db);
    const items = groups.flatMap((group) => group.items);
    expect(items.map((entry) => entry.key).sort()).toEqual([...settingKeys].sort());
    for (const entry of items) {
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.control.kind).not.toBe("fallback");
    }
    expect(await item("max_photo_bytes")).toMatchObject({
      loaded: true,
      invalid: false,
      display: "2 MB",
      updatedBy: "test",
    });
  });

  it("una clave sin fila aparece como sin cargar", async () => {
    await db.delete(appSettings).where(eq(appSettings.key, "max_saved_searches_per_user"));
    expect(await item("max_saved_searches_per_user")).toMatchObject({
      loaded: false,
      value: null,
      display: null,
      updatedAt: null,
      updatedBy: null,
    });
  });

  it("un valor guardado que no pasa el esquema se marca como inválido", async () => {
    await setSettings(db, { max_photos_per_listing: "muchas" });
    expect(await item("max_photos_per_listing")).toMatchObject({ loaded: true, invalid: true });
  });
});

describe("criterio 8: el cambio rige sin reiniciar nada", () => {
  let lujan: TestLocality;

  async function flagsForNewListing() {
    const owner = await createUser(db, { profile: { whatsapp: "+5492323111222" } });
    lujan = await activeLocality(db);
    for (const price of [300_000, 310_000, 320_000]) {
      await insertListing(db, lujan, { ...activeValues(owner.id), priceAmount: price });
    }
    const draft = await insertListing(db, lujan, { ownerId: owner.id });
    await addReadyPhoto(db, draft.id);
    const subject = await loadCheckSubject(db, draft);
    if (!subject) throw new Error("Sin dueño");
    return () => runPrePaymentChecks(db, subject).then((flags) => flags.map((f) => f.code));
  }

  it("subir y bajar max_active_listings_per_owner cambia el resultado del control", async () => {
    const flags = await flagsForNewListing();
    expect(await getSetting("max_active_listings_per_owner", db)).toBe(3);
    expect(await flags()).toContain("active_limit");

    const raised = await change("max_active_listings_per_owner", 5);
    expect(raised.ok).toBe(true);
    expect(await getSetting("max_active_listings_per_owner", db)).toBe(5);
    expect(await flags()).not.toContain("active_limit");

    const lowered = await change("max_active_listings_per_owner", 2);
    expect(lowered.ok).toBe(true);
    expect(await flags()).toContain("active_limit");
  });
});

describe("updateSetting", () => {
  it("guarda quién y cuándo, audita antes y después e invalida la caché", async () => {
    const before = await item("max_photos_per_listing");
    const result = await updateSetting(deps, admin, {
      key: "max_photos_per_listing",
      value: 12,
      expectedUpdatedAt: before.updatedAt,
    });
    expect(result).toMatchObject({ ok: true, before: 10, after: 12 });

    const row = await stored("max_photos_per_listing");
    expect(row?.value).toBe(12);
    expect(row?.updatedBy).toBe(admin.id);
    expect(row?.updatedAt.getTime()).toBeGreaterThan(before.updatedAt?.getTime() ?? 0);

    const audit = await expectAudited(db, "setting_updated", "max_photos_per_listing", admin);
    expect(audit?.entityType).toBe("app_setting");
    expect(audit?.data).toEqual({ key: "max_photos_per_listing", before: 10, after: 12 });
    expect(invalidations).toBe(1);
    expect(await item("max_photos_per_listing")).toMatchObject({
      display: "12 fotos",
      updatedBy: "admin@alquilacerca.test",
    });
  });

  it("una clave sin fila se puede crear", async () => {
    await db.delete(appSettings).where(eq(appSettings.key, "max_saved_searches_per_user"));
    const result = await updateSetting(deps, admin, {
      key: "max_saved_searches_per_user",
      value: 4,
      expectedUpdatedAt: null,
    });
    expect(result).toMatchObject({ ok: true, before: null, after: 4 });
    expect((await stored("max_saved_searches_per_user"))?.value).toBe(4);
    const audit = await expectAudited(db, "setting_updated", "max_saved_searches_per_user", admin);
    expect(audit?.data).toEqual({ key: "max_saved_searches_per_user", before: null, after: 4 });
  });

  it("rechaza los valores que no pasan el esquema, sin tocar nada", async () => {
    const original = await stored("max_photos_per_listing");
    for (const value of ["doce", 0, -3, 1.5, null, [1]]) {
      const result = await change("max_photos_per_listing", value);
      expect(result).toMatchObject({ ok: false, reason: "invalid" });
    }
    const ratio = await change("price_outlier_ratio", 1.5);
    expect(ratio).toMatchObject({ ok: false, reason: "invalid" });
    const window = await updateSetting(deps, admin, {
      key: "otp_limit_email",
      value: { max: 5 },
      expectedUpdatedAt: null,
    });
    expect(window).toMatchObject({ ok: false, reason: "invalid" });

    expect(await stored("max_photos_per_listing")).toEqual(original);
    expect(await auditCount()).toBe(0);
    expect(invalidations).toBe(0);
  });

  it("el mensaje de un valor inválido está en criollo", async () => {
    const result = await change("max_photos_per_listing", 0);
    expect(result).toEqual({
      ok: false,
      reason: "invalid",
      message: "Ingresá un número entero mayor que 0.",
    });
  });

  it("rechaza una clave que no existe", async () => {
    const result = await updateSetting(deps, admin, {
      key: "cualquier_cosa",
      value: 1,
      expectedUpdatedAt: null,
    });
    expect(result).toMatchObject({ ok: false, reason: "unknown_key" });
    expect(await stored("cualquier_cosa" as SettingKey)).toBeUndefined();
  });

  it("rechaza lo que contradice a otras claves", async () => {
    await setSettings(db, {
      contact_limit_hour: 3,
      contact_limit_day: 10,
      max_photo_bytes: 2_000_000,
      max_original_photo_bytes: 6_000_000,
      draft_retention_days: 30,
      draft_reminder_hours: [24, 168],
    });
    const cases: [SettingKey, unknown][] = [
      ["contact_limit_hour", 11],
      ["contact_limit_day", 2],
      ["max_photo_bytes", 7_000_000],
      ["max_original_photo_bytes", 1_000_000],
      ["draft_retention_days", 5],
      ["draft_reminder_hours", [24, 800]],
      ["draft_reminder_hours", [48, 24]],
    ];
    for (const [key, value] of cases) {
      const result = await change(key, value);
      expect(result, `${key} = ${JSON.stringify(value)}`).toMatchObject({
        ok: false,
        reason: "incoherent",
      });
    }
    expect((await stored("contact_limit_hour"))?.value).toBe(3);
    expect((await stored("draft_reminder_hours"))?.value).toEqual([24, 168]);
    expect(await auditCount()).toBe(0);

    // Dentro de lo coherente, sí.
    expect(await change("contact_limit_hour", 10)).toMatchObject({ ok: true });
    expect(await change("max_photo_bytes", 6_000_000)).toMatchObject({ ok: true });
  });

  it("si otra clave ya estaba mal cargada, no traba un cambio que no tiene que ver", async () => {
    await setSettings(db, { contact_limit_hour: 9, contact_limit_day: 2 });
    expect(await change("max_photos_per_listing", 11)).toMatchObject({ ok: true });
  });

  it("rechaza si otro admin la cambió mientras tanto, y no pisa su valor", async () => {
    const opened = await item("max_photos_per_listing");
    const other = await createAdmin(db, "otra.admin@alquilacerca.test");
    const first = await updateSetting(deps, other, {
      key: "max_photos_per_listing",
      value: 12,
      expectedUpdatedAt: opened.updatedAt,
    });
    expect(first.ok).toBe(true);

    const stale = await updateSetting(deps, admin, {
      key: "max_photos_per_listing",
      value: 14,
      expectedUpdatedAt: opened.updatedAt,
    });
    expect(stale).toMatchObject({ ok: false, reason: "conflict" });
    expect((await stored("max_photos_per_listing"))?.value).toBe(12);
    expect(await auditCount()).toBe(1);
  });

  it("una clave que alguien cargó mientras estaba abierta como sin cargar, no se pisa", async () => {
    await db.delete(appSettings).where(eq(appSettings.key, "max_saved_searches_per_user"));
    await setSettings(db, { max_saved_searches_per_user: 7 });
    const result = await updateSetting(deps, admin, {
      key: "max_saved_searches_per_user",
      value: 4,
      expectedUpdatedAt: null,
    });
    expect(result).toMatchObject({ ok: false, reason: "conflict" });
    expect((await stored("max_saved_searches_per_user"))?.value).toBe(7);
  });

  it("dos cambios seguidos con la versión nueva funcionan", async () => {
    expect(await change("max_photos_per_listing", 11)).toMatchObject({ ok: true });
    expect(await change("max_photos_per_listing", 12)).toMatchObject({ ok: true });
  });

  it("guardar el mismo valor no hace nada", async () => {
    const result = await change("max_photos_per_listing", 10);
    expect(result).toMatchObject({ ok: false, reason: "unchanged" });
    expect(await auditCount()).toBe(0);
  });

  it("guarda las listas y las ventanas completas", async () => {
    expect(await change("draft_reminder_hours", [12, 100])).toMatchObject({ ok: true });
    expect((await stored("draft_reminder_hours"))?.value).toEqual([12, 100]);
    const created = await updateSetting(deps, admin, {
      key: "otp_limit_email",
      value: { max: 4, windowMinutes: 30 },
      expectedUpdatedAt: (await item("otp_limit_email")).updatedAt,
    });
    expect(created).toMatchObject({ ok: true });
    expect(await item("otp_limit_email")).toMatchObject({ display: "4 pedidos cada 30 minutos" });
  });

  it("una cuenta común no puede cambiar nada", async () => {
    const regular = await createUser(db);
    const before = await stored("max_photos_per_listing");
    await expect(
      updateSetting(deps, regular, {
        key: "max_photos_per_listing",
        value: 12,
        expectedUpdatedAt: before?.updatedAt ?? null,
      }),
    ).rejects.toBeInstanceOf(NotAdminError);
    expect(await stored("max_photos_per_listing")).toEqual(before);
    expect(await auditCount()).toBe(0);
    expect(invalidations).toBe(0);
  });

  it("un admin que ya no está en ADMIN_EMAILS tampoco", async () => {
    await expect(
      updateSetting({ ...deps, adminEmails: ["otra@alquilacerca.test"] }, admin, {
        key: "max_photos_per_listing",
        value: 12,
        expectedUpdatedAt: (await item("max_photos_per_listing")).updatedAt,
      }),
    ).rejects.toBeInstanceOf(NotAdminError);
  });
});
