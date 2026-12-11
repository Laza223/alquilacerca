import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  isActiveAdmin,
  NotAdminError,
  ok,
  runGuardedAction,
  type AdminCandidate,
} from "@/modules/auth/guards";

const ADMINS = ["admin@alquilacerca.test"];
const admin: AdminCandidate = {
  id: "a",
  email: "Admin@AlquilaCerca.test",
  role: "admin",
  banned: false,
};

describe("isActiveAdmin", () => {
  it("acepta a un admin vigente sin importar mayúsculas", () => {
    expect(isActiveAdmin(admin, ADMINS)).toBe(true);
  });

  it("rechaza sin sesión, usuario común, suspendido y admin que ya no está en la lista", () => {
    expect(isActiveAdmin(null, ADMINS)).toBe(false);
    expect(isActiveAdmin({ ...admin, role: "user" }, ADMINS)).toBe(false);
    expect(isActiveAdmin({ ...admin, banned: true }, ADMINS)).toBe(false);
    expect(isActiveAdmin(admin, ["otra@alquilacerca.test"])).toBe(false);
  });
});

describe("runGuardedAction", () => {
  const schema = z.object({ id: z.string().min(1, "Falta el id") });

  it("no ejecuta la acción ni valida la entrada si no es admin", async () => {
    const handler = vi.fn(async () => ok(null));
    const parse = vi.spyOn(schema, "safeParse");
    for (const candidate of [
      null,
      { ...admin, role: "user" as const },
      { ...admin, banned: true },
    ]) {
      const result = await runGuardedAction(
        async () => candidate,
        ADMINS,
        schema,
        { id: "x" },
        handler,
      );
      expect(result).toMatchObject({ ok: false, reason: "forbidden" });
    }
    expect(handler).not.toHaveBeenCalled();
    expect(parse).not.toHaveBeenCalled();
  });

  it("valida la entrada con su esquema antes de ejecutar", async () => {
    const handler = vi.fn(async () => ok(null));
    const result = await runGuardedAction(async () => admin, ADMINS, schema, { id: "" }, handler);
    expect(result).toMatchObject({
      ok: false,
      reason: "invalid",
      fieldErrors: { id: "Falta el id" },
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("ejecuta con los datos validados y el admin", async () => {
    const result = await runGuardedAction(
      async () => admin,
      ADMINS,
      schema,
      { id: "x" },
      async (data, who) => ok(`${data.id}:${who.id}`),
    );
    expect(result).toEqual({ ok: true, data: "x:a" });
  });

  it("convierte el rechazo del módulo en «sin permiso»", async () => {
    const result = await runGuardedAction(
      async () => admin,
      ADMINS,
      schema,
      { id: "x" },
      async () => {
        throw new NotAdminError();
      },
    );
    expect(result).toMatchObject({ ok: false, reason: "forbidden" });
  });
});
