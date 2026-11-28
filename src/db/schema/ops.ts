import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./columns";
import { tokenAction } from "./enums";

/** Límites y umbrales que se ajustan sin desplegar. Los valores no viven en el repo. */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: text("updated_by"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}).enableRLS();

/** Contadores por ventana fija de tiempo. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: "rate_limits_pkey", columns: [t.key, t.windowStart] }),
    index("rate_limits_window_start_idx").on(t.windowStart),
  ],
).enableRLS();

/** Enlaces de un toque que llegan por email. Solo se guarda la huella del token. */
export const actionTokens = pgTable(
  "action_tokens",
  {
    id: id(),
    tokenHash: text("token_hash").notNull().unique(),
    action: tokenAction("action").notNull(),
    entityId: uuid("entity_id").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("action_tokens_entity_idx").on(t.entityId)],
).enableRLS();

/**
 * Registro de emails enviados. La restricción única impide repetir un recordatorio.
 * Los emails que no son recordatorios (por ejemplo `login_code`) dejan
 * `entity_id` y `occurrence_key` nulos, y no chocan entre sí.
 */
export const emailLog = pgTable(
  "email_log",
  {
    id: id(),
    template: text("template").notNull(),
    entityId: uuid("entity_id"),
    occurrenceKey: text("occurrence_key"),
    toEmail: text("to_email").notNull(),
    providerMessageId: text("provider_message_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("email_log_template_entity_occurrence_unique").on(
      t.template,
      t.entityId,
      t.occurrenceKey,
    ),
  ],
).enableRLS();

/** Acciones de admin y cambios de estado que involucran plata. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    data: jsonb("data"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_entity_idx").on(t.entityType, t.entityId),
    index("audit_log_created_at_idx").on(t.createdAt),
  ],
).enableRLS();
