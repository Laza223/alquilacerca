/**
 * Ver un DNI (docs/plan/m6-admin.md, tarea 6, y docs/designs/moderacion-y-privacidad.md, "DNI").
 *
 * El DNI está oculto en todas las pantallas. Verlo exige que admin toque "Ver DNI": esta función
 * lo descifra y, en la misma transacción, deja en `audit_log` quién lo vio, de quién y cuándo.
 * Junto con la exportación de órdenes, es el único lugar que descifra un DNI (lo vigila
 * `tests/unit/admin-guards-static.test.ts`).
 */
import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { declarations, userProfiles } from "@/db/schema";
import { decryptText, type SecretKeys } from "@/lib/crypto";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";

export type DniSource =
  { kind: "profile"; userId: string } | { kind: "declaration"; declarationId: string };

export type RevealDniResult =
  { ok: true; dni: string } | { ok: false; reason: "not_found" | "unreadable" };

export async function revealDni(
  deps: { db: Database; adminEmails: readonly string[] },
  actor: AdminActor,
  source: DniSource,
  keys: SecretKeys,
): Promise<RevealDniResult> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const encrypted =
      source.kind === "profile"
        ? (
            await tx
              .select({ value: userProfiles.dniEncrypted })
              .from(userProfiles)
              .where(eq(userProfiles.userId, source.userId))
          )[0]?.value
        : (
            await tx
              .select({ value: declarations.dniEncrypted })
              .from(declarations)
              .where(eq(declarations.id, source.declarationId))
          )[0]?.value;
    if (!encrypted) return { ok: false, reason: "not_found" };

    // Se registra el intento aunque el dato no se pueda leer: lo sensible es pedirlo.
    await recordAudit(tx, {
      actorId: actor.id,
      action: "dni_viewed",
      entityType: source.kind === "profile" ? "user" : "declaration",
      entityId: source.kind === "profile" ? source.userId : source.declarationId,
      data: { source: source.kind },
    });
    try {
      return { ok: true, dni: decryptText(encrypted, keys) };
    } catch {
      return { ok: false, reason: "unreadable" };
    }
  });
}
