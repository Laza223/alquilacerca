/**
 * Límites de contactos y marca de anomalías (ver docs/designs/moderacion-y-privacidad.md,
 * "Protección del teléfono"). Los números salen de `app_settings`.
 */
import { and, count, eq, gt, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { auditLog, leads } from "@/db/schema";
import { keyedHash } from "@/lib/hash";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSetting } from "@/modules/settings";

const HOUR_SECONDS = 60 * 60;
const DAY_SECONDS = 24 * HOUR_SECONDS;

export const CONTACT_ANOMALY_ACTION = "contact_anomaly";

export type ContactLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

/**
 * Suma un contacto a los límites por hora y por día de la persona. Se llama solo cuando la
 * persona contacta un aviso nuevo para ella: volver a abrir uno que ya contactó no cuenta,
 * porque ya tiene el número. Las claves usan una huella con secreto del id de la cuenta.
 */
export async function consumeContactLimits(
  db: Database,
  userId: string,
  hashSecret: string,
  now: Date = new Date(),
): Promise<ContactLimitResult> {
  const [perHour, perDay] = await Promise.all([
    getSetting("contact_limit_hour", db),
    getSetting("contact_limit_day", db),
  ]);
  const who = keyedHash(userId, hashSecret);
  const day = await consumeRateLimit(
    db,
    `contact:day:${who}`,
    { limit: perDay, windowSeconds: DAY_SECONDS },
    now,
  );
  if (!day.ok) return { ok: false, retryAfterSeconds: day.retryAfterSeconds };
  const hour = await consumeRateLimit(
    db,
    `contact:hour:${who}`,
    { limit: perHour, windowSeconds: HOUR_SECONDS },
    now,
  );
  if (!hour.ok) return { ok: false, retryAfterSeconds: hour.retryAfterSeconds };
  return { ok: true };
}

/**
 * Si la persona contactó en las últimas 24 horas al menos `contact_anomaly_threshold` avisos
 * distintos, deja una fila `contact_anomaly` en `audit_log` para admin. Una sola por cuenta
 * cada 24 horas. Devuelve si dejó la marca.
 */
export async function flagContactAnomaly(
  db: Database,
  userId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const threshold = await getSetting("contact_anomaly_threshold", db);
  const since = new Date(now.getTime() - DAY_SECONDS * 1000);
  const [row] = await db
    .select({ value: count() })
    .from(leads)
    .where(and(eq(leads.userId, userId), gt(leads.firstContactAt, since)));
  const contacts = row?.value ?? 0;
  if (contacts < threshold) return false;

  const inserted = await db.execute(sql`
    insert into ${auditLog} (action, entity_type, entity_id, data)
    select ${CONTACT_ANOMALY_ACTION}, 'user', ${userId},
           ${JSON.stringify({ contactsLast24h: contacts, threshold })}::jsonb
    where not exists (
      select 1 from ${auditLog}
      where action = ${CONTACT_ANOMALY_ACTION} and entity_type = 'user'
        and entity_id = ${userId} and created_at > ${since}
    )
    returning id
  `);
  return inserted.rows.length > 0;
}
