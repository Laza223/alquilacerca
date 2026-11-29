/**
 * Enlaces de un toque que llegan por email (ver docs/designs/datos.md, "action_tokens").
 *
 * La base guarda solo la huella del token. Abrir el enlace no cambia nada (algunos servicios
 * de correo abren los enlaces solos): la página muestra un botón y recién al tocarlo se
 * consume el token, una sola vez. `resume_draft` tiene su propio manejo en `listings/drafts.ts`.
 */
import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "@/db/client";
import { actionTokens } from "@/db/schema";
import { randomToken } from "@/lib/hash";
import { getSetting } from "@/modules/settings";

export type OneTapAction = "rented_yes" | "rented_no" | "unsubscribe_alert";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TOKEN_LENGTH = 128;

export function hashActionToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

/** Crea un enlace que vence a los `action_token_days` días. Devuelve el token en claro. */
export async function createActionToken(
  db: Database,
  action: OneTapAction,
  entityId: string,
  now: Date = new Date(),
): Promise<string> {
  const days = await getSetting("action_token_days", db);
  const token = randomToken(32);
  await db.insert(actionTokens).values({
    tokenHash: hashActionToken(token),
    action,
    entityId,
    expiresAt: new Date(now.getTime() + days * DAY_MS),
  });
  return token;
}

export type ActionTokenInfo = { action: OneTapAction; entityId: string };

function isOneTap(action: string): action is OneTapAction {
  return action === "rented_yes" || action === "rented_no" || action === "unsubscribe_alert";
}

function usable(token: string, now: Date) {
  return and(
    eq(actionTokens.tokenHash, hashActionToken(token)),
    isNull(actionTokens.usedAt),
    gt(actionTokens.expiresAt, now),
  );
}

/** Qué hace un enlace vigente y sin usar, sin consumirlo. `null` si venció, se usó o no existe. */
export async function peekActionToken(
  db: Database,
  token: string,
  now: Date = new Date(),
): Promise<ActionTokenInfo | null> {
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;
  const [row] = await db
    .select({ action: actionTokens.action, entityId: actionTokens.entityId })
    .from(actionTokens)
    .where(usable(token, now));
  return row && isOneTap(row.action) ? { action: row.action, entityId: row.entityId } : null;
}

/**
 * Marca el enlace como usado en una sola actualización atómica. Si dos toques llegan a la vez,
 * solo uno lo consigue. `null` si ya no se puede usar.
 */
export async function consumeActionToken(
  db: Database,
  token: string,
  now: Date = new Date(),
): Promise<ActionTokenInfo | null> {
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;
  const [row] = await db
    .update(actionTokens)
    .set({ usedAt: now })
    .where(usable(token, now))
    .returning({ action: actionTokens.action, entityId: actionTokens.entityId });
  return row && isOneTap(row.action) ? { action: row.action, entityId: row.entityId } : null;
}

export function actionUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/$/, "")}/a/${token}`;
}
