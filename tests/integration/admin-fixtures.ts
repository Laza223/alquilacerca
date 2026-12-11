/**
 * Ayudas para las pruebas de admin (M6). Las cuentas admin usan los emails de `ADMIN_EMAILS` de
 * las pruebas (`setup-env.ts`) y de `emailDeps`.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { expect } from "vitest";
import type { Database } from "@/db/client";
import { auditLog, user, userProfiles } from "@/db/schema";
import type { AdminActor } from "@/modules/auth/guards";
import type { AdminDeps } from "@/modules/moderation/deps";
import { clearEmails, emailDeps, readEmails } from "./interaction-fixtures";

export const ADMIN_EMAIL = "admin@alquilacerca.test";

/** Cuenta admin de prueba (borra antes la que tuviera ese email). */
export async function createAdmin(db: Database, email = ADMIN_EMAIL): Promise<AdminActor> {
  await db.delete(user).where(eq(user.email, email));
  const id = `test-admin-${randomUUID()}`;
  await db.insert(user).values({ id, name: "Admin de prueba", email, emailVerified: true });
  await db.insert(userProfiles).values({ userId: id, role: "admin" });
  return { id };
}

export type TestAdmin = {
  deps: AdminDeps;
  invalidated: number[];
  zonesInvalidated: () => number;
  emailDir: string;
  emails: () => ReturnType<typeof readEmails>;
};

export async function adminTestDeps(db: Database, name: string): Promise<TestAdmin> {
  const emailDir = `.tmp/test-emails-admin-${name}`;
  await clearEmails(emailDir);
  const invalidated: number[] = [];
  let zones = 0;
  return {
    deps: {
      ...emailDeps(db, emailDir),
      invalidate: (code) => invalidated.push(code),
      invalidateZones: () => {
        zones += 1;
      },
    },
    invalidated,
    zonesInvalidated: () => zones,
    emailDir,
    emails: () => readEmails(emailDir),
  };
}

/** La última entrada de `audit_log` con esa acción sobre esa entidad. */
export async function lastAudit(db: Database, action: string, entityId: string) {
  const [row] = await db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.action, action), eq(auditLog.entityId, entityId)))
    .orderBy(desc(auditLog.createdAt))
    .limit(1);
  return row ?? null;
}

/** Toda acción de admin queda en `audit_log` con quién la hizo (tarea 17). */
export async function expectAudited(
  db: Database,
  action: string,
  entityId: string,
  actor: AdminActor,
) {
  const row = await lastAudit(db, action, entityId);
  expect(row, `falta ${action} en audit_log`).not.toBeNull();
  expect(row?.actorId).toBe(actor.id);
  return row;
}
