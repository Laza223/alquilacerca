import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { createdAt, id } from "./columns";
import { identityKind } from "./enums";

/**
 * Teléfonos, DNI y emails bloqueados (ver docs/designs/datos.md, "blocked_identities").
 * `value` es el teléfono normalizado (`+549…`) o el email en minúsculas; en el caso del DNI,
 * su huella (nunca el DNI en claro).
 */
export const blockedIdentities = pgTable(
  "blocked_identities",
  {
    id: id(),
    kind: identityKind("kind").notNull(),
    value: text("value").notNull(),
    reason: text("reason"),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("blocked_identities_kind_value_unique").on(t.kind, t.value)],
).enableRLS();
