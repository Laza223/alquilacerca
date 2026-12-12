/**
 * Perfil de la cuenta (M4, tarea 11): edición, reglas para quien ya publicó y DNI intocable.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { blockedIdentities, userProfiles } from "@/db/schema";
import { updateAccountProfile } from "@/modules/auth/account-profile";
import { testDb } from "./helpers";
import { resetInteractionData } from "./interaction-fixtures";
import {
  activeLocality,
  activeValues,
  cleanupPublishData,
  createUser,
  insertListing,
} from "./publish-fixtures";

const db = testDb();
const noInvalidate = () => undefined;

afterAll(() => cleanupPublishData(db));
beforeEach(() => resetInteractionData(db));

async function profileOf(userId: string) {
  const [row] = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId));
  return row!;
}

describe("perfil", () => {
  it("una persona sin datos de publicación puede completar o dejar vacíos sus datos", async () => {
    const tenant = await createUser(db, { profile: null });
    expect(
      await updateAccountProfile(
        db,
        tenant.id,
        { firstName: "  Lucía  ", lastName: "", whatsapp: "", hideName: false },
        { invalidate: noInvalidate },
      ),
    ).toEqual({ ok: true });
    expect(await profileOf(tenant.id)).toMatchObject({
      firstName: "Lucía",
      lastName: null,
      whatsappE164: null,
    });
  });

  it("normaliza el WhatsApp y rechaza uno inválido o bloqueado", async () => {
    const tenant = await createUser(db, { profile: null });
    const base = { firstName: "Lucía", lastName: "Gómez", hideName: true };
    expect(
      await updateAccountProfile(
        db,
        tenant.id,
        { ...base, whatsapp: "02323 15 123456" },
        { invalidate: noInvalidate },
      ),
    ).toEqual({ ok: true });
    expect((await profileOf(tenant.id)).whatsappE164).toBe("+5492323123456");

    expect(
      await updateAccountProfile(
        db,
        tenant.id,
        { ...base, whatsapp: "123" },
        { invalidate: noInvalidate },
      ),
    ).toMatchObject({ ok: false, fieldErrors: { whatsapp: expect.any(String) } });

    await db.insert(blockedIdentities).values({ kind: "phone", value: "+5491122223333" });
    expect(
      await updateAccountProfile(
        db,
        tenant.id,
        { ...base, whatsapp: "11 2222 3333" },
        { invalidate: noInvalidate },
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: { whatsapp: expect.stringContaining("No podemos") },
    });
    expect((await profileOf(tenant.id)).whatsappE164).toBe("+5492323123456");
  });

  it("quien ya cargó el DNI no puede dejar vacíos nombre, apellido ni WhatsApp, y el DNI no cambia", async () => {
    const owner = await createUser(db, { profile: { dni: "30111222" } });
    const before = await profileOf(owner.id);
    expect(
      await updateAccountProfile(
        db,
        owner.id,
        { firstName: "", lastName: "", whatsapp: "", hideName: false },
        { invalidate: noInvalidate },
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        firstName: expect.any(String),
        lastName: expect.any(String),
        whatsapp: expect.any(String),
      },
    });
    expect(
      await updateAccountProfile(
        db,
        owner.id,
        { firstName: "Marta", lastName: "Prueba", whatsapp: "2323 555666", hideName: true },
        { invalidate: noInvalidate },
      ),
    ).toEqual({ ok: true });
    const after = await profileOf(owner.id);
    expect(after).toMatchObject({ firstName: "Marta", hideName: true });
    expect(after.dniEncrypted).toBe(before.dniEncrypted);
    expect(after.dniHash).toBe(before.dniHash);
  });

  it("invalida la caché de los avisos publicados del dueño", async () => {
    const owner = await createUser(db, { profile: { dni: "30111223" } });
    const lujan = await activeLocality(db);
    const listing = await insertListing(db, lujan, activeValues(owner.id));
    await insertListing(db, lujan, { ownerId: owner.id });
    const invalidated: { code: number; notifySearch: boolean | undefined }[] = [];
    await updateAccountProfile(
      db,
      owner.id,
      { firstName: "Marta", lastName: "Prueba", whatsapp: "2323 555666", hideName: true },
      {
        invalidate: (code, options) =>
          invalidated.push({ code, notifySearch: options?.notifySearch }),
      },
    );
    // El nombre del dueño no le importa a un buscador: no se avisa a IndexNow.
    expect(invalidated).toEqual([{ code: listing.code, notifySearch: false }]);
  });
});
